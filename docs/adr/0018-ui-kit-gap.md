# ADR-0018 — ui-kit gap analysis (Slice 0 Task 8) — bằng số thật

**Status: ACCEPTED (evidence-based; script tái chạy được: `node scripts/analysis/ui-kit-gap.mjs ../doltech`)**

## Số liệu (2026-10-30, quét toàn bộ apps/ + libs/ của doltech)

| Chỉ số | Giá trị |
|---|---|
| Component antd được dùng | 69 |
| Tổng import-site | **1.423** (khớp ước lượng spec ~1.422) |
| ui-kit exports (npm 2.0.2) | 139 names |
| **Phủ được** | 41 comps / 876 sites = **62%** |
| **Gap** | 28 names / 547 sites |

## Phân tích gap — con số quan trọng hơn tổng

**80% gap nằm ở 2 component**: `Spin` (265 sites — loading spinner, đóng góp upstream ~1 ngày)
và `Form` (172 sites — form system, quyết định kiến trúc). 20名字 còn lại: 15 là
`*Props` types (RadioProps, FormProps, FormInstance…) — **không port theo định nghĩa**
(viết lại dùng types của ui-kit); 8 component thật với ≤14 sites mỗi cái
(Image, ConfigProvider, Carousel, Empty, Rate, App…).

## Quyết định

1. **Spin → PR upstream ngay ở S0** (trivial, lợi 265 sites).
2. **Form = quyết định S3 thật sự**: kiểm tra pattern form của remote demo trong stack;
   nếu ui-kit chưa có form system → hai lựa chọn (a) đóng góp Form wrapper dựa rc-field-form
   upstream, (b) từng form dùng uncontrolled + zod (đã là chuẩn stack). Default: **(b) cho
   forms mới, wrapper (a) chỉ khi đồng thời ≥5 form phức tạp cần nó** — tránh mang cả
   hệ form cũ sang bên mới.
3. `*Props` imports: không tính vào gap nữa — script ghi nhận nhưng ADR này vô hiệu
   chúng khỏi backlog.
4. Kết luận cho spec §3.3: con số "1.422 antd imports" giờ có phân rã — rào cản ui-kit
   **thấp hơn hẳn** dự kiến: 62% có sẵn, +Spin ≈ 81%, còn lại là quyết định Form.

## tái chạy
`node scripts/analysis/ui-kit-gap.mjs <legacy-path>` — số liệu trong ADR này sinh bởi
commit hiện tại; đổi số = cập nhật ADR cùng PR.
