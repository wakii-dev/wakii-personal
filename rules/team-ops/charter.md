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
