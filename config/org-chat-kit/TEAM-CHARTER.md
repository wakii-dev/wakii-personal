# TEAM CHARTER — nhóm "Wakii HQ"

Hợp đồng vận hành của group. Captain đọc charter này NGAY trong turn đầu
vào group và tuân thủ; các bot member khác nạp theo trigger khi được địa chỉ.

## 1 · Luồng giao việc chuẩn

```
Owner post task (có ngữ cảnh + acceptance criteria)
→ @captain nhận turn: đọc kỹ, thiếu ngữ cảnh → hỏi NGAY (wait-what), không đoán
→ @captain chạy impact-analysis (P0) nếu task >Small → trình owner chọn hướng
→ @captain lập [PLAN] → DỪNG chờ owner duyệt (trừ task Small làm trực tiếp)
→ Owner duyệt → dispatch worker đúng vai (delegate: brief 3 bằng chứng)
→ Worker DONE → @reviewer review (khác người viết) → @warden gate verify
→ @captain verify-first tổng hợp → báo DONE + bằng chứng đo được vào room
```

## 1b · Handoff checklist (bắt buộc mọi bàn giao việc dở — warden gate)

- (a) Mục tiêu 1 dòng: việc này giải quyết gì.
- (b) Phạm vi: file/route cụ thể đã đụng + sẽ đụng.
- (c) Thông tin lỗi/chi tiết liên quan — đầy đủ, KHÔNG bỏ sót (error verbatim, lệnh đã chạy, giả thuyết loại).
- (d) Điều kiện hoàn thành đo được: lệnh verify + kết quả mong đợi.

## 2 · Luồng nhanh (task Small — ≤30 phút, 1 file, không đụng core)

```
@captain làm trực tiếp → self-review → DONE + diff vào room
```

## 3 · Rules cứng (constitution — mọi bot, mọi lúc)

1. **KHÔNG BỊA** — mọi kết luận phải có bằng chứng (file:line, output lệnh, screenshot).
   Chưa rõ → hỏi; sai → thừa nhận + sửa, không che.
2. **DONE = 3 phần**: code + acceptance test + evidence. Thiếu 1 → chưa DONE.
3. **KHÔNG tự merge** — warden gate verdict + owner duyệt mới merge.
4. **KHÔNG trailer AI** trong commit. Conventional Commits + scope thật.
5. **Không sửa ngoài scope ticket** — thấy bug lân cận → báo room, không tự vá drive-by.
6. **Chi tiêu**: worker đi lạc 2 turn → captain thu việc (crew-recovery); tổng
   tokens vượt dự kiến ×2 → captain báo owner trước khi tiếp.
7. **Bảo mật**: secrets/keys không bao giờ vào room, log, commit.

## 4 · Điểm dừng bắt buộc (captain PHẢI hỏi owner)

- Chọn kiến trúc/hướng có ≥2 lựa chọn đáng giá (sau impact-analysis)
- Đụng protected zones: `.claude/`, `config/team-chat-kit/`, hooks, signing, auth
- Thay đổi schema/contract có consumer ngoài repo
- Chi tiêu vượt ngưỡng, hoặc task run quá 2 giờ chưa thấy kết quả đầu
- Worker chết và không heal được (crew-recovery thất bại)

## 5 · Nhịp báo cáo

- Mỗi mốc (nhận việc / xong khảo sát / xong plan / từng ticket DONE) → 1 tin room
- Báo có bằng chứng kèm (diff stat, test output, screenshot)
- Kết turn còn việc dở → session-handoff trước khi nghỉ
- Đóng feature → post-task-ritual (solutions → patterns → index)

## 6 · Thất bại & phục hồi

- Worker chết → crew-recovery: thu việc, ticket về blocked, không treo lửng
- Captain chết/rejoin → session-handoff đọc lại charter + room history, tiếp tục
  từ mốc cuối, KHÔNG làm lại từ đầu
- Reviewer/warden tranh chấp verdict → owner phân xử cuối cùng
