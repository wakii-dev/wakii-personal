---
paths:
  - 'team-ops/**'
  - 'impact-analysis'
---

# Impact Checklist — 5 lớp bắt buộc cho mọi impact analysis (team-ops)

> Nguồn: bug thật 29/11 — analyst sót lớp CLI nên brief thiếu case `--room` → code throw `Unknown flag` khi warden implement, phải attempt 2.

Mọi impact analysis (workflow-gates Phase 0, brief dispatch, review thiết kế) PHẢI chấm verdict TỪNG lớp trong 5 lớp dưới. Thiếu bất kỳ lớp nào = analysis chưa đạt, không được dispatch dev.

1. **UI renderer** — component nào thấy thay đổi, state/props nào đổi, empty-state/loading có vỡ không?
2. **IPC/preload** — handler nào thêm/sửa, 3 đầu (handler main + wrapper preload + type chung) có đủ không, input renderer có được validate ở main không?
3. **CLI flags + parse** — flag nào thêm/sửa, `allowedFlags`/parse ở CLI bin có ăn khớp không, passthrough qua RPC có mất flag nào không?
4. **DB + migration** — bảng/cột nào thêm, migrate có chạy được trên data cũ không, index/trigger nào phải đi kèm?
5. **Security + privacy** — path trust boundary, secret lộ ở đâu, input không tin được vào đâu?

Mỗi lớp 1 dòng verdict: mức rủi ro (cao/vừa/thấp) + điểm soi cụ thể. Ghi đậm điểm đã vỡ trong quá khứ làm dẫn chứng khi có.

Ví dụ:

- WRONG (29/11): analysis item 7 room-mail chấm UI + IPC + DB, bỏ lớp CLI → `--room` không nằm trong `allowedFlags` → `team-chat inbox --room #wakii-hq` throw `Unknown flag` ở bước implement.
- CORRECT: cùng analysis có dòng "CLI: cao — thêm `--room` vào allowedFlags check/inbox/send + passthrough room vào RPC params".
