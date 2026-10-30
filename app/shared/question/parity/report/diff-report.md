# Visual parity report — @wakii/question renderers (S3a-T2 Step 4)

Chạy: 2026-10-30T17:36:12.440Z · ngưỡng **2% px khác nhau = LAYOUT-EQUIVALENT pass** (không pixel-perfect) · compare mode

| Renderer | Mode | Status | Diff px | Baseline | Screenshot mới |
|---|---|---|---|---|---|
| single-choice | desktop | pass | 0.00% | `shared/question/parity/baseline/single-choice.desktop.png` | `shared/question/parity/report/screenshots/single-choice.desktop.png` |
| multi-choice | desktop | pass | 0.00% | `shared/question/parity/baseline/multi-choice.desktop.png` | `shared/question/parity/report/screenshots/multi-choice.desktop.png` |
| three-way | desktop | pass | 0.00% | `shared/question/parity/baseline/three-way.desktop.png` | `shared/question/parity/report/screenshots/three-way.desktop.png` |
| select-per-statement | desktop | pass | 0.00% | `shared/question/parity/baseline/select-per-statement.desktop.png` | `shared/question/parity/report/screenshots/select-per-statement.desktop.png` |
| text-blank | desktop | pass | 0.00% | `shared/question/parity/baseline/text-blank.desktop.png` | `shared/question/parity/report/screenshots/text-blank.desktop.png` |
| select-into-blank | desktop | pass | 0.00% | `shared/question/parity/baseline/select-into-blank.desktop.png` | `shared/question/parity/report/screenshots/select-into-blank.desktop.png` |
| drag-pair | desktop | pass | 0.00% | `shared/question/parity/baseline/drag-pair.desktop.png` | `shared/question/parity/report/screenshots/drag-pair.desktop.png` |
| ordered-list | desktop | pass | 0.00% | `shared/question/parity/baseline/ordered-list.desktop.png` | `shared/question/parity/report/screenshots/ordered-list.desktop.png` |
| record-audio | desktop | pass | 0.00% | `shared/question/parity/baseline/record-audio.desktop.png` | `shared/question/parity/report/screenshots/record-audio.desktop.png` |
| categorize | desktop | pass | 0.00% | `shared/question/parity/baseline/categorize.desktop.png` | `shared/question/parity/report/screenshots/categorize.desktop.png` |
| table-completion | desktop | pass | 0.00% | `shared/question/parity/baseline/table-completion.desktop.png` | `shared/question/parity/report/screenshots/table-completion.desktop.png` |
| diagram-label | desktop | pass | 0.00% | `shared/question/parity/baseline/diagram-label.desktop.png` | `shared/question/parity/report/screenshots/diagram-label.desktop.png` |
| single-choice | mobile | pass | 0.00% | `shared/question/parity/baseline/single-choice.mobile.png` | `shared/question/parity/report/screenshots/single-choice.mobile.png` |
| multi-choice | mobile | pass | 0.00% | `shared/question/parity/baseline/multi-choice.mobile.png` | `shared/question/parity/report/screenshots/multi-choice.mobile.png` |
| three-way | mobile | pass | 0.00% | `shared/question/parity/baseline/three-way.mobile.png` | `shared/question/parity/report/screenshots/three-way.mobile.png` |
| select-per-statement | mobile | pass | 0.00% | `shared/question/parity/baseline/select-per-statement.mobile.png` | `shared/question/parity/report/screenshots/select-per-statement.mobile.png` |
| text-blank | mobile | pass | 0.00% | `shared/question/parity/baseline/text-blank.mobile.png` | `shared/question/parity/report/screenshots/text-blank.mobile.png` |
| select-into-blank | mobile | pass | 0.00% | `shared/question/parity/baseline/select-into-blank.mobile.png` | `shared/question/parity/report/screenshots/select-into-blank.mobile.png` |
| drag-pair | mobile | pass | 0.00% | `shared/question/parity/baseline/drag-pair.mobile.png` | `shared/question/parity/report/screenshots/drag-pair.mobile.png` |
| ordered-list | mobile | pass | 0.00% | `shared/question/parity/baseline/ordered-list.mobile.png` | `shared/question/parity/report/screenshots/ordered-list.mobile.png` |
| record-audio | mobile | pass | 0.00% | `shared/question/parity/baseline/record-audio.mobile.png` | `shared/question/parity/report/screenshots/record-audio.mobile.png` |
| categorize | mobile | pass | 0.00% | `shared/question/parity/baseline/categorize.mobile.png` | `shared/question/parity/report/screenshots/categorize.mobile.png` |
| table-completion | mobile | pass | 0.00% | `shared/question/parity/baseline/table-completion.mobile.png` | `shared/question/parity/report/screenshots/table-completion.mobile.png` |
| diagram-label | mobile | pass | 0.00% | `shared/question/parity/baseline/diagram-label.mobile.png` | `shared/question/parity/report/screenshots/diagram-label.mobile.png` |

## Cách đọc

- `pass` — mới vs baseline lệch ≤ ngưỡng: layout-equivalent.
- `DIFF` — lệch > ngưỡng: ảnh diff ở `report/diffs/` — sửa renderer HOẶC `parity:update` kèm lý do trong commit.
- `baseline-seeded` — lần chạy đầu/lần `--update`: ảnh mới trở thành baseline, không có so-sánh.

## CHỜ-BẠN — nửa legacy chưa đối chiếu được

Brief Step 4: "Playwright screenshots vs **staging legacy screenshots**". Nửa legacy CHƯA chạy được:
fixtures S0.5 thật + staging URL + test account chưa có (goal-state CHỜ-OWNER #1 — T1 đã
Substitute với coordinator ACK 2026-10-30). Hiện trạng:

1. Baseline hiện tại = **cây mới tự-chuẩn v1** — khoá chống thối hóa (renderer đổi layout
   vô chủ ý = DIFF đỏ ở CI/local), chưa phải so với legacy.
2. Khi có staging: chụp legacy từng type vào `parity/legacy/<id>.<mode>.png`, set
   `LEGACY_DIR=<dir>` rồi chạy lại — report sẽ thêm cột diff vs legacy.
3. Mobile policy (Step 3) đã verify từ CODE legacy (questionMobileV2): drag→tap-select thật
   (DoTestDragIn/OutAnswerMobileV2 dùng QuestionItemSelectBordered) — chỉ drag-pair đăng ký
   `mobileVariant`; 11 renderer còn lại responsive-first (evidence: `src/renderers/registerAll.ts`).
