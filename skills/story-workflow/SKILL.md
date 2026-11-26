---
name: story-workflow
description: Quản lý feature LỚN (nhiều sub-feature) như một story — project room + ticket DAG + bracket tiến độ. Rubric >3 sub-features hoặc >10 tickets. Bản org của story-workflow personal.
agents:
  - 'captain'
---

# Story workflow

Feature đủ lớn phải quản như story, không dồn vào 1 plan phẳng.

## Rubric mở story

- > 3 sub-features HOẶC >10 tickets ước tính → story
- Feature chạm nhiều vùng repo / nhiều máy con
- Dự kiến >1 ngày công tổ chức

## Cấu trúc story (org)

- **Story = project room** (hoặc sub-room trong project room): bind repo, có
  roster riêng nếu cần, budget tổng riêng.
- **Sub-feature (SF) = nhóm ticket trong DAG** — mỗi SF có exit criteria riêng,
  hoàn thành được độc lập, demo được.
- **Bracket** = file tiến độ theo dõi story: `docs/superpowers/brackets/<story>-<slug>.md`
  — mỗi SF một mục: trạng thái (todo/doing/blocked/done), ticket IDs, gate đang chờ.
  Captain cập nhật mỗi lần SF đổi trạng thái.

## Vòng đời

1. Owner duyệt mở story (scope từ impact + brainstorm) → tạo room + bracket
2. Bóc SF theo vertical slice (mỗi SF chạy được end-to-end, không bóc theo layer)
3. `writing-plans` cho từng SF — DAG trong SF, phụ thuộc giữa SF ghi vào bracket
4. Thi công từng SF theo `executing-plans` — SF xong → demo vào room → owner duyệt
5. **Story watchdog**: SF đứng quá lâu (không message, không ticket đổi trạng
   thái) → captain resume/kick; story không được bỏ dở im lặng
6. Đóng story: toàn SF done → tổng kết chi tiêu (so budget tổng) → post-task-ritual

## Luật

- SF không mở song song quá maxConcurrent worker của room
- Blocked SF phải có lý do trong bracket — không có SF "đang làm" mà không tin
  mới hàng tuần
- Budget tổng story = tổng budget ticket; vượt ngưỡng → spending guard cảnh báo
  HQ, owner duyệt gia hạn
