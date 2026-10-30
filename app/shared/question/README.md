# @wakii/question — schema v1 (10 answer-semantics)

Port của legacy `question-data-model` (doltech) về **10 canonical answer-semantics**,
theo master plan §21.1 (question-type passport) + §21.3 (shared base contract) +
S3a Task 1. Đây là schema library — consumed qua source như `@wakii/fe-shared`
(export `"@wakii/fe-shared/question"`).

## Files

Layout theo brief S3a-T1 (refactor 2026-10-30, coordinator ACK) — schema tách
`base`/`semantics`, registry surface cho T2 cắm renderer vào `src/renderers/`.
Path cũ giữ re-export shim để không vỡ consumer.

| File | Vai trò |
|---|---|
| `src/schema/base.ts` | Base + 4 mixins (zod, passport §21.3) |
| `src/schema/semantics.ts` | 10 semantic schemas (zod composition + `rendererId` + `scorerKind`) + `SEMANTICS` registry + `QuestionUnionSchema` + `parseQuestion` |
| `src/registry.ts` | **Surface** renderer registry cho T2 — `registerRenderer`/`resolveRenderer` (loud-fail) + `RendererDef{componentKey,scorerKind}`; v1 KHÔNG đăng ký renderer nào |
| `src/legacy-map.ts` | **GENERATED** — 281 legacy enum keys → 10 semantics + auxiliary kinds, từ inventory |
| `index.ts` | Barrel (entry của export map `"@wakii/fe-shared/question"`) |
| `schema.ts` / `legacy-map.ts` | SHIM path cũ — re-export từ `src/` |
| `question-types.inventory.json` | Fixture seed S0.5 (characterization 2026-10-30) — DO NOT hand-edit |
| `scripts/generate-legacy-map.mjs` | Generator — chạy lại khi inventory đổi: `node scripts/generate-legacy-map.mjs` (ghi thẳng `src/legacy-map.ts`) |
| `schema.spec.ts` / `legacy-map.spec.ts` / `registry.spec.ts` | Validation + coverage contract (inventory drift = CI đỏ) + registry surface contract |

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
