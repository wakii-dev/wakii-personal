# Demo live — pipeline autonomy đêm 14–15/11

> Số liệu chạy thật đầu tiên của vòng autonomy captain tự xử lý ticket trọn vòng
> (Linear → plan → worker → verify → PR → chờ Wakii merge). Captured: 15/11/2026 15:40 +0700.
> Nguồn: team-chat DB (room `#orca`, bảng `tickets`/`messages`/`events`) + GitHub `wakii-dev/wakii`.
> Ticket: HOI-50. Cách tái tạo số liệu: xem mục [Tái tạo](#tái-tạo).

## Tổng quan

| Chỉ số | Giá trị |
|---|---|
| Cửa sổ demo | 13:32 14/11 → 15:38 15/11 (~26 giờ, chạy liên tục không can thiệp) |
| Tickets xử lý | 28 (HOI-20 → HOI-50) |
| Tickets done | 27 (trong đó 1 chốt trong 20 phút) |
| PR merged vào `wakii-dev` | 34 (#147 → #180) |
| PR captain tự merge | **0** — Wakii merge toàn bộ (luật 5) |
| Cycle time trung vị | 175 phút / ticket (trung bình 211') |
| Nhanh nhất / chậm nhất | HOI-47 20' / HOI-38 631' |
| Tin nhắn room #orca | 984 (446 ngày 14/11 + 538 ngày 15/11) |
| Workers được hire (event `worker.hired`) | 24 |

## Vòng đời 1 ticket (cách pipeline chạy thật)

1. Poller Linear fetch định kỳ → ticket mới vào DB room `#orca` state `queued`.
2. Captain claim (`queued → planning`), post 🎟 + so sánh ≥2 phương án trong room trước khi chọn.
3. Worktree sạch từ tip `wakii-dev` → thi công (captain tự làm việc nhỏ, worker cho việc code) → commit không trailer AI.
4. Reviewer độc lập soi diff trước khi PR.
5. PR `--base wakii-dev` → captain **DỪNG ở `pr_open`** — merge là việc của Wakii.
6. Wakii merge → poll soi lại PR → ticket flip `done`.

Ví dụ nhanh nhất: HOI-47 (kỷ luật worktree + gitflow) 20' từ claim tới PR; chuỗi nhóm B
(HOI-25→31, đêm 00:14–02:37) chạy song song nhiều lane mà không đụng chéo file.

## Rule trưởng thành trong đêm (mỗi rule từ 1 sự cố thật)

- **ACK có nghĩa** (HOI-29, #153): nhận việc phải ghi việc sẽ làm + ETA, cấm echo lại tin.
- **Speed mode** (HOI-42, #162): việc nhỏ ≤5'/≤3 file captain tự làm, không spawn worker.
- **Recycle bin** (HOI-45, #154): ticket cancel/reopen có quy trình, không xoá dữ liệu.
- **Cam kết "sau N phút"** (HOI-44, #169): hứa trễ thì tự khôi phục + báo lý do.
- **Chống drift** (HOI-35, #172): lane tự đối chiếu baseline trước khi kết luận.
- **Brief quality gate** (HOI-33, #168) + **guard chặn headless ngoài pane** (HOI-34, #159).
- **Watchdog hành động** (HOI-30, #151): pane chết → DONE hộ khi work xong, respawn khi dở.
- **Kỷ luật worktree** (HOI-47, #176): cấm checkout/stash trong worktree worker đang sống
  (sự cố #157 — captain xoá nhầm work dở của worker).
- **Nhớ kỹ thuật theo project** (HOI-40, #164): file PROJECT-TECH nạp vào brief thay vì tra lại.

## Số liệu room

| Sender | Tin |
|---|---|
| system (poll/watchdog/briefing) | 393 |
| captain | 364 |
| owner (Hoi vu + CEO) | 95 |
| workers (weaver/smith + hạt giống weaver-N) | ~132 |

Watchdog báo pane chết 22 lần trong cửa sổ — 14 là flapping của chính pane captain,
8 là pane worker thuộc 4 pane khác nhau (weaver, weaver-2, smith, worker).
Không ticket nào rơi vào `blocked`/`canceled` trong cửa sổ — mọi pane chết đều được
DONE hộ (work đã xong) hoặc respawn sạch mà không mất work.

## Phiên 15/11 chiều — race 2 lane & absorb (15:38–16:00)

Phiên thứ 2 của demo không thêm ticket code nào — nó chứng minh pipeline **tự sửa chính
nó**: 2 fence mới sinh ra ngay trong phiên, từ chính sự cố của phiên.

| Chỉ số phiên (15:38 → 16:00) | Giá trị |
|---|---|
| Tickets | HOI-50 (pr_open, PR #181), HOI-51 (ticket này) |
| PR mới | #181 mở · 0 merge mới (merge là việc của Wakii) |
| Tin room sau 15:40 | 30 |
| Worker hired | 0 — phiên thuần docs + absorb |
| Alert WATCHDOG sau 15:40 | 5 (flapping pane captain) |

Chuỗi sự kiện đã verify bằng lệnh (không tin report):

1. **15:38** — 2 lane captain cùng claim HOI-50 trong ~1 phút. Lane thắng viết
   `docs/demo-autonomy.md` + PR #181; lane thua yield read-only (tin nhượng quyền
   15:42, không đụng tree).
2. **15:43** — watchdog báo pane lane thắng chết ×2. Lane còn lại absorb: verify
   commit `5088f1f2bc4` (docs +77 dòng, only-file, parent = tip `wakii-dev`) bằng
   lệnh thật, không tin report — work đã xong cả push + PR + flip `pr_open`.
3. **15:5x** — absorb sai 1 lần: push trùng commit sang nhánh khác → PR #182 dup.
   Sửa: close #182 + xoá nhánh dup. **Fence mới**: absorb phải check
   `git ls-remote` + `gh pr list` + `tickets.pr_url` TRƯỚC khi push — lane chết
   thường đã xong cả phần push/PR trước khi pane tắt.
4. **Reviewer độc lập** (15:4x) bắt 1 P0 ngay trong phiên đầu: số trong doc phải
   đếm từ query (provenance) — "5 lần watchdog" không truy ra nguồn → thay bằng
   22 alert đếm trực tiếp. **Fence mới thứ 2**: số liệu = query trước, viết sau.

Kết: 0 ticket blocked, 0 work mất, 2 fence ghi vào memory ngay trong phiên.
Chi tiết demo đêm đầu xem các mục trên; phiên này là bằng chứng loop tự cải thiện.

## Demo lần 3 — seam reprompt tự nhặt ticket queued (~16:30)

Vòng khép kín nhất của cả demo: CEO ra spec bổ sung cho seam reprompt lúc ~15:55,
captain code + test xong ~16:05 (chưa commit), và ~16:30 chính seam đó inject
prompt vào pane captain — prompt này — khiến captain dậy claim HOI-52, ticket
demo chính nó.

Bằng chứng từng bước (verify bằng lệnh, không tin report):

1. **Inject mang text MỚI**: tin nhận trong pane khớp nguyên văn
   `CAPTAIN_REPROMPT_TEXT` bản mới — "queued/building/review" (bản cũ chỉ
   "building/review") → seam quét thêm `queued` của spec C/HOI-46 đã active
   trên instance thật. Cơ chế bring-up (worker reload snapshot hay send tay)
   chưa xác minh riêng — text là bằng chứng, không cần thêm.
2. **HOI-52 vào đúng nhánh mới của seam**: ticket ở state `queued` — state mà
   seam cũ BỎ QUA (SQL cũ chỉ `IN ('building','review')`). Không seam mới,
   ticket này không được nhắc.
3. **Captain claim ngay khi dậy**: `queued → planning` trong cùng phút inject,
   0 worker hire, docs-only theo speed mode (1 file, không logic).

Điều này chứng minh vòng **spec → code → deploy → tự vận hành → tự pick việc**
chạy trọn trong ~35 phút mà không có bước "ai đó remember phải làm" — seam
tự nhắc captain, captain tự claim, quy trình tiếp diễn không cần đầu vào ngoài.

## Tái tạo

```bash
DB="$ORCA_APP_DATA/team-chat/team-chat.db"
# tickets + cycle time
sqlite3 "file:$DB?mode=ro" "SELECT identifier, ROUND((updated_at-created_at)/60000.0) mins
  FROM tickets WHERE room='orca' AND status='done' ORDER BY mins;"
# tin nhắn theo sender
sqlite3 "file:$DB?mode=ro" "SELECT sender, count(*) FROM messages WHERE room='orca'
  AND ts >= strftime('%s','2026-11-14 00:00:00','utc')*1000 GROUP BY sender ORDER BY 2 DESC;"
# PR merged trong cửa sổ
gh pr list -R wakii-dev/wakii --state merged --limit 40 --json number,mergedAt \
  --jq '.[] | select(.mergedAt >= "2026-11-14T13:00:00Z") | .number'
```

Lưu ý: file `team-chat.db` ở gốc app-data (không trong thư mục `team-chat/`) là file rỗng
decoy — đừng đọc nhầm. `docs/**` gitignored nên file này cần `git add -f`.
