# exams-svc — Exams domain (T4: durable-accept + ONE scorer + partitions)

Fastify + TS, **port 3004** (conventions/05). Contract-first: [contracts/openapi/exams.yaml](../../contracts/openapi/exams.yaml)
(`servers.url: /api/exams` — service mount đúng prefix này, conventions/08).

**Trạng thái T4 (2026-10-31):** submit path là durable-accept ĐÚNG nghĩa §3.5 —
DB-backed (`DATABASE_URL` có):
idempotency key validate qua registry `exams.idempotency_keys` (global uniqueness
DB-enforced; replay cùng key → 202 CÙNG handle), final answers + đóng attempt +
outbox `exam.submitted` trong **MỘT tx**, 202 + handle (KHÔNG bao giờ trả score).
Scoring worker (Kafka group `exams-scoring`) consume `exam.submitted` → **ONE
authoritative scorer** (`scoring/engine.ts` — client KHÔNG bao giờ chấm, split-brain
fix R3) + transform theo vertical (`scoring/transforms/ielts-band.ts` port legacy
`score-util.ts` · `scoring/transforms/toeic-990.ts`) → `exams.results` + status
`partial|scored` + outbox `exam.scored` (cũng 1 tx). Event contract:
[contracts/events/exam-events.md](../../contracts/events/exam-events.md) (topic
`exam-events`, key = attemptId, DLQ chung `task-events.dlq`).
Schema partitioned from day one (§12.3 L0): canonical DDL
[contracts/db/exams-schema.sql](../../contracts/db/exams-schema.sql) — `attempts`/
`answers` PARTITION BY RANGE theo tháng (diff-guard `db/schema-diff.test.ts`).
Active forms pre-warmed trong memory (`forms.cache.ts` — start-herd mitigation,
Appendix C: single-flight, 200 fetch đồng thời = 1 upstream call).

**S3a-T5 (2026-10-31) — autosave consumer:** group `exams-autosave` consume topic
`session-events` (`session.autosaved` — buffer 5s/50-events của exam-session-svc
Go) → `applyAutosaveBatch` upsert `exams.answers`: guard attempt còn `open`
(draft sau submit KHÔNG đè final) + resolve `semantic` từ form (KHÔNG tin client,
như submit) + latest-wins per (attempt_id, question_uuid) — idempotent theo
end-state. Hợp đồng: [contracts/events/session-events.md](../../contracts/events/session-events.md).
`scoreSubmission` đọc answers dedupe latest-per-question (draft + final có thể
cùng tồn tại cho 1 câu).

**Dual-mode:** KHÔNG `DATABASE_URL` → mock in-memory (T3 fallback — compose hiện
chưa wire DB/schema `exams`; platform wiring là đầu việc platform/**). Mock mode
giữ nguyên behavior T3 (scoring 2-phase timer) để compose/boot không vỡ.

## API (đều cần Bearer JWT — service tự verify, conventions/08 rule 4)

| Endpoint | Mô tả |
|---|---|
| `GET /api/exams/v1/forms/:formId` | Form (student view) QUA FormCache + `mockAttemptId` — **DEPRECATED affordance** (transition, ai-mock-test remote vẫn gọi); flow thật dùng POST /v1/attempts |
| `POST /api/exams/v1/attempts` | **T4 flow thật**: create attempt (status open). Body: `{formId}` → **201** + Attempt view (attemptId dùng cho submit); form lạ → 404 |
| `POST /api/exams/v1/attempts/:attemptId/submit` | Durable-accept: **202 + handle** (`submissionId`), KHÔNG trả score. Body: `{idempotencyKey: uuid, answers?: [{questionUuid, value}]}`. Replay cùng key → 202 cùng handle; khác key sau khi submit → **409 CONFLICT**; key tái dụng chéo attempt → 409 (registry) |
| `GET /api/exams/v1/attempts/:attemptId` | Status `open\|pending\|partial\|scored` + `result` (rawScore/perQuestion/**scaled** — transform output) khi scoring worker đã chấm |
| `/healthz` `/readyz` (+ mirror `/api/exams/healthz\|readyz`) | conventions/02 — DB mode: readyz = postgres ping + attempts seeded (rule 2) |

Mock forms: `form-ielts-mock-001` (5 câu: 4 exact + 1 record-audio AI) ·
`form-toeic-mock-001` (6 câu: L 3 + R 3 — exercised transform toeic-990).
`mockAttemptId` = `a0000000-0000-4000-8000-<hex12>` (derive deterministic từ
formId + năm/tháng — DB mode seed theo (formId, tháng) nên mỗi tháng attempt mới).

## Luồng submit → score (T4 thật)

```
POST submit ──tx──▶ attempts(pending) + answers + outbox(exam.submitted) ──▶ 202 + handle
OutboxRelay (poll 500ms) ──▶ Kafka `exam-events` (key=attemptId)
ScoringWorker (group exams-scoring) ──▶ engine exact + transform vertical ──tx──▶
  exams.results (PK attempt_id, ON CONFLICT DO NOTHING = idempotent) +
  attempts(status partial|scored) + outbox(exam.scored)
```

Retry ×3 in-memory → DLQ `task-events.dlq` (conventions/09 rule 7); manual offset
commit SAU khi DB tx; replay broker → dedupe (results PK + registry) không emit
event thứ hai. `KAFKA_BROKERS` trống → relay + worker KHÔNG start (lazy-connect,
service vẫn boot — rule 1).

## Gateway cutover (T3)

Route thật `location /api/exams/` → `exams-svc:3004` trong `platform/gateway/nginx/nginx.conf`
(presence-check 401 + **limit_req zone=submit burst=20** — submit-storm guard đi theo cutover);
block 503 `/api/exams/` đã XOÁ khỏi `legacy-mirror.conf` theo đúng chỉ dẫn strangler của file đó.

## Env (conventions/06)

| Var | Bắt buộc | Default | Ghi chú |
|---|---|---|---|
| `PORT` | ✓ | 3004 | container port FIXED (conventions/05) |
| `JWT_SECRET` | ✓ | — | verify Bearer JWT (auth-svc sign) |
| `DATABASE_URL` | | (mock mode) | CÓ = DB mode durable-accept thật + migrations chạy lúc boot (schema `exams` — role riêng khi compose wire: pattern node-svc) |
| `KAFKA_BROKERS` | | (rỗng = off) | relay + scoring worker; thiếu → warn + không start (lazy-connect) |
| `CORS_DEV_ORIGIN` | | (deny) | conventions/07 |
| `LOG_LEVEL` | | info | conventions/03 |
| `EXAMS_SCORING_DELAY_MS` | | 1000 | mock mode phase 1 (exact scoring) |
| `EXAMS_AI_DELAY_MS` | | 2000 | mock mode phase 2 (AI record-audio), cộng thêm |

## Dev

```sh
cd services/exams-svc
pnpm install --frozen-lockfile --ignore-workspace   # standalone lockfile (như node-svc/auth-svc)
pnpm test            # vitest — 75 unit (không cần DB)
# Contract test trên postgres thật (§3.5 double-submit → 1 attempt, 2×202, cùng handle):
EXAMS_TEST_DATABASE_URL="postgres://postgres@127.0.0.1:55433/exams_test" pnpm test
pnpm build           # tsc
pnpm dev             # tsx watch — PORT=3004
pnpm generate:types  # từ contracts/openapi/exams.yaml (CI drift-check)
```

## Verify e2e qua gateway (DoD T3, mock mode — vẫn đúng khi compose chưa wire DB)

```sh
# stack: docker compose -f platform/docker-compose.yml --env-file platform/.env up -d exams-svc gateway
TOKEN=$(curl -s localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"alice@demo.local","password":"demo-password"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).accessToken')
FORM=$(curl -s localhost:8080/api/exams/v1/forms/form-ielts-mock-001 -H "Authorization: Bearer $TOKEN")
ATTEMPT=$(echo "$FORM" | node -pe 'JSON.parse(require("fs").readFileSync(0)).mockAttemptId')
curl -si localhost:8080/api/exams/v1/attempts/$ATTEMPT/submit -X POST \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"idempotencyKey":"11111111-1111-4111-8111-111111111111"}' | head -1   # → HTTP/1.1 202
sleep 4   # scoring 1s + AI 2s
curl -s localhost:8080/api/exams/v1/attempts/$ATTEMPT -H "Authorization: Bearer $TOKEN"  # → status: scored + result
```

## Follow-up (ngoài scope T4 — platform/** + task sau)

1. **Compose wiring (platform):** init script thêm schema `exams` + role `exams_svc`,
   compose exams-svc thêm `DATABASE_URL`/`KAFKA_BROKERS` + `depends_on: postgres`
   (hiện service chạy mock mode trong compose — pgdata volume cũ cần `down -v` theo
   gotcha auth-real SF-5).
2. **`exams.test_forms`** — form load từ DB thay mock data (FormCache loader sẵn sàng).
3. **grading.requested** — emit cho câu AI (`record-audio`) + merge `grading.completed`
   (ai-grading-svc) để partial → scored; hiện partial là trạng thái dừng (đúng contract).
4. **Partition rolling job** — pg_partman/cron tạo partition tháng+1 (§12.3 L0).
