---
name: session-handoff
description: Nén conversation hiện tại thành handoff doc cho bot/turn kế — trạng thái, next steps, suggested skills, redact secrets. Dùng khi captain restart, đổi worker, kết turn còn việc dở.
agents:
  - 'captain'
  - 'dev'
  - 'task-executor'
---

# Session handoff

Nguyên tắc: **bot kế chỉ biết những gì nằm trong doc** — conversation chết cùng
turn. Handoff là cây cầu duy nhất; viết như viết cho người lạ có repo nhưng
không có ngữ cảnh.

## Doc 4 mục bắt buộc

Ghi chỗ tạm OS-agnostic (`$TMPDIR` || `/tmp`) — KHÔNG ghi vào workspace/repo:

```markdown
# Handoff: <việc đang dở>

## Trạng thái đang làm

<Bước cuối đã chạy, lệnh đang treo, file đã sửa chưa harvest, gate đang chờ ai.>

## Next steps

<Đánh số, mỗi việc 1 dòng hành động được. Việc làm ĐẦU TIÊN lên đầu.>

## Suggested skills

<Skill bot kế nên load, mỗi skill 1 dòng + vì sao. Chỉ skill thật cần.>

## Ngữ cảnh + tham chiếu

<Quyết định đã chốt + LÝ DO — thứ không nằm trong file nào khác.
Cái ĐÃ có chỗ khác: KHÔNG chép, chỉ tham chiếu path (spec/plan/rule/commit/diff).>
```

## Trình bày trong room

Gửi path doc + 1 dòng tóm tắt việc dở. Bot kế: đọc doc + mở path tham chiếu
RỒI mới hành động. Nếu room là kênh duy nhất (doc ngoài repo không attach được)
→ kèm nội dung doc trong message.

## Redact trước khi gửi

Quét lần cuối: API key, token, password, PII → `<REDACTED-<loại>>` + chỉ dẫn
lấy ở đâu (vault/env). File tạm cũng không chứa secret.

## Cấm

- Chép lại nội dung spec/plan/rule đã có (hai nguồn sự thật = cái stale lừa người đọc)
- Secret/PII trong doc
- Lưu doc vào workspace/repo
- Bàn giao "tôi nhắn lời" không doc — mất cùng turn
