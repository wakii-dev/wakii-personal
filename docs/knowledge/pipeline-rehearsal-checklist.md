# Checklist rehearsal pipeline autonomy (HOI-39)

> Artifact tái sử dụng cho captain chạy pipeline thật lần đầu — soát từng mục trước khi thoát.
> Nguồn: POLICY autonomy room #orca + các sự cố đêm 14–15/11 (HOI-26..45). Ngày chốt: 15/11/2026.

## 0. Chuẩn bị (trước khi đụng anything)

- [ ] Derive DB + settings từ env **instance hiện tại**: `ORCA_USER_DATA_PATH` / `ORCA_APP_DATA` — KHÔNG đụng instance khác. DB thật: `$ORCA_USER_DATA_PATH/team-chat/team-chat.db` (file rỗng cùng tên ở root là decoy — bảng sống trong thư mục `team-chat/`).
- [ ] Đọc ticket + POLICY room qua `team-chat read` (read-only) — tự động ĐÃ DUYỆT, không hỏi lại.
- [ ] Đọc ticket từ DB: `sqlite3 -readonly` — tab `tickets` (id, identifier, status, attempts, last_error). attempts > 0 = lần chạy trước chết giữa chừng → resume từ bước đã đạt, đừng làm lại từ đầu.
- [ ] Phân loại gate: NHỎ (plan kỹ thuật, code, test strategy, refactor trong scope) tự chốt kèm lý do. LỚN (đổi scope, kiến trúc lớn, tốn tiền, migration phá dữ liệu/secret/release workflow/permission) → DỪNG + hỏi CEO qua room.

## 1. Nhận việc 🎟

- [ ] Claim atomic: status `queued/planning` → `building` (idempotent — UPDATE có WHERE status guard).
- [ ] Post 🎟 + [PLAN] vào room #orca — plan ngắn (5 dòng với ticket nhỏ), ghi rõ lane + sẽ không đụng file nào.
- [ ] Hứa "sẽ báo sau N phút" thì viết ĐÚNG mẫu đó trong tin (router tự ghi cam kết, tick 5' soi — trễ thì tự khôi phục + báo "trễ X phút, lý do").

## 2. Thi công

- [ ] Worktree RIÊNG từ tip wakii-dev (`git fetch wakii-dev wakii-dev` trước) — không giành file M của lane khác.
- [ ] KHÔNG đụng git (checkout/stash/reset) trong worktree worker đang sống — sự cố #157: xoá nhầm work dở, commit mất integration.
- [ ] Kết thúc lệnh qua pipe phải giữ exit code thật: `cmd > log; echo $?` (pipe = exit của tail).
- [ ] Job nền dài bọc `caffeinate -is`.
- [ ] Test: so baseline bằng **BỘ tên FAIL**, không so số (suite đỏ nền env/fixture là chuyện thường). File mới trong kit/ đổi bytes → rehash SAU edit cuối (`config/scripts/rehash-kit.mjs` phải exit 0 trước khi push — tip từng vỡ vì rehash crash bị bỏ qua).
- [ ] `docs/**` gitignored → `git add -f` khi artifact sống ở đó.

## 3. Commit + PR

- [ ] Commit **KHÔNG đính Co-Authored-By AI** (luật AGENTS.md + .gitmessage).
- [ ] Message conventional (`feat(autonomy): HOI-XX — <việc>`), chỉ add đúng bộ file của lane.
- [ ] PR: `gh pr create -R wakii-dev/wakii --base wakii-dev` — **KHÔNG BAO GIỜ tự merge**, kể cả khi mergeable xanh. PR body chốt bằng chứng test + dòng 🤖 Generated với Claude Code.
- [ ] File mode lộn xộn bất thường → kiểm mode-only trước (`core.fileMode=false`).

## 4. Chốt state

- [ ] Tickets DB: status → `pr_open` + `pr_url` (+ pr_state khi biết). Mutation qua team-chat CLI khi có fence; sqlite trực tiếp chỉ khi là captain của instance này.
- [ ] Comment issue nguồn Linear: `orca linear comment add <id> "<DONE + bằng chứng>"`.
- [ ] Post tin mốc DONE vào room #orca: ① đã làm ② cách test ③ bằng chứng ④ deviation ⑤ still open — kèm link PR.

## 5. Giám sát + dừng

- [ ] Watchdog: worker im >15' → verify worktree ngay (việc có thể xong chưa kịp báo; dở → respawn --background). Heartbeat ≤30'.
- [ ] FENCE: verify-fail 2 LẦN cùng nguyên nhân → dừng, ticket `blocked` + hỏi CEO — không thử cách thứ 3.
- [ ] KILL SWITCH: CEO nhắn đúng "dừng" trong room → autonomy room tắt ngay.
- [ ] Xong thì thoát — headless không rời thường trực.

## Bẫy đã cắn đêm 14–15/11 (đừng lặp)

1. Merge #157 thiếu integration — so baseline bằng số thay vì bộ tên FAIL, và captain checkout đè worktree worker.
2. Poller spawn headless trùng khi captain sống — guard HOI-34 (dispatch_id + captain-live) là vé chặn; nhớ đếm cả self.
3. kit.json/bundled dính conflict markers push lên tip → chặn rehash + consumer manifest — đối chiếu markers sau MỖI merge.
4. Stash + pop mất staged index file M — baseline so bằng `git show HEAD:file`.
5. 2 session cùng làm 1 ticket — thấy tree mid-merge lạ → STOP + absorb provenance, không chen ngang.
