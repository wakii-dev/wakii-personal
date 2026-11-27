---
paths:
  - 'team-ops/**'
  - 'gitflow'
---

# Gitflow 2 kiểu — direct-to-wakii-dev vs qua integration (team-ops)

> Nguồn: HOI-47 (3 vấn đề chạy thật 14/11). Chọn kiểu theo KÍCH THƯỚC thay đổi, không theo sở thích.

## Kiểu A — slice nhỏ: PR thẳng wakii-dev

- Branch từ tip `wakii-dev` → làm → PR base `wakii-dev` → CI xanh + reviewer duyệt → merge.
- Dùng khi: ≤ ~5 file, 1 slice logic, ít khả năng đụng kit.json/bundled, không cần hợp tác nhiều worker.
- Ưu điểm: vòng ngắn, conflict surface nhỏ. PR base LUÔN `wakii-dev` (không `main`).

## Kiểu B — batch: qua branch tích hợp

- Nhiều slice/worker làm trên branch riêng → merge dồn vào 1 branch tích hợp (VD `autonomy/hoi-46-group-b`) → 1 PR duy nhất từ branch tích hợp → wakii-dev.
- Dùng khi: > 1 slice hoặc > 1 worker song song, slice đụng chung vùng file (kit, plugin lib), cần captain verify từng slice trước khi lộ ra integration.
- Captain verify + commit từng slice trên branch tích hợp; KHÔNG tự merge PR integration (ruling: PR do CEO/reviewer merge).

## Resolve conflict kit.json / bundled

- Conflict chuẩn khi 2 nhánh cùng đụng kit: trong file merge (kit.json, bundled manifest) chọn **`--theirs`** (lấy tip phía wakii-dev) rồi **rehash-on-merged-tree** — chạy rehash fingerprint/kitHash trên tree đã merge, không dùng hash của một bên nào.
- Đã xảy ra lặp: merge-kit-conflict = rehash-on-merged-tree; conflict markers sót trong kit.json/bundled chặn rehash → grep `<<<<<<<` trước khi rehash (bài HOI-40).
- Sau resolve: chạy suite kit liên quan trước khi commit merge.

## Chọn kiểu — quyết trong 10 giây

1. Một slice, một worker → **A**.
2. Nhiều slice hoặc captain cần verify giữa chừng → **B**.
3. Phân vân → **B** (chi phí branch tích hợp thấp hơn chi phí vỡ wakii-dev).
