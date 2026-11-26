---
name: post-task-ritual
description: Ritual tự-cải thiện SAU khi workflow hoàn tất — problems → solutions → patterns → skill nào cần update → update → index → clear log. 7 bước có chủ đích cuối task.
agents:
  - 'captain'
---

# Post-task ritual

Chạy SAU khi feature/ticket lớn đóng (P5 xong), KHÔNG phải giữa chừng.

## 7 bước

1. **Problems** — liệt kê vấn đề thật gặp trong task (spawn trượt, brief hỏng,
   worker kẹt, gate chậm, false claim bắt được...). Chỉ vấn đề có evidence trong
   room/log — không đoán hồi tưởng.
2. **Solutions** — với mỗi problem: mình xử thế nào, cái gì work.
3. **Patterns** — giải pháp nào lặp lại/l_GENERAL hóa được (problem loại này
   → luôn xử kiểu này).
4. **Skill nào cần update** — map pattern về: agent SOUL nào, skill nào, rule
   code-enforced nào (OrgChatService) nên thay. Không map được = ghi chú open.
5. **Update** — sửa đúng file đó (agent SOUL / SKILL.md / issue cho service).
   Sửa nhỏ, có diff; không viết lại lớn trong ritua.
6. **Index memory** — quyết định + pattern mới ghi vào room dạng message
   `decision` (embeds cho crew sau) hoặc MEMORY.md của bot liên quan.
7. **Clear log** — dọn file tạm/log iteration; xác nhận không để secret ở /tmp.

## Luật

- Ritual là bước CÓ CHỦ ĐÍCH cuối task — không lướt qua "để mai"
- Không bịa problem cho đủ bài — task sạch thì ghi sạch
- Kit là tài sản chung: sửa kit xong report 1 dòng vào room để captain khác biết
