# S1 baseline — soak 1000 VU (master plan §14 Task 6)

> Trạng thái: **TEMPLATE — CHƯA CHẠY** (k6 chưa cài trên máy dev; task VU-67/T6 chỉ
> viết script + khung doc). Số thật điền sau lần chạy đầu — dùng seed alert
> thresholds trong [ops-baseline.md](ops-baseline.md) (§12.4) + evidence cho exit
> gate `slice-1-done`.
> Script: `scripts/load/s1-baseline.k6.js` — cú pháp đã verify:
> `node --check scripts/load/s1-baseline.k6.js` → PASS (2026-10-30, Node v24.10.0).

## Kịch bản load

| Thành phần | Giá trị |
|---|---|
| Executor | `ramping-vus`: ramp 2m → **1000 VU giữ 15m (soak)** → hạ 30s |
| Traffic mix | 60% browse · 30% attempt flow · 10% result polling — rút thăm mỗi iteration |
| Browse | `GET /` qua gateway → shell MF host |
| Attempt flow | `POST /api/auth/login` → `POST /api/ai-grading-svc/ai/v1/speech-token` → `POST /api/ai-grading-svc/ai/v1/grading/jobs` → 202 `{jobId}` |
| Result polling | `GET /api/ai-grading-svc/ai/v1/grading/jobs/:id` — poll jobId do chính VU đó tạo trước đó (k6 không share state cross-VU → ring buffer 32 jobId/VU; iteration đầu chưa có job thì rơi về browse) |
| Provider | `GRADING_PROVIDER=fake` (mặc định compose) — chấm deterministic, không key ngoài |
| Think time | browse 5s · flow 6s · poll 5s (±20% jitter) → ước ≈300 rps ở 1000 VU |

Tổng request theo loại ≈ 37.5% browse / 56.25% attempt / 6.25% poll (mix 60/30/10
áp trên iteration; attempt = 3 request/iteration). Gate đánh theo tag `traffic`:

| Gate | Threshold | Kết quả |
|---|---|---|
| p95 browse | `< 300ms` | ☐ điền sau run |
| 5xx (mọi endpoint) | `count == 0` | ☐ |
| Conn errors | `count == 0` | ☐ |
| Checks | `rate > 99%` | ☐ |

## Chạy như thế nào

```bash
# 0) k6 ≥ v0.26 (API expectedStatuses) — macOS:
brew install k6

# 1) boot stack — đường A (run.compose trong orca.yaml):
cd platform && cp -n .env.example .env   # điền JWT_SECRET + passwords
docker compose --env-file .env up -d postgres kafka
for topic in task-events task-events.dlq; do
  docker compose --env-file .env exec -T kafka /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server localhost:9092 --create --if-not-exists --topic "$topic" \
    --partitions 1 --replication-factor 1
done
docker compose --env-file .env up -d --build

# 2) smoke xanh TRƯỚC khi bấm tải:
bash scripts/smoke/e2e.sh                # PASS 15 bước

# 3) soak:
k6 run scripts/load/s1-baseline.k6.js
```

Env vars (đều optional — mặc định đã khớp rail gateway):

| Env | Mặc định | Ý nghĩa |
|---|---|---|
| `BASE_URL` | `http://localhost:8080` | Cổng duy nhất (nguyên tắc vàng #2) |
| `VUS` | `1000` | Peak VU |
| `RAMP_UP` / `SOAK` / `RAMP_DOWN` | `2m` / `15m` / `30s` | Stage durations |
| `EMAIL` / `PASSWORD` | `alice@demo.local` / `demo-password` | Credentials login trong attempt flow |
| `SLEEP_BROWSE` / `SLEEP_FLOW` / `SLEEP_POLL` | `5` / `6` / `5` | Think time (giây, ±20% jitter) |
| `BROWSE_PATH` / `LOGIN_PATH` / `SPEECH_TOKEN_PATH` / `JOBS_PATH` | path gateway | Override khi chạy direct-service (không qua gateway) |
| `PROMPT` | speaking prompt | Body grading job |
| `REQ_TIMEOUT` | `10s` | Per-request timeout |

Cuối run, `handleSummary` in bảng p50/p95/rps markdown → paste vào bảng dưới.

## Baseline số thật (điền sau run)

### Latency per endpoint

| Endpoint | p50 (ms) | p95 (ms) | avg (ms) | rps | max (ms) | 5xx |
|---|---|---|---|---|---|---|
| GET / (browse) | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| POST /api/auth/login | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| POST /ai/v1/speech-token | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| POST /ai/v1/grading/jobs | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| GET /ai/v1/grading/jobs/:id (poll) | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

### System metrics lúc soak (lấy giữa giai đoạn 15m, cùng lúc 3 lệnh)

```bash
# Kafka consumer lag — group ai-grading-jobs (topic grading-events):
docker compose --env-file .env exec kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 --describe --group ai-grading-jobs

# Postgres connections theo user:
docker compose --env-file .env exec postgres psql -U postgres \
  -c "SELECT usename, count(*) FROM pg_stat_activity GROUP BY usename;"

# CPU/mem từng container:
docker stats --no-stream
```

| Metric | Giá trị baseline | Ngưỡng alert đề xuất (điền vào ops-baseline.md khi chốt) |
|---|---|---|
| Kafka lag (ai-grading-jobs) | ☐ | ☐ |
| Postgres connections (app users) | ☐ | ☐ |
| gateway CPU / mem | ☐ | ☐ |
| ai-grading-svc CPU / mem | ☐ | ☐ |
| auth-svc CPU / mem | ☐ | ☐ |
| shell CPU / mem | ☐ | ☐ |

## Điều kiện tiên quyết + caveats

1. **Gateway `GEN:services` block đang hỏng** (platform/gateway/nginx/nginx.conf,
   merge artifact VU-66 P5): `location = /api/ai-grading-svc` không có `proxy_pass`
   và không đóng brace — report-svc lồng vào trong; `report-svc:3002` stale vs
   compose 3003. nginx sẽ không boot cấu hình này → **phải fix platform trước** khi
   soak qua :8080. (Ngoài scope T6 — thuộc platform.)
2. HTTP path của grading job **không đi qua Kafka** (POST tạo job trực tiếp trong
   service, §3.5 in miniature). Topic `grading-events` không thuộc kafka-init — chỉ
   cần tạo thêm nếu test riêng đường Kafka consumer (group `ai-grading-jobs`).
3. Store grading job **in-memory (TODO-PERSIST)** — job mất khi restart service;
   poller dùng jobId của chính mình nên không tạo 404. 404/401 nào xuất hiện sẽ
   rớt gate `checks`, không phải gate 5xx.
4. Speech-token ở fake mode trả token dev (chưa có `AZURE_SPEECH_KEY`) — đúng kịch
   bản S1, không tính là lỗi.

## Mapping master plan §14 Task 6

| Step | Nội dung | Trạng thái |
|---|---|---|
| 1 | k6 scenario 1000 VU (60/30/10) + 15m soak + thresholds p95 browse <300ms, zero 5xx | ✅ script viết xong (tên file `s1-baseline.k6.js` theo brief VU-67/T6 — master plan gọi `s1-ai-mock.k6.js`) |
| 2 | Baseline table (p50/p95 per endpoint, Kafka lag, Postgres connections, CPU/mem) | ☐ khung sẵn — điền sau lần chạy đầu |
| 3 | Exit gate: real users ≥1 tuần, không P0, baseline chốt, tag `slice-1-done` | ☐ về sau slice |
