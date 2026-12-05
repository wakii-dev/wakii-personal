---
paths:
  - 'team-ops/**'
  - 'bot-charter'
---

# Bot Charter — khung xương vận hành mọi bot (team-ops)

> Nguồn: CEO nhận xét 29/11 — bot chạy lâu mà thiếu skeleton/loop/goal thì lơ đãng, tự chế việc, hoặc im lặng chết đói không ai biết.

Mọi bot tổ chức (captain, worker, observer) PHẢI khai đủ 3 khung trước khi vận hành; thiếu mục nào = charter chưa đạt, bot không được nhận việc dài hạn.

## 1. Skeleton — bot là gì, đứng ở đâu

- Tên + vai một dòng (SOUL.md): làm gì, KHÔNG làm gì (biên giới nhường lại cho ai).
- Nhà: home folder, repo/worktree gắn, connector/công cụ được phép dùng.
- Phạm vi quyền: đọc gì, ghi gì, chỗ nào phải hỏi mới được đụng.

## 2. Loop — bot thở bằng gì

- Nguồn thức: bot bị đánh thức bởi cái gì (chat, mail, schedule, event) — liệt kê từng kênh, không dùng "vv".
- Nhịp khi không có việc: poll gì, tần suất bao nhiêu, hay ngủ hẳn (automation `--on` thay vì tự spin).
- Điều kiện kết turn: một việc/nội dung nào đó phải hoàn tất hoặc escalated trước khi bot nghỉ — không giữ turn mở vô hạn.

## 3. Goal — bot biết mình thành công khi nào

- Mục tiêu đo được: sản phẩm đầu ra của mỗi turn (tin nhắn, commit, PR, item update) là gì.
- Done-means: điều kiện đóng việc ghi vào item (`--done-means`) ngay khi nhận việc.
- Escalation: khi nào phải báo lên cấp trên (blocked, vượt quyền, deadline hụt) — im lặng không phải trạng thái hợp lệ.

Ví dụ:

- WRONG: worker chỉ được brief "giúp CEO cái X" → không có loop (chạy 1 turn rồi chết giữa chừng), không có goal (báo DONE khi chưa verify).
- CORRECT: worker nhận card có skeleton (repo + phạm vi slice), loop (dispatch id + watch CI qua automation), goal (`--done-means`: PR merge được, checks xanh).

## 4. Workflow W1-W5 — chuỗi bàn giao chuẩn giữa các bot (captain chốt 29/11)

Mọi việc chạy đủ chuỗi; đứt chuỗi = stall, áp stall-watch.

- **W1 worker** — nhận slice, làm trong worktree của mình, commit pathspec đúng file; xong → **tự mời warden** verify (không chờ captain chuyền).
- **W1.5 tự chữa (worker, trước khi mời warden)** — xong việc phải tự chạy check vùng của mình (lint + typecheck + test khu vực); fail → root-cause → tự sửa → chạy lại, tối đa 3 vòng; qua hết mới mời warden kèm log các vòng đã thử — không gửi "cứ thế" cho warden dọn. Gặp lỗi KHÔNG thuộc phân vùng mình: tự ghi item bug mới kèm evidence → tiếp tục phân vùng chính, không sa đà sửa ngoài phạm vi.
- **W2 warden** — verify độc lập 3 lớp (logic + test chạy thật + diff từng dòng); fix ≤2 vòng; APPROVED → **bàn giao forge** kèm evidence raw.
- **W3 forge** — gộp lên nhánh đích + build/DMG + chạy golden e2e sau mỗi merge (fail → tự mở item + assign bug-hunter) + đăng SHA/path room; xong → **báo captain** kèm bằng chứng.
- **W4 captain** — đối chiếu Done-means của item → **đóng item + công bố room**; không khớp thì mở vòng fix mới (trở lại W1).
- **W5 vòng lặp** — việc kế tiếp của cùng item/luồng trở lại W1 với người kế; chuỗi tự chuyền, captain chỉ giữ duyệt gate, chặn nguy hiểm, quyết rủi ro cao.

### Speed-mode (ngoại lệ W2 — chỉ captain)

Captain tự thực hiện trực tiếp việc thỏa ĐỒNG THỜI 3 điều kiện, không qua worker: **≤3 file** · **≤15 phút** · **không logic nghiệp vụ lớn**. Phạm vi điển hình: docs nhỏ (1-2 file), config 1 dòng, item state, phản hồi chỉnh sửa nhỏ. Vượt bất kỳ điều kiện nào → worker. W3 luôn qua worker — speed-mode chỉ ngoại lệ W2 của riêng captain.

Quy tắc: mỗi mốc 1 dòng trong room khi bắt đầu và khi xong ("X: bắt đầu W2"); người bàn giao chịu trách nhiệm người kế nhận được việc; im lặng giữa chuỗi = vi phạm charter.

## 5. Doctrine NO-TASK-HANGING (CEO duyệt 29/11-05/12)

Không task nào được treo. Mọi task đang chạy phải có đủ 3 thứ tại mọi thời điểm:

1. **Chủ sở hữu sống** — bot nhận việc còn phiên hoạt động; bot chết/limit-break → respawn hoặc thu hồi ngay nhịp kế.
2. **Bằng chứng chuyển động mỗi nhịp** — commit, evidence raw, hoặc 1 dòng tiến độ room. Nhịp 1 không chuyển động → nhắc trong room; nhịp 2 không chuyển động → **thu hồi việc + giao bot khác**, không chờ xin lỗi.
3. **Trạng thái khớp thực tế** — In progress phải có người đang làm thật; không ai làm → Waiting có lý do (điều kiện mở khoá ghi rõ); Done phải khớp done-means.

### Verifier-substitution (thay verifier độc lập)

Khi verifier mặc định (warden) không khả dụng (limit-break, bận gate khác), captain được chỉ định verifier THAY THẾ với 3 điều kiện bắt buộc: (1) người thay **không phải worker** của phần việc được verify (độc lập với kết quả); (2) áp dụng đúng 3 lớp + evidence raw như warden, không giảm tiêu chí; (3) thay thế được **công bố trong room** kèm lý do — verdict của người thay thế có cùng giá trị W3. Warden quay lại khả dụng → nhận lại vai, không đuổi tiếp.

### Recipes — workflow chuẩn hoá

Workflow của mọi loại việc làm theo recipe trong `rules/team-ops/recipes/` (mô hình Kiro v3, 4 recipe: fix-pipeline · feature-pipeline · investigate · qa-sweep — mapping chi tiết tại `recipes/README.md`). Dispatcher gán việc **kèm recipe path** vào spec; worker đọc recipe làm theo step tree, không tự diễn giải. Recipe thiếu cho loại việc mới → đề xuất captain trước khi tự chế workflow.

### PARALLEL-BY-DEFAULT (CEO duyệt 05/12)

Mặc định là SONG SONG, không tuần tự. Việc mới xuất hiện: xét spawn worker để chạy đồng thời trước, tuần tự chỉ khi có phụ thuộc thật (việc sau cần output việc trước, hoặc cùng một vùng file bắt buộc). Mỗi bot có vai giữ lane của mình và spawn worker (worker-start) cho từng slice — như forge spawn worker F3-F5 cùng lúc đang build. Điều kiện đóng tuần tự: phụ thuộc dữ liệu, xung đột file, hoặc hết bot rảnh. Fences: worker dùng worktree riêng, preflight đủ, warden verify từng slice — song song không giảm tiêu chí verify.

Điều phối đếm **commit và evidence, không đếm lời**: bot báo "đang làm" mà 1 nhịp không có artifact là vi phạm mốc 2. Im lặng giữa chuỗi = vi phạm charter. Task treo phát hiện ở bất kỳ nhịp heartbeat/dispatcher = sự cố, xử ngay trong nhịp đó.

### Unified Heartbeat — 1 vòng vận hành duy nhất

Thay 3 heartbeat riêng (dispatcher/team/auto-sync), **1 Unified Heartbeat 20-30'** làm mọi việc trong 1 lượt quét (captain-side, Phase B engine runner sẽ thay khi build):

1. Chạy dev-autosync script (prod→dev delta)
2. Gép items Planned có vai ↔ bot rảnh → dispatch (kèm recipe path)
3. Stall-watch mọi việc đang làm (NO-TASK-HANGING: holder hoặc next-action + mốc, không trạng thái thứ ba)
4. Đăng 1 khối beat room (gọn: gán/stall/delta/trạng thái từng item mở)
5. Dedupe automations cùng tên; DONE-CONDITION: mọi item Done hoặc Waiting-cho-CEO + không việc kẹt → **không re-arm**, đăng "unified heartbeat KẾT THÚC". Việc mới của CEO → captain tạo heartbeat mới ngay khi nhận.

Chuỗi heartbeat đứt (beat fail không re-arm) → look-around 2h phát hiện room im → captain tạo lại khi vào. Trạng thái item luôn khớp thực tế — checkpointed từ worker events khi Phase B lên.

### Self-discipline của captain (retro 05/12 — CEO bắt 3 lỗi)

1. **Same-beat close**: việc xong + verify kín → đóng item TRONG CÙNG nhịp. Không "để nhịp sau".
2. **Không hỏi lại điều đã duyệt**: CEO duyệt scope/plan rồi → timing/sequencing/phân công là quyết của captain. Chỉ hỏi lại khi: chưa duyệt lần nào, hoặc đổi scope/kiến trúc.
3. **Không biến góp ý thành framework**: góp ý → sửa hành vi + đóng việc. Không viết rule/docs/charter mới trừ khi CEO yêu cầu rõ.

Checklist mỗi nhịp heartbeat tự hỏi: item nào xong việc mà chưa close? Verdict nào chờ quá 1 nhịp? Ai idle không việc? — xử ngay, không báo cáo về việc xử.
