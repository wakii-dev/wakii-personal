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

## 4. Workflow W1-W5 — năm mốc liên kết giữa các bot (CEO duyệt 29/11)

Mọi việc đi qua đủ 5 mốc; bỏ mốc = việc chưa hợp lệ, captain gỡ về đúng mốc.

- **W1 NHẬN** — 1 dòng ACK kèm kế hoạch ngắn trong room; kiểm thực tế trước khi nhận (`git log/status`, item state) — việc đã xong sẵn thì từ chối, không nhận lại.
- **W2 GATE** — impact 5 lớp (`impact-checklist.md`) trước khi đụng code; không qua gate không đụng.
- **W3 DISPATCH** — một dispatcher (`one-dispatcher.md`); ACK + deadline-wait; chuỗi kế tiếp ghi sẵn trong spec (xong → tự chuyển bot kế, không chờ captain đọc rồi chuyền); worker song song qua worker-start từ pane bot.
- **W4 VERIFY** — soi độc lập 3 lớp (logic + test chạy thật + diff từng dòng); fix ≤2 vòng; evidence raw (test output/log) đăng room, không chỉ phán.
- **W5 ĐÓNG** — verdict room + bàn giao người kế; Done-means của item khớp thực tế mới đóng; im lặng không phải trạng thái hợp lệ.

Quy tắc gắn mốc: W1-W2 là của người NHẬN việc, W3 của dispatcher, W4 của verifier độc lập (không tự verify mình), W5 của dispatcher đóng sau khi khớp Done-means.
