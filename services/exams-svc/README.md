# exams-svc — Exams domain (T3 cutover, MOCK)

Fastify + TS, **port 3004** (conventions/05). Contract-first: [contracts/openapi/exams.yaml](../../contracts/openapi/exams.yaml)
(`servers.url: /api/exams` — service mount đúng prefix này, conventions/08).

**Trạng thái T3 (2026-10-30):** service mock KHÔNG DB — attempts in-memory, forms là
mock data conform **question schema v1** (T1 — `app/shared/question`: 10 answer-semantics,
`semantic` + `rendererId` + `scorerKind` mỗi question, server-only answer fields bị
strip khỏi student payload). Scoring là mock 2 phase in-process:
`submit 202` → `pending` → *(EXAMS_SCORING_DELAY_MS)* → `partial` (exact xong, record-audio AI chưa) → *(+EXAMS_AI_DELAY_MS)* → `scored`.
Seam Kafka thật (`grading.requested` → `exam.scored`) lands ở S3a — chỉ đổi timer → producer/consumer, contract không đổi.

## API (đều cần Bearer JWT — service tự verify, conventions/08 rule 4)

| Endpoint | Mô tả |
|---|---|
| `GET /api/exams/v1/forms/:formId` | Form mock (student view) + `mockAttemptId` — attempt mở sẵn để submit (affordance của mock; attempt creation thật ở S3a) |
| `POST /api/exams/v1/attempts/:attemptId/submit` | Durable-accept: **202 + handle** (`submissionId`), KHÔNG trả score. Body: `{idempotencyKey: uuid, answers?: [{questionUuid, value}]}`. Replay cùng key → 202 cùng handle; khác key sau khi submit → **409 CONFLICT** |
| `GET /api/exams/v1/attempts/:attemptId` | Status `open\|pending\|partial\|scored` + `result` (rawScore/perQuestion) khi đã chấm |
| `/healthz` `/readyz` (+ mirror `/api/exams/healthz\|readyz`) | conventions/02 — readyz kiểm attempts store đã seed (rule 2) |

Mock form duy nhất: `form-ielts-mock-001` (5 câu: single-choice, multi-choice,
three-way, text-blank, record-audio — legacy `type` lấy từ legacy-map S3a-T1).
`mockAttemptId` = `a0000000-0000-4000-8000-fec001000000` (derive deterministic từ formId).

## Gateway cutover (T3)

Route thật `location /api/exams/` → `exams-svc:3004` trong `platform/gateway/nginx/nginx.conf`
(presence-check 401 + **limit_req zone=submit burst=20** — submit-storm guard đi theo cutover);
block 503 `/api/exams/` đã XOÁ khỏi `legacy-mirror.conf` theo đúng chỉ dẫn strangler của file đó.

## Env (conventions/06)

| Var | Bắt buộc | Default | Ghi chú |
|---|---|---|---|
| `PORT` | ✓ | 3004 | container port FIXED (conventions/05) |
| `JWT_SECRET` | ✓ | — | verify Bearer JWT (auth-svc sign) |
| `CORS_DEV_ORIGIN` | | (deny) | conventions/07 |
| `LOG_LEVEL` | | info | conventions/03 |
| `EXAMS_SCORING_DELAY_MS` | | 1000 | mock phase 1 (exact scoring) |
| `EXAMS_AI_DELAY_MS` | | 2000 | mock phase 2 (AI record-audio), cộng thêm |

KHÔNG `DATABASE_URL` — chưa có DB (S3a thêm schema `exams`).

## Dev

```sh
cd services/exams-svc
pnpm install --frozen-lockfile --ignore-workspace   # standalone lockfile (như node-svc/auth-svc)
pnpm test            # vitest — 13 tests (health/envelope/JWT + forms + submit + lifecycle)
pnpm build           # tsc
pnpm dev             # tsx watch — PORT=3004
pnpm generate:types  # từ contracts/openapi/exams.yaml (CI drift-check)
```

## Verify e2e qua gateway (DoD T3)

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
