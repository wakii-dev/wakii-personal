# @wakii/question — schema v1 (10 answer-semantics) + renderers v1 (17)

Port của legacy `question-data-model` (doltech) về **10 canonical answer-semantics**,
theo master plan §21.1 (question-type passport) + §21.3 (shared base contract) +
S3a Task 1. T2 (2026-10-31) thêm **12 renderer** (10 semantics + 2 variant S5)
vào `src/renderers/` — registry thay chuỗi switch legacy. Port đợt 2 (từ doltech
`libs/modules/src/lib/student-do-test-questions/` + `TestQuestionV2/`, READ-ONLY
spec) thêm **5 variant**: `matching-drag-drop`, `drag-out`, `flow-chart`,
`flow-chart-drag-drop`, `drag-in-gap-fill`. Đây là library consumed
qua source như `@wakii/fe-shared` (export `"@wakii/fe-shared/question"`, renderers
qua `"@wakii/fe-shared/question/renderers"`).

## Files

Layout theo brief S3a-T1 (refactor 2026-10-30, coordinator ACK) — schema tách
`base`/`semantics`, registry surface cho T2 cắm renderer vào `src/renderers/`.
Path cũ giữ re-export shim để không vỡ consumer.

| File | Vai trò |
|---|---|
| `src/schema/base.ts` | Base + 4 mixins (zod, passport §21.3) |
| `src/schema/semantics.ts` | 10 semantic schemas (zod composition + `rendererId` + `scorerKind`) + `SEMANTICS` registry + `QuestionUnionSchema` + `parseQuestion` |
| `src/registry.ts` | Renderer registry — `registerRenderer`/`resolveRenderer` (loud-fail) + `RendererDef{componentKey,scorerKind,Component,MobileComponent}` + `QuestionRendererProps` (T2 mở rộng từ surface T1) |
| `src/renderers/` | **12 renderer T2** — xem bảng dưới + `registerAll.ts` (idempotent) + `QuestionRenderer.tsx` (host + `pickRendererId`) |
| `src/legacy-map.ts` | **GENERATED** — 281 legacy enum keys → 10 semantics + auxiliary kinds, từ inventory |
| `index.ts` | Barrel schema-only (không React — entry của export map `"@wakii/fe-shared/question"`) |
| `schema.ts` / `legacy-map.ts` | SHIM path cũ — re-export từ `src/` |
| `fixtures.ts` | Fixtures schema-sạch dùng chung spec + parity harness (12 renderer) |
| `parity/` | Visual parity harness (Step 4) — gallery + runner + baseline + report |
| `question-types.inventory.json` | Fixture seed S0.5 (characterization 2026-10-30) — DO NOT hand-edit |
| `scripts/generate-legacy-map.mjs` | Generator — chạy lại khi inventory đổi: `node scripts/generate-legacy-map.mjs` (ghi thẳng `src/legacy-map.ts`) |
| `schema.spec.ts` / `legacy-map.spec.ts` / `registry.spec.ts` / `renderers.spec.tsx` | Validation + coverage contract (inventory drift = CI đỏ) + registry contract + interaction tests (jsdom) |

## 10 semantics (§21.1)

| # | Semantic | Answer shape | Scorer |
|---|---|---|---|
| S1 | `single-choice` | options[] + 1 key | exact |
| S2 | `multi-choice` | options[] + N keys ≤ maxSelected | exact-set |
| S3 | `three-way` | true/false/not-given · yes/no/not-given · đúng/sai (preset + labels) | exact |
| S4 | `select-per-statement` | N statements × option list (matching family) | exact-per-pair |
| S5 | `text-blank` | blanks[] id-keyed + userAnswers (Slate editorValue) | normalized-compare |
| S6 | `select-into-blank` | blanks[] + options bank | exact |
| S7 | `drag-pair` | spots(x,y) × options (±image) | exact |
| S8 | `ordered-list` | sequence of keys (exact hoặc kendall partial) | exact-order |
| S9 | `record-audio` | speech file + AI subscores | ai-grading |
| S10 | `categorize` | item → categoryId | exact-per-item |

Validate mọi question qua 1 entry point:

```ts
import { parseQuestion, isQuestionValid, semanticForLegacyKey } from '@wakii/fe-shared/question';

const q = parseQuestion(rawPayload);            // throw ZodError nếu sai shape
semanticForLegacyKey('QuestionTypeEnum.TFN_ANSWER'); // → 'three-way'
```

## Renderers v1 (S3a-T2 — registry thay switch)

12 renderer đăng ký vào `src/registry.ts` qua `registerAllRenderers()` (idempotent,
barrel `question/renderers` tự gọi lúc import). `resolveRenderer` thiếu = **throw
loud** — thay legacy silent-default fallthrough (D.2).

| rendererId | Component | Ghi chú port |
|---|---|---|
| `single-choice` | `SingleChoice` | ui-kit RadioGroup (CircleText-style §21.1) — 64 legacy key |
| `multi-choice` | `MultiChoice` | Checkbox + cap `maxSelectedOptions` |
| `three-way` | `ThreeWay` | §21.4 #2: 5 chỗ định nghĩa → 1 renderer, preset chỉ đổi nhãn |
| `select-per-statement` | `Matching` | §21.4 #4: 4 near-dupe (Heading/Paragraph/Ending/FeatureName) → **MỘT** renderer tham số hoá theo `type` (nhãn + roman/abc) |
| `text-blank` | `TextBlank` | blank plugin **view mode** — walker AST Slate (`blank-v2` legacy + `blank` fixture), không cần Slate runtime |
| `select-into-blank` | `SelectIntoBlank` | dropdown per blank + bank (S6 v1 chưa có editorValue trong schema — fallback list; schema v2 T3 sẽ chính thức hoá) |
| `drag-pair` | `DragPair` + `DragPairMobile` | @dnd-kit desktop; **mobileVariant DUY NHẤT** (drag→tap-select — policy dưới) |
| `ordered-list` | `OrderedList` | @dnd-kit sortable + nút ▲▼ (a11y) — 6 legacy enum gộp 1 |
| `record-audio` | `RecordAudio` | MediaRecorder local (port useSpeechRecorder remote ai-mock-test); WS stream là T5 |
| `categorize` | `Categorize` | drag-to-bucket + tap item→bucket (a11y, cùng component) |
| `table-completion` | `TableCompletion` | variant S5 — AST node `table` |
| `diagram-label` | `DiagramLabel` | variant S5 + toạ độ — blank x/y (**PHẦN TRĂM 0–100**) đè lên ảnh (node `image` trong AST) |
| `matching-drag-drop` | `MatchingDragDrop` | variant S4 — MATCHING_DRAG_DROP(_V2): statement rows + answer box dashed radius 16 (MatchingContentDropable) + bank GRID (option đã dùng ẩn) |
| `drag-out` | `DragOut` | variant S4 — DRAG_OUT(_V2): bảng lựa chọn rows × option letters (DragOutAnswerV2 = MatchingTableSelection), đã trả lời → text blue100 |
| `flow-chart` | `FlowChart` | variant S5 — FLOWCHART_ANSWER(_V2)/FLOW_CHART_GAP_FILL_V2: STEP cards + arrows (path SVG gốc), blank typed không số; AST `flow-heading`/`flow-step` (doubleBranchIndex) |
| `flow-chart-drag-drop` | `FlowChartDragDrop` | variant S6 — FLOW_CHART_DRAG_DROP_V2: STEP cards + pill DropBlankDash (dashed radius 10) + bank; S6 schema có `editorValue` OPTIONAL |
| `drag-in-gap-fill` | `DragInGapFill` | variant S5 — DRAG_IN_GAP_FILL(_V2): ảnh + marker số tròn **blue100** (khác diagram-label nền đen) + block ANSWERS typed |

Contract renderer (controlled): `value`/`onChange` **đúng shape `userAnswers` của
semantic** (xem `src/renderers/types.ts`) → payload sẵn sàng cho
`prepareDataForSubmit` không cần transform. Host:

```tsx
import { QuestionRenderer } from '@wakii/fe-shared/question/renderers';

<QuestionRenderer question={parseQuestion(raw)} value={answers[uuid]}
  onChange={(next) => setAnswer(uuid, next)} disabled={review} />
```

`pickRendererId(question)` chọn variant: legacy `type` có UI riêng trong
TYPE_VARIANTS (matching-drag-drop / drag-out / flow-chart / flow-chart-drag-drop /
drag-in-gap-fill; FLOW_CHART_COMPLEX → diagram-label alias) → variant id;
text-blank + blank có x/y → `diagram-label`;
có bảng → `table-completion`; còn lại = `SEMANTICS[semantic].rendererId`.

### Mobile policy (Step 3 — quyết định theo D.2)

Legacy: 10 dedicated mobile variants + desktop-fallback, 3 cây renderer phân kỳ
(`questions` / `questionsV2` / `questionMobileV2`). Cây mới **responsive-first**:
MỘT component tự co giãn (CSS grid/flex), KHÔNG nhân bản renderer theo viewport.
`MobileComponent` chỉ đăng ký khi legacy mobile **khác interaction thật** —
verify từ code legacy (không phải đoán):

| Renderer | Legacy mobile | Kết luận |
|---|---|---|
| drag-pair (DRAG_IN/OUT) | `DoTestDragIn/OutAnswerMobileV2` — **tap-select** (QuestionItemSelectBordered), không drag | ✅ đăng ký `MobileComponent` |
| select-per-statement | `MatchingContentMobile` — select row, cùng interaction | ❌ responsive base |
| ordered-list / categorize | không có dedicated mobile (desktop-fallback) | ❌ responsive base (+ nút ▲▼ / tap gán làm affordance a11y luôn bật) |
| còn lại | cùng interaction, khác layout | ❌ responsive base |

### Visual parity harness (Step 4)

```sh
pnpm --filter @wakii/fe-shared parity          # chụp + so baseline → report/diff-report.md
pnpm --filter @wakii/fe-shared parity:update   # re-seed baseline (kèm lý do trong commit)
```

12 fixtures (`fixtures.ts`) × 2 mode (desktop 1280 / mobile 390 qua `forceMobile`)
→ Playwright chromium → pixelmatch vs `parity/baseline/`. Ngưỡng **2% px =
layout-equivalent** (không pixel-perfect). Baseline v1 là **cây mới tự-chuẩn**
(chống thối hoá); nửa "vs staging legacy screenshots" là CHỜ-BẠN như golden-master
S0.5 (goal-state CHỜ-OWNER #1) — chi tiết trong `parity/report/diff-report.md`.

## Mapping 281 legacy keys

Inventory 7 families (ielts-core 52 · exercise-v2 68 · entrance-test-quiz 7 · k10 55 · k12 20 · g12 70 · hsa 9)
→ **200 answer-bearing** keys phủ đủ 10 semantics + **81 auxiliary** constants
(layout, display-name, skill-display, attached-media, CSS var, section-map…)
được phân loại bằng `kind`, không ép semantic.

Phân bố semantic: single-choice 64 · text-blank 73 · select-per-statement 15 ·
ordered-list 13 · three-way 11 · drag-pair 8 · select-into-blank 6 · record-audio 6 ·
multi-choice 3 · categorize 1.

Lưu ý mapping (drift thật của legacy, ghi trong `note` từng entry):

- `MathQuestionTypeEnum.*` và `QuestionLayoutEnum.*` trùng tên giữa k12/g12/hsa —
  lookup unique phải qua `mapKey` = `family:key` (`legacyEntryInFamily`).
- `CONVERSATION`: k10/k12/g12 = passage-conversation MC (`single-choice`);
  riêng exercise-v2 = FreeSpeech recorder (`record-audio`).
- `MATCHING_DRAG_DROP_V2` → `select-into-blank` (tên legacy "Matching Paragraph" là misleading — chết ở registry).
- `FLOW_CHART_COMPLEX` = alias của `DIAGRAM_LABEL_COMPLETION`.

## Độ lệch có chủ ý so với passport (v1)

Passport §21.1 còn 3 extension ngoài 10 canonical: `S3R three-way-reasoning` (THPT 2025),
`S11 canvas-input` (Cambridge YLE), `S12 text-input` (essay/short + math). v1 giữ đúng
10 semantics của S3a-T1 Step 2; các legacy key thuộc S12 (WRITE_A_PARAGRAPH,
SENTENCE_TRANSFORMATION, SELF_RESPONSIVE…) map về `text-blank` với `variant`
(`essay` / `math`) + note — tách thành semantic riêng khi engine cần (S3a-T3+).

## Test

```sh
pnpm --filter @wakii/fe-shared test
```

`legacy-map.spec.ts` khoá coverage 281/281 + family totals + bảng spot-check §21.2:
inventory đổi (thêm/sửa/xoá legacy key) = CI đỏ → regenerate `src/legacy-map.ts` kèm lý do.

## CHỜ-BẠN: golden-master `prepareDataForSubmit` (S3a-T1 Step 3)

Step 3 của brief ("mọi type trong S0.5 fixture snapshots parse qua semantic +
`prepareDataForSubmit` ra golden master byte-for-byte") **chưa wire được**:
fixture S0.5 (`full-test-basic.answered.dto.json`, `full-test-v2.*`,
`practice-test.*`) chưa tồn tại — cần staging URL + test account để capture
(goal-state CHỜ-BẠN #2; workspace characterization:
`~/Documents/doltech/characterization` chỉ có enum/inventory snapshots).

**Substitute được chấp nhận cho T1 v1** (coordinator ACK 2026-10-30): coverage
lock 281/281 legacy keys → semantics + spot-check bảng §21.2 (`legacy-map.spec.ts`).
Golden-master test sẽ được wire vào `schema.spec.ts` ngay khi fixtures có mặt.
