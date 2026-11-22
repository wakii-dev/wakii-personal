# Learner-behavior events — hợp đồng async (Kafka) topic `learner-behavior`

Nguồn sự thật cho taxonomy hành vi người học (Wakii spec §17.3 / master plan §12 T7).
**Behavior events không bao giờ bị sample away** — chúng là tài sản personalization.
Envelope GIỐNG HỆT `task-events.md` (schemaVersion/id/type/occurredAt/payload).
Golden fixtures: [`fixtures/learner-behavior/`](fixtures/learner-behavior/) —
check bằng `pnpm test:learner-events` (chạy trong verify:quick).

## Types (v1 — 6)

| type | Khi nào phát | Payload bắt buộc | Payload tuỳ chọn |
|---|---|---|---|
| `attempt.started` | học sinh vào đề/practice | `attemptId`, `userId`, `testId`, `vertical` | `clientTs`, `cohort` |
| `answer.changed` | đổi đáp án (mỗi lần) | `attemptId`, `userId`, `questionId`, `semantic` | `previousAnswer`, `newAnswer`, `clientTs` |
| `answer.skipped` | bỏ qua câu | `attemptId`, `userId`, `questionId` | `clientTs` |
| `section.moved` | chuyển section/part | `attemptId`, `userId`, `fromSection`, `toSection` | `clientTs` |
| `explanation.viewed` | mở giải thích | `attemptId`, `userId`, `questionId` | `durationMs` |
| `audio.replayed` | nghe lại audio | `attemptId`, `userId`, `mediaRef`, `replayNo` | `positionMs` |

Quy tắc:
- `id` = UUIDv4, khóa idempotency của consumer (như task-events).
- `semantic` = một trong 12 semantics chuẩn (`S1..S12`, master plan §21.1) — KHÔNG dùng enum legacy.
- `newAnswer`/`previousAnswer` tự do theo semantic nhưng **không chứa secret/PII ngoài userId** (PDPD §12.6).
- Consumer đầu tiên (S1): report-svc ingest. Personalization subscribe từ S4.
- Thêm type mới = PR vào file này + fixture tương ứng (enum type đóng).
