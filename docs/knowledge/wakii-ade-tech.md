# wakii-ade — Trạng thái kỹ thuật dài hạn (project-tech)

> File kỹ thuật theo project — KHÁC KB nghiệp vụ BA (`docs/knowledge/<project>.md`).
> Captain/công cụ ghi 1 dòng sau mỗi lần phát hiện điều mới (trap đã mắc, đường
> dẫn đúng...), dedupe theo nội dung. Worker mới + captain mới nạp file này qua
> khối "PROJECT-TECH" trong brief (team-session-brief / spawn headless).
> Mỗi mục kèm ngày + nguồn. Format: `- <điều> [ngày nguồn]`

## Quyết định kiến trúc đã chốt

- Kit team-chat chỉ sống trong repo wakii (không tách repo) — sửa wakii → rehash fingerprint + kitHash → push wakii-dev. [22/09, CEO ruling — memory kit-drift-guard-and-sync-flow]
- Worker KHÔNG commit — DONE xong chờ captain verify + commit; worker chen commit của session khác làm vỡ stash probe. [15/11, CEO ruling — memory worker-no-commit-captain-verifies]
- Autonomy pipeline: ticket = state machine trong DB (tickets) + captain-loop runner trong plugin host + fence 3 cổng; captain headless KHÔNG bao giờ `gh pr merge`. [14/11, HOI-23]
- Brief spawn headless captain = chuỗi policy trong `spawnHeadlessCaptain` (main.mjs) — POLICY room chỉ post 1 lần nên brief là kênh hiện hành. [14/11, HOI-26]
- Integration merge = push `<branch>:wakii-dev`; local checkout tên `wakii-main` (tên branch `wakii-dev` bị cấm làm local). [memory wakii-dev-integration-layout]

## Đường dẫn chuẩn (bin, DB, snapshot)

- team-chat.db ĐÚNG = `$ORCA_APP_DATA/team-chat/team-chat.db`; file rỗng `team-chat.db` ở gốc app-data là xác — đừng đọc nhầm. Đọc: `sqlite3 "file:$DB?mode=ro"`. [15/11, HOI-40]
- bin team-chat/team-orch mặc định ghi DB PROD nếu thiếu `ORCA_APP_DATA` — mọi exec bin phải derive env từ instance. [14/11, memory team-chat-bin-default-prod-db]
- Plugin snapshot: `~/Library/Application Support/<app>/...` KHÔNG tự re-extract khi app update — rename dir đúng contentHash TRƯỚC restart; `orca plugin restart` có thể không swap worker (🔄 không 🎟 = worker cũ). [memory plugin-host-snapshot-swap-traps]
- Panel chỉ có `storage.*`, KHÔNG có fs — file ngoài worktree phải qua slot main.mjs. [memory team-chat-panel-sandbox-no-fs]
- vitest binary ở repo chính — chạy trong worktree bằng binary repo chính (pattern hoi30); so baseline bằng BỘ tên FAIL, không so số. [memory hoi30-headless-vitest-worktree-quirks]

## Quirks máy / platform

- `git stash` + pop LÀM MẤT staged index (file M) — so baseline bằng `git show HEAD:file`; lỡ dính thì `git add` lại đúng bộ. [memory wakii-git-stash-drops-staged-index]
- KHÔNG đụng git trong worktree worker đang sống (checkout/stash captain đã xoá code worker 2 lần đêm 14/11). [15/11, buổi báo CEO — memory captain-commit-race-lint-staged-empty]
- Job nền dài LUÔN bọc `caffeinate -is` — idle sleep đóng băng job. [memory caffeinate-for-long-background-jobs]
- `rg -rn` = `--replace 'n'` ăn mất output — chỉ dùng `rg -n` / `rg -l`. [memory rg-r-flag-replace-trap]
- Backtick trong chuỗi double-quote = shell substitution ăn nội dung — tin/arg dài LUÔN single-quote. [memory shell-backtick-doublequote-substitution]
- `docs/**` gitignored — file kiến thức mới cần `git add -f` nếu muốn mọi worktree thấy (precedent: docs/knowledge/adr/0001 tracked). [15/11, HOI-40]
- electron-vite dev KHÔNG tự restart main process khi sửa main code. [memory plugin-worker-dev-db-consent-fix]
- execFile KHÔNG có option input — cần stdin thì dùng spawnSync. [memory hoi25-s2-pane-persistence-quirks]
- `gh pr` mặc định trúng origin (stablyai/orca) — LUÔN `-R wakii-dev/wakii`; PR base = wakii-dev. [memory gh-pr-defaults-to-origin-not-wakii]
- Push remote là `wakii-dev` (không có origin); push SF branch tự bỏ prefix `wakii-dev/`. [memory local5-sf2-watchdog-scoping-done]
- pnpm tool cache hỏng → gọi thẳng script `pnpm.mjs` trong `.tools`; zsh không word-split biến command. [memory machine-pnpm-tool-cache-corrupt]

## Lệnh chuẩn hay dùng

- Commit wakii: KHÔNG đính `Co-Authored-By: AI` trailer (ruling 04/10, đã vào AGENTS.md + .gitmessage). [memory wakii-commit-no-ai-trailer]
- Rehash kit SAU edit cuối cùng của plugin lib/bin: bump fingerprint + kitHash trong kit.json; oxlint ignore resources/plugins/launch; suite kit exit code giả — grep PASS. [memory kit-plugin-lint-and-rehash-order]
- Đổi plugin lib bytes → rehash; file lib mới không đổi kit.json thì kit tree tự install (không cần rehash) — nhưng đổi kit/bin thì rehash. [15/11, HOI-32④]
- Gửi tin room qua MCP `chat_send` (bin team-chat là bash — `node <bin>` nổ; text đầu, flag sau). [memory team-chat-send-bin-is-bash]
- Linear free cap 250 issues — issue mới có thể bị Done cưỡng bức; skip + note "⏳ Linear chờ xử lý". [memory linear-free-limit-policy]
- Migration team-chat DB mới = bump MAX(version) trong test. [memory team-chat-send-bin-is-bash]
