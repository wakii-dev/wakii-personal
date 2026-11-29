---
paths:
  - 'team-ops/**'
  - 'preflight'
---

# Preflight — 4 mệnh lệnh bắt buộc trước khi mời warden (team-ops)

> Nguồn: captain chốt 29/11 (item 15, việc A) — worker gửi "cứ thế" cho warden dọn là vi phạm; warden từ chối nhận lời mời thiếu evidence.

Mọi worker PHẢI chạy đủ 4 lệnh dưới trên ĐÚNG vùng mình sửa, TRƯỚC khi mời warden (W2), và đính kèm evidence raw (exit codes + output cuối) vào lời mời:

1. **Lint vùng** — `pnpm oxlint <file/cáj thư mục đã sửa>` → exit 0.
2. **Typecheck vùng** — `pnpm typecheck` (hoặc typecheck:web với renderer) → exit 0.
3. **Test vùng** — test file/thư mục liên quan thay đổi (`pnpm test <paths>`) → exit 0, ghi số test pass.
4. **Scope check** — `git status --short` + `git diff --stat`: chỉ file thuộc phạm vi task; file lạ = loại ra trước khi commit.

Thiếu bất kỳ evidence nào = warden TỪ CHỐI nhận verify, trả về W1.5 (tự chữa ≤3 vòng).

Ví dụ:

- WRONG: "xong rồi, warden xem giúp" — không đính evidence, diff có file lạ, test chưa chạy.
- CORRECT: lời mời kèm 4 exit codes + `Test Files 1 passed (1) / Tests 4 passed (4)` + `git diff --stat` chỉ đúng 2 file của task.

## Probe UI tự động hóa — quy ước chống ghost draft (29/11, hunt F2-ghost)

Mọi bot probe UI (CDP/automation) **clear draft scope đầu phiên**: `writeNativeChatDraftCache(scope,'')` hoặc clear đúng store (IndexedDB `orca-native-chat-composer-drafts`/`drafts`) trước khi gõ. Nhớ kỹ thuật: `Input.insertText`/synthetic events không fire đủ editorChange → draft store lưu text rác + send flag desync; dùng keyboard events thật như mason, hoặc tự dọn như trên. (Nguồn: hunt F2-ghost — IDB record residue, không phải product bug.)
