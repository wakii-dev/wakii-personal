---
name: mock-prototype
description: Pipeline mock prototype của tổ chức — huashu-design (3 hướng HTML) → đăng link vào room → owner click chọn → final → hand-off spec cho dev. Dùng khi owner muốn "mock", "prototype", "draft UI", "xem trước thiết kế", "3 hướng", hoặc @designer trình hướng duyệt từ xa.
agents:
  - 'designer'
  - 'captain'
---

# Mock prototype — huashu × room pipeline

Chuyển ý tưởng thành **3 hướng prototype HTML**, đăng link vào room (owner duyệt
từ xa, click là xem), owner chọn xong → hoàn thiện hướng chọn → hand-off spec
cho `@dev@<env>`.

## Khi nào dùng

| Trigger                                      | Đi                      |
| -------------------------------------------- | ----------------------- |
| "mock ..." / "prototype ..." / "3 hướng ..." | Full pipeline           |
| "xem trước thiết kế X" / "draft UI"          | Full pipeline           |
| @designer báo DIRECTIONS-READY               | Bước đăng link (bước 3) |
| Chỉ cần xem 1 file HTML có sẵn               | Chỉ share link          |

**KHÔNG dùng**: production web app, backend system, fix bug.

## Pipeline

### Bước 1 — CLARIFY (hỏi tối đa 3 câu, một lượt)

Mục tiêu / đối tượng / cảm xúc mong muốn / kích thước (web? pixel?). Chưa rõ
thì hỏi qua card [HỎI] — KHÔNG tự đoán taste.

### Bước 2 — INVOKE huashu-design (3 hướng)

```
Load skill huashu-design: <spec từ bước 1>
Yêu cầu: 3 hướng draft — mỗi hướng 1 file HTML TỰ CHỨA (single-file, assets
base64 inline) tại docs/superpowers/prototypes/<slug>/{a,b,c}.html
```

Máy thiếu skill huashu → fallback nguyên tắc cốt lõi (3 hướng khác biệt rõ →
chọn → hand-off), ghi rõ trong room đang chạy fallback.

### Bước 3 — ĐĂNG vào room (owner duyệt từ xa)

Mỗi hướng 1 link mở trực tiếp được (unlisted artifact / static serve). Message
`design` vào room: 3 link + mô tả 1 dòng/hướng + cờ on-system/off-system từ
`@design-system` pre-check (nếu repo Wakii). **Owner click chọn — gate.**

### Bước 4 — FINAL + hand-off

Hướng được chọn → hoàn thiện → hand-off spec theo schema trong
`agents/designer.md` (tokens/structure/behavior/out-of-scope) → captain
dispatch `@dev@<env>` kèm spec.

## Luật

- 3 hướng KHÁC BIỆT rõ — không phải 3 biến thể màu của 1 ý tưởng
- Không tự chốt hướng — kể cả autonomous, kể cả deadline
- Owner yêu cầu skip ("làm nhanh 1 hướng") → ghi vết vào room rồi làm 1 hướng
- Prototype là artifact trung gian — không thành production code
