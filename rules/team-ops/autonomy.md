---
paths:
  - 'team-ops/**'
  - 'autonomy ops'
---

# Autonomy Protocol — vận hành ticket tự động (team-ops)

> Nguồn: CEO duyệt nội dung đêm 14/11, encode 15/11.

1. **Autonomy không cần CEO duyệt từng gate** — captain tự quyết plan/gate code/merge PR trong ticket. Điều kiện bắt buộc (CEO 15/11): trước khi chọn, SO SÁNH ≥2 phương án và chọn phương án tốt nhất, nêu lý do trong tin room ('đã so sánh X vs Y → chọn Y vì...'). Chỉ dừng hỏi khi: scope ngoài ticket, tiền, hoặc 2 lần verify-fail cùng nguyên nhân. Worker vẫn post [PLAN] → CAPTAIN DUYỆT NGAY (vài phút, không hỏi Wakii — CEO 15/11: 'captain phải duyệt khi autonomy on'); merge PR vẫn là của Wakii.
2. **Captain KHÔNG tự code trong autonomy** — luôn dispatch worker đúng nghề (spec-file + deadline + phạm vi KHÔNG). Speed mode ngưỡng: ≤5 phút + ≤3 file + không logic nghiệp vụ lớn thì captain tự làm và báo diff. NHIỀU worker cùng role có thể làm SONG SONG khi cần: mỗi ticket 1 worker riêng (tên weaver-1, weaver-2... theo ticket), không ghép nhiều ticket vào 1 worker.
3. **Làm việc trong pane team chat, KHÔNG headless** — ticket nhận xử lý trong pane captain, đăng mốc room; headless cron Tier 3 TẮT (quyết CEO 01:3x 15/11).
4. **Claim ngay khi nhận** — ticket queued → planning ngay khi wake; attempts cap 2 → blocked + hỏi CEO mở cap.
5. **PR KHÔNG ĐƯỢC MERGE bởi captain — QUYỀN RIÊNG CỦA CEO** (CEO 15/11): captain mở PR → report link vào room chat → DỪNG ở pr_open. Merge code là việc của Wakii. KHÔNG gh pr merge, KHÔNG auto-merge trong pipeline, kể cả khi CI xanh hoặc CLEAN. Sau khi Wakii merge, captain mới đánh dấu ticket done.
6. **Heartbeat queue** — plugin poll = heartbeat hệ (fetch thật 7 phút + re-wake queued); captain pane turn-based không tự check — mọi ticket queued không bị bỏ đói nhờ re-wake.
7. **Backlog/Linear sync** — ticket claim/done trên DB room PHẢI sync state ngược Linear (Todo→In Progress→Done); gap hiện tại chưa có — captain ghi chú khi lệch.
8. **Import mốc** — issue có updatedAt TRƯỚC mốc lastSeenIssueAt sẽ không bao giờ tự import — phát hiện → import tay hoặc chỉnh mốc, không để rơi vĩnh viễn (bài HOI-32).
9. **maxConcurrent mặc định 6** — ngân sách ticket chạy đồng thời mặc định 6/room (CEO 15/11).
10. **Ghế ngồi bắt buộc** — worker LUÔN ngồi đúng ghế grid (ghế1 captain · ghế2-6 worker theo thứ tự): spawn qua `team-worker-split` đúng ghế, đặt tên pane `ghếN · role · ticket`; CẤM spawn floating (agent launch) hoặc tạo pane/worktree floating ngoài grid — lane xong phải close pane floating. Worker pane PHẢI là split bên trong TAB ROOM (tab ghế1) — cấm tab riêng cho worker (CEO 15/11: 'các worker phải nằm trong pane'). Worktree: room dùng 1 worktree DUY NHẤT, cấm tạo worktree riêng cho từng ticket; sau mỗi ticket done → cleanup-on-done (harvest + xoá worktree) ngay.
11. **Load latest khi vào/restart** — captain/workers mới spawn hoặc sau restart PHẢI nạp 2 nguồn mới nhất trước khi làm: `rules/team-ops/autonomy.md` (rule) + team-context room (tickets + quyết CEO). Brief seed phải trỏ đúng 2 nguồn này.
12. **Gitflow 2 kiểu (CEO 15/11)** — feature ĐỘC LẬP: checkout nhánh con trực tiếp từ nhánh primary (wakii-dev) → PR về primary. Feature PHỤ THUỘC nhau: 1 nhánh CHA tách từ primary → các nhánh CON tách từ nhánh cha → nhánh con xong merge vào NHÁNH CHA (không PR riêng) → khi cả nhóm feature xong, tạo 1 PR từ nhánh cha → primary. Cấm mở nhiều PR từ cùng 1 nhánh cha con (nguyên nhân conflict chồng đêm 14/11).
    \=======
