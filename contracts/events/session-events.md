# Session events — hợp đồng async (Kafka) topic `session-events`

Nguồn sự thật cho autosave buffer (master plan §16 T5: exam-session-svc Go —
WS gateway 10k concurrent, speech stream-through, presence Redis, autosave
buffering). FE đẩy draft diff qua WS → exam-session-svc buffer theo attempt →
flush batch ra topic này (**mỗi 5s hoặc 50 events tùy cái nào đến trước** —
Appendix C: Postgres nhìn thấy write mượt, không bao giờ thấy storm 10k).
Consumer = exams-svc group `exams-autosave` → upsert `exams.answers`.

Envelope GIỐNG HỆT `task-events.md` (schemaVersion/id/type/occurredAt/payload) —
`id` = UUIDv4 sinh trong exam-session-svc lúc flush, KHÓA IDEMPOTENCY của
consumer (replay broker là mặc định — consumer idempotent theo end-state, xem
dưới). JSON Schema máy đọc: [`session.autosaved.schema.json`](session.autosaved.schema.json).
Golden fixture: [`fixtures/session.autosaved.json`](fixtures/session.autosaved.json).
Quy tắc vận hành: [platform/conventions/09-async-messaging.md](../../platform/conventions/09-async-messaging.md).

## Types

| type | Khi nào phát | Payload bắt buộc | Payload tuỳ chọn |
|---|---|---|---|
| `session.autosaved` | buffer flush 5s/50-events của 1 attempt (1 envelope = 1 batch nhiều events cùng attempt) | `attemptId` uuid · `events` array (≥1) | `userId` string · `batchId` uuid |

`events[i]` (draft diff của 1 câu):

| Field | Bắt buộc | Ý nghĩa |
|---|---|---|
| `questionUuid` | ✓ | câu hỏi đang soạn |
| `payload` | ✓ | giá trị nháp hiện tại per-semantic (shape như AnswerValue exams.yaml §Answers — string / string[] / statement-blank map / audioRef) |
| `seq` | — | số thứ tự per-attempt do FE gán (debug/ordering guard — consumer KHÔNG phụ thuộc) |
| `clientTs` | — | RFC3339 UTC do FE đóng dấu |

Quy tắc:
- `id` = UUIDv4 — khóa idempotency của consumer. Vì 1 envelope gói N events,
  idempotency theo END-STATE: upsert latest-wins per `(attempt_id, question_uuid)`
  — replay cùng envelope = cùng end-state (không nhân đôi dòng).
- **`semantic` KHÔNG nhận từ client** — consumer resolve server-side từ form của
  attempt (giống submit — `repo.pg.ts semanticByUuid`); không rõ → `unknown`.
  Client gửi đáp án, server là nguồn sự thật taxonomy (schema v1, 10 semantics).
- `payload` không chứa secret/PII ngoài giá trị đáp án (PDPD §12.6). Audio
 KHÔNG BAO GIỜ đi qua topic này — audio là stream-through (§3.3/§12.6: speaking
 audio không bao giờ persist vào Postgres).
- Envelope đi qua producer trực tiếp (KHÔNG qua DB outbox — exam-session-svc
 KHÔNG có DB để pair mutation; deviation có chủ đích khỏi conventions/09 rule 2,
 duyệt ở review T5): durability = buffer retry + FE reconnect resend; mất buffer
 khi crash = mất tối đa 5s draft, submit là đường durable-accept thật (§3.5).
- Message **key = `payload.attemptId`** — thứ tự per-attempt trong 1 partition
 (upsert serial per attempt, không race giữa 2 batch cùng attempt).

## Topics + consumer group — filter-by-type convention

| Topic | Dùng |
|---|---|
| `session-events` (4 partitions) | Event ở bảng trên |
| `task-events.dlq` | DLQ CHUNG boilerplate (conventions/09 rule 7) — message gốc + metadata lỗi |

| Group | Nhận | Bỏ qua |
|---|---|---|
| `exams-autosave` (exams-svc autosave consumer) | **CHỈ** `session.autosaved` | mọi type khác |
| (report-svc / personalization-svc — sau này) | fan-out draft analytics | — |

Consumer rules (conventions/09): idempotent theo end-state (trên); **guard
attempt đã đóng** — attempt không còn `open` → batch bị bỏ qua (draft sau submit
không được đè final answers); manual offset commit SAU khi DB tx commit; retry ×3
in-memory hết lượt → `task-events.dlq`; lazy-connect — `KAFKA_BROKERS` thiếu =
consumer không start, exams-svc vẫn boot.
