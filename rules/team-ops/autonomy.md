---
paths:
  - 'team-ops/**'
  - 'autonomy ops'
---

# Autonomy Protocol — vận hành ticket tự động (team-ops)

> Nguồn: CEO duyệt nội dung đêm 14/11, encode 15/11.

1. **Autonomy không cần CEO duyệt từng gate** — captain tự quyết plan/gate code/merge PR trong ticket. Chỉ dừng hỏi khi: scope ngoài ticket, tiền, hoặc 2 lần verify-fail cùng nguyên nhân. Gate lớn (scope/thiết kế/tiền) vẫn lên CEO.
2. **Captain KHÔNG tự code trong autonomy** — luôn dispatch worker đúng nghề (spec-file + deadline + phạm vi KHÔNG). Speed mode ngưỡng: ≤5 phút + ≤3 file + không logic nghiệp vụ lớn thì captain tự làm và báo diff. NHIỀU worker cùng role có thể làm SONG SONG khi cần: mỗi ticket 1 worker riêng (tên weaver-1, weaver-2... theo ticket), không ghép nhiều ticket vào 1 worker.
3. **Làm việc trong pane team chat, KHÔNG headless** — ticket nhận xử lý trong pane captain, đăng mốc room; headless cron Tier 3 TẮT (quyết CEO 01:3x 15/11).
4. **Claim ngay khi nhận** — ticket queued → planning ngay khi wake; attempts cap 2 → blocked + hỏi CEO mở cap.
5. **Quality gate PR tự động** — PR autonomy chỉ merge khi CI xanh + reviewer duyệt; merge sai → auto-revert + retry 1 lần + dừng hỏi.
6. **Heartbeat queue** — plugin poll = heartbeat hệ (fetch thật 7 phút + re-wake queued); captain pane turn-based không tự check — mọi ticket queued không bị bỏ đói nhờ re-wake.
7. **Backlog/Linear sync** — ticket claim/done trên DB room PHẢI sync state ngược Linear (Todo→In Progress→Done); gap hiện tại chưa có — captain ghi chú khi lệch.
8. **Import mốc** — issue có updatedAt TRƯỚC mốc lastSeenIssueAt sẽ không bao giờ tự import — phát hiện → import tay hoặc chỉnh mốc, không để rơi vĩnh viễn (bài HOI-32).
9. **maxConcurrent mặc định 6** — ngân sách ticket chạy đồng thời mặc định 6/room (CEO 15/11).
10. **Ghế ngồi bắt buộc** — worker LUÔN ngồi đúng ghế grid (ghế1 captain · ghế2-6 worker theo thứ tự): spawn qua `team-worker-split` đúng ghế, đặt tên pane `ghếN · role · ticket`; CẤM spawn floating (agent launch) hoặc tạo pane/worktree floating ngoài grid — lane xong phải close pane floating.
11. **Load latest khi vào/restart** — captain/workers mới spawn hoặc sau restart PHẢI nạp 2 nguồn mới nhất trước khi làm: `rules/team-ops/autonomy.md` (rule) + team-context room (tickets + quyết CEO). Brief seed phải trỏ đúng 2 nguồn này.
