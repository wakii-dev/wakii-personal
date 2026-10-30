# Exam events — hợp đồng async (Kafka) topic `exam-events`

Nguồn sự thật cho vòng đời submit → score (master plan §3.5: durable-accept →
async scoring → fan-out). Producer = exams-svc (transactional outbox
`exams.outbox` — conventions/09 rule 2); consumer = exams-svc scoring worker.
Envelope GIỐNG HỆT `task-events.md` (schemaVersion/id/type/occurredAt/payload) —
`id` = UUIDv4, KHÓA IDEMPOTENCY của consumer (1 attempt sinh đúng 1
`exam.submitted` per submissionId, nhưng replay broker là mặc định — dedupe theo
`id`). Golden fixtures: [`fixtures/exam.submitted.json`](fixtures/exam.submitted.json),
[`fixtures/exam.scored.json`](fixtures/exam.scored.json).
Quy tắc vận hành: [platform/conventions/09-async-messaging.md](../../platform/conventions/09-async-messaging.md).

## Types

| type | Khi nào phát | Payload bắt buộc | Payload tuỳ chọn |
|---|---|---|---|
| `exam.submitted` | submit tx COMMIT (attempt đóng + answers persist + outbox CÙNG 1 tx) | `attemptId` uuid · `submissionId` uuid (handle 202) · `formId` string · `vertical` string (`ielts\|toeic\|sat\|thpt\|cambridge`) | `userId` · `answerCount` int · `submittedAt` RFC3339 |
| `exam.scored` | scoring worker ghi `exams.results` + update status (1 tx) | `attemptId` uuid · `submissionId` uuid · `status` (`partial\|scored`) · `rawScore` number | `scaled` object (transform output — ielts-band/toeic-990) · `aiPending` bool · `scoredAt` RFC3339 |

`grading.requested` / `grading.completed` (phần subjective — speaking/writing)
là hợp đồng riêng của [`grading-events.md`](grading-events.md); exams-svc sẽ emit
`grading.requested` khi tích hợp ai-grading-svc (task riêng) — type enum ở đây
đóng, chỉ 2 giá trị trên.

## Topics + consumer group — filter-by-type convention

| Topic | Dùng |
|---|---|
| `exam-events` | Event ở bảng trên. Message **key = `payload.attemptId`** — thứ tự per-attempt trong 1 partition |
| `task-events.dlq` | DLQ CHUNG boilerplate (conventions/09 rule 7) — message gốc + metadata lỗi |

| Group | Nhận | Bỏ qua |
|---|---|---|
| `exams-scoring` (exams-svc scoring worker) | **CHỈ** `exam.submitted` | mọi type khác (kể cả `exam.scored` do chính nó emit) |
| (report-svc / personalization-svc — S1 ingest, sau này) | fan-out §3.5 step 5 | — |

Consumer rules (conventions/09): idempotent theo envelope `id` — scoring worker
upsert `exams.results` (PK attempt_id, output deterministic) và CHỈ emit
`exam.scored` khi lần đầu chấm (replay = kết quả đã có, không event thứ hai);
manual offset commit SAU khi DB tx commit; retry ×3 in-memory hết lượt →
`task-events.dlq`; lazy-connect — `KAFKA_BROKERS` thiếu = relay + consumer
KHÔNG start, service vẫn boot.
