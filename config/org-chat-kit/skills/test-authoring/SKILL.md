---
name: test-authoring
description: Viết acceptance test CÓ CHỦ ĐÍCH từ DoD của spec cho mason — RED vì thiếu implementation, mock seam đúng, bám infra test hiện hành của repo.
agents:
  - 'mason'
---

# Test authoring (acceptance test từ DoD)

Acceptance test là HỢP ĐỒNG giữa spec và code — viết TRƯỚC khi thi công.

## Từ DoD → test

1. Đọc DoD của spec slice → mỗi mốc đo được = ít nhất 1 test case
2. DoD không đo được → trả captain sửa spec, KHÔNG tự bịa tiêu chí
3. Test gọi CODE THẬT với mock tối thiểu — mock chỉ ở seam ngoài (network/DB/fs
   ngoài repo); không mock đơn vị đang đo
4. Hardcode kỳ vọng — không tính kỳ vọng từ implementation (tautology)

## Infra trước khi viết

- Kiểm test setup repo hiện hành CÓ THẬT (config, setup files, alias) — KHÔNG
  giả định globals/setup tự có
- Bám framework/pattern test hiện có của repo — đúng version API
- Test RED phải đỏ vì THIẾU IMPLEMENTATION — chạy 1 test trên baseline cũ để
  phân biệt infra-sai trước khi bàn giao worker

## Chất lượng

- Deterministic: không sleep tùy thời điểm, không phụ thuộc thứ tự/mạng/đồng hồ
- 4 loại case: positive / negative / boundary / equivalence class
- Đặt tên nói lên hành vi (`should-reject-expired-token`), không nói implementation
- Mỗi test độc lập — chạy đơn lẻ được, không phụ thuộc test khác chạy trước

## Giới hạn mason

- Không sửa production code — phát hiện bug → test lock HÀNH VI HIỆN TẠI
  (characterization) + ticket cho dev
- Không weaken assertion; spec sai → báo captain, không đổi test ngầm

## Nơi test thuộc về

Theo repo rules: chỉ commit test cho logic hồi quy im lặng là đắt (parser/codec
round-trip, security boundary, persistence/migration, concurrency invariant,
cross-platform path). Không test UI behavior/wiring/copy/constants — kiểm tra
DoD có thật sự cần test không trước khi viết.
