---
paths:
  - 'team-ops/**'
  - 'working-tree'
---

# Single Writer — kỷ luật working tree chính (team-ops)

> Nguồn: mất việc 2 lần ngày 29/11 — `merge --abort` xoá file WIP của weaver, `stash` quét nhầm file WIP của smith trên working tree chung.

1. Một thời điểm CHỈ MỘT agent sửa working tree chính. Agent còn lại làm trên worktree riêng (nhánh riêng từ HEAD hiện hành), xong nhờ chủ tree merge — không tự merge, không tự commit hộ.
2. Commit nhỏ theo bước, mỗi bước commit được đứng yên và xanh; WIP untracked nằm lâu trên tree chung là rủi ro mất việc, không phải cache.
3. Khi tree có người khác, commit bằng pathspec đúng file của mình (`git commit -- <file>...`), không bao giờ `git add -A` / `git add .` / `git stash` không có pathspec.
4. Trước khi merge/rebase/abort/stash trên tree chung: `git status` và thông báo cho người đang giữ WIP (nếu còn) — hai lệnh đó xoá WIP không cảnh báo.

Ví dụ:

- WRONG: weaver đang sửa `src/renderer/...` chưa commit → smith chạy `git merge --abort` trên tree → file weaver biến mất.
- CORRECT: smith cần tree sạch → làm trong worktree `orca-wt/*`, xong nhờ chủ tree merge; cần gấp cây chính thì `git status` trước, chỉ stage đúng file mình bằng pathspec.
