# Grading events — hợp đồng async (Kafka) topic `grading-events`

Nguồn sự thật cho event chấm điểm AI (master plan §3.3/§3.5 — `ai-grading-svc`).
Envelope GIỐNG HỆT `task-events.md` (schemaVersion/id/type/occurredAt/payload) —
`id` = UUIDv4, KHÓA IDEMPOTENCY của consumer (KHÔNG dùng attemptId — 1 attempt có
nhiều job hợp lệ: speaking + writing). Golden fixtures: [`fixtures/`](fixtures/).
Quy tắc vận hành: [platform/conventions/09-async-messaging.md](../../platform/conventions/09-async-messaging.md).

## Types

| type | Khi nào phát | Payload bắt buộc | Payload tuỳ chọn |
|---|---|---|---|
| `grading.requested` | producer chấm bài (ai-mock/exams) đẩy job vào queue | `attemptId` uuid · `kind` (`speaking\|writing\|reasoning`) · `prompt` string | `audioRef` (media key — speaking) · `text` (bài viết — writing/reasoning) |

`grading.completed` (attemptId · kind · score 0–100 · subscores · providerRunId) —
lands cùng batch report-svc ingest (routes/grading.ts `TODO-PERSIST`). Thêm type
mới = PR vào file này + fixture tương ứng (enum type đóng).

## Topics + consumer group — filter-by-type convention

| Topic | Dùng |
|---|---|
| `grading-events` | Event ở bảng trên. Message **key = `payload.attemptId`** — thứ tự per-attempt |
| `task-events.dlq` | DLQ CHUNG boilerplate (conventions/09 rule 7) — message gốc + metadata lỗi |

| Group | Nhận | Bỏ qua |
|---|---|---|
| `ai-grading-jobs` (ai-grading-svc consumer) | **CHỈ** `grading.requested` | mọi type khác |

Consumer rules (conventions/09): idempotent theo envelope `id` — replay không sinh
job thứ hai; manual offset commit SAU khi job ghi vào store; retry ×3 in-memory hết
lượt → `task-events.dlq`; lazy-connect — `KAFKA_BROKERS` thiếu = consumer KHÔNG
start, service vẫn boot. Provider resolve qua `GRADING_PROVIDER` — `fake` mặc định.
