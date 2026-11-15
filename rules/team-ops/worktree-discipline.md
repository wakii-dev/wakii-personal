---
paths:
  - 'team-ops/**'
  - 'worktree ops'
---

# Worktree Discipline — kỷ luật worktree (team-ops)

> Nguồn: 3 vấn đề chạy thật đêm 14-15/11 (HOI-47). Mở rộng rule 10 của `rules/team-ops/autonomy.md` — đọc rule đó trước; file này KHÔNG sửa autonomy.md, chỉ chi tiết hóa.

## 1. Tên chuẩn

- Worktree cho ticket đặt tên `hoi-<id>-<slug>` (VD: `hoi-47-discipline`), branch cùng tên tiền tố `autonomy/`. Nhánh ngoài autonomy (story, sync) theo pattern riêng của luồng đó — không đặt tên tùy hứng.
- CẤM tên chung chung (`tmp`, `test`, `wip`) — tên là khóa dọn dẹp và truy vết provenance.

## 2. Một worktree — một ticket — một worker

- Worker chỉ đụng worktree được brief chỉ đích danh. Đụng nhầm worktree khác = mất code người khác (đã xảy ra đêm 14/11: captain stash/checkout trên tree worker, mất integration của #157).
- Trước khi stash/checkout/reset trên bất kỳ worktree nào: check `git status` + worktree đó thuộc ticket nào. Không rõ provenance → KHÔNG đụng.
- Worker xong việc (DONE + captain commit) → worktree sạch; worktree treo không ai nhận là rác.

## 3. Dọn dẹp định kỳ

- Định kỳ audit toàn bộ worktree: worktree không tên chuẩn `hoi-<id>-*` hoặc không còn worker sống → dọn (`git worktree remove` + xóa branchlocal).
- Công cụ: `kit/lib/worktree-audit.mjs` — hàm `auditWorktrees(list, { workers })` pure, trả `{ cleanup, keep }`; gọi với output `git worktree list --porcelain` đã parse + danh sách worker kèm cờ `alive`.
- Worktree có artifact chưa commit (evidence, artifacts uncommitted) → force-commit evidence TRƯỚC khi remove (bài FI-458).

## 4. Grid vs floating

- Worker spawn đúng ghế grid (`team-worker-split`, rule 10 autonomy.md); pane/worktree floating ngoài grid phải close khi lane xong.
- Worktree floating ngoài grid là nguồn rác chính — audit mỗi lần tổng vệ sinh, không đợi ticket riêng.
