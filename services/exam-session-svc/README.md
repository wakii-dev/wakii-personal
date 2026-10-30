# exam-session-svc

**Go WS gateway cho kỳ thi** — service Go DUY NHẤT của chương trình (rationale
§3.3: connection density 10k concurrent là profiling-backed trigger; mọi service
khác TypeScript-first). S3a-T5, master plan §16.

- **Speech stream-through**: browser → WS này → Azure Speech qua **short-lived
  token** do ai-grading-svc cấp (`POST /ai/v1/speech-token` — S1 pattern; KHÔNG
  bao giờ có long-lived key ở đây hay tới browser). Audio chunk KHÔNG BAO GIỜ
  được persist (§12.6 — speaking audio là PII minors, "never in Postgres"):
  không disk, không DB, không Kafka payload — chỉ đếm bytes/frames (metrics).
  **CHỜ-BẠN (cutover):** CHƯA CÓ `AZURE_SPEECH_KEY` — ai-grading trả token
  `mode:"fake"` → sink = discard (đếm rồi bỏ, đúng retention); connector Azure
  thật nằm sau interface `speechStream` (`azureStream` dial khi token mode
  `azure` + `AZURE_SPEECH_REGION` set) — bật key + region là chạy, KHÔNG đổi code
  (pattern `GRADING_PROVIDER=fake` của ai-grading-svc).
- **Presence**: Redis `SETEX presence:{attemptId} 30`, refresh 10s khi WS còn
  nối — 3 nhịp miss = offline. `presence:{id}` (string instanceID) +
  `presence-idx:{id}` (SET instances). **No stickiness** — instance nào cũng
  phục vụ được; cross-instance state chỉ nằm ở Redis.
- **Autosave buffer**: FE đẩy draft diff qua WS → buffer per-attempt → flush ra
  Kafka `session-events` **mỗi 5s hoặc 50 events** (Appendix C — Postgres nhận
  write mượt qua exams-svc consumer `exams-autosave` → upsert `exams.answers`).
  Envelope + payload: [`contracts/events/session-events.md`](../../contracts/events/session-events.md)
  + [`session.autosaved.schema.json`](../../contracts/events/session.autosaved.schema.json).

## Layout (brief T5 — flat 4 file)

| File | Nội dung |
|---|---|
| `main.go` | env fail-fast (06), JSON logger (03), HTTP mux (health naked+mirror /api/exam-session/*, REST presence, WS route), `-probe` self-probe cho compose healthcheck (distroless — conventions/02), graceful shutdown |
| `hub.go` | client registry, Presence interface (redis + memory impl), handshake token-bucket per-IP (10/s burst 40 — lớp 2 dưới nginx zone `wsconnect`) |
| `session.go` | JWT HS256 verify (signature+exp+iss allowlist — layer 2 thật), WS protocol, speech sink (fake discard / azure dial qua token), upstream result relay |
| `kafka.go` | AutosaveBuffer (5s/50 flush + drain-on-shutdown), Envelope builder, kafka-go producer (Hash balancer — key=attemptId giữ per-attempt order) |

## WS protocol (spec: contracts/openapi/exam-session.yaml)

```
connect  GET /api/exam-session/v1/ws?attemptId=<uuid>&token=<JWT>
         (browser WS không set được Authorization header — token qua query;
          enforcement THẬT = service; gateway chỉ noise-guard REST routes)
text →   {"type":"hello"}                              → {"type":"ready","attemptId":…}
         {"type":"draft.diff","events":[{questionUuid,payload,seq?,clientTs?}]}
                                                       → {"type":"ack","count":N}
         {"type":"speech.start","questionUuid":…}      → {"type":"speech.ready","token":<short-lived>,"mode":"fake|azure","expiresIn":600}
         {"type":"ping"}                               → {"type":"pong"}
binary → audio chunk (sau speech.start) → forward thẳng sink, không persist
         (trước speech.start → error frame SPEECH_NOT_STARTED)
error    → {"type":"error","code":…,"message":…}
```

## Chạy

```sh
# unit tests + vet (Go 1.24; local toolchain cũ → chạy qua docker)
docker run --rm -v "$PWD":/src -w /src golang:1.24-alpine sh -c "go vet ./... && go test ./..."

# trong stack
docker compose -f platform/docker-compose.yml --env-file platform/.env.example up -d redis exam-session-svc
curl localhost:8082/healthz   # {"status":"ok"}

# WS smoke (Node ≥22 có global WebSocket)
#   xem .github/workflows/services-exam-session-svc.yml boot-smoke step

# Load test — số liệu Appendix C (10k conns, ~170 msg/s sustained, ramp 28/s)
go run ./cmd/loadtest -url ws://localhost:8082/api/exam-session/v1/ws \
  -secret "$JWT_SECRET" -n 10000 -ramp 28 -interval 60s -duration 10m
```

### Env (conventions/06 — chi tiết `platform/.env.example`)

| Var | Bắt buộc | Ý nghĩa |
|---|---|---|
| `JWT_SECRET` | ✓ | HS256 verify (cùng auth-svc) |
| `PORT` | — | 8082 (conventions/05 — container fixed) |
| `REDIS_ADDR` | — | rỗng → memory presence 1-instance (warn LỚN — compose set `redis:6379`) |
| `KAFKA_BROKERS` | — | rỗng → producer noop + degraded counter (lazy-connect, conventions/09 r1) |
| `AI_GRADING_URL` | — | rỗng → dev token cục bộ mode fake; set → `POST {url}/ai/v1/speech-token` (S1) |
| `AZURE_SPEECH_REGION` | — | mode azure dial `wss://{region}.stt.speech.microsoft.com/...` |
| `HANDSHAKE_RATE` / `HANDSHAKE_BURST` | — | handshake guard per-IP (default 10/s burst 40 — Appendix C start-herd ≈ 28/s cluster; load-gen staging nới, VD `HANDSHAKE_RATE=2000 HANDSHAKE_BURST=10000`) |
| `CORS_DEV_ORIGIN` | — | WS origin allowlist dev (mặc định: same-host qua gateway + non-Origin clients) |

## Degradation contract (không crash, không im lặng)

| Dep chết | Hành vi |
|---|---|
| Redis | presence warn + session tiếp tục (no-stickiness vẫn chạy, presence thôi) |
| Kafka | boot warn + `degradedFlushes` đếm mỗi flush — drafts KHÔNG tới exams-svc; submit vẫn durable (§3.5) |
| ai-grading | speech.start → error frame `SPEECH_UNAVAILABLE`; draft/presence không ảnh hưởng |

Loss window tối đa = 5s draft (buffer trong memory). Submit là đường
durable-accept thật — mất buffer không mất bài (§3.5).
