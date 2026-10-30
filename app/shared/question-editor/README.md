# @wakii/question-editor — wizard model + authoring editors v1 (S3a-T3)

Model layer + editors cho **authoring wizard v1** (S3a-T3) — package consumed
QUA SOURCE như `@wakii/fe-shared` (export map **`"@wakii/fe-shared/question-editor"`**
→ `question-editor/index.ts`). Cùng pattern với `@wakii/question` (T1/T2: plan
gọi tên `@wakii/question`, repo hiện thực = subpath của fe-shared — coordinator
ACK 2026-10-30). UI wizard steps nằm ở remote `app/remotes/authoring`
(`src/wizard/**`) — package này là phần KHÔNG React-only: config, state
machine, lock, import engine + các editor component.

## Files

| File | Vai trò |
|---|---|
| `src/wizard-config.ts` | **`WizardConfig`** (S3a-T3 Step 1 — hợp đồng mọi legacy type đã implement, §3.9): `steps[]` + `contentEditor: flat\|section\|speaking\|writing\|assembler` + `market` (prop-set, không phải component tree) + api map 4 bắt buộc (create/update/publish/detail) + mở rộng governance/import/lock/history. `defaultStepsFor`, `IELTS_READING_CONFIG` |
| `src/review-state.ts` | **Review/approve state machine** (Step 3 — ADR-0019): `draft → in_review → approved → published`, role gate (`ONLINE_TESTS_INPUT` + `ONLINE_TESTS_REVIEWER` cả hai mới được approve), MỌI transition = audit event, `applyLegacyImportPublish` (publish→approved cho content migrate) |
| `src/revision.ts` | Revision model (F20/F24): `diffSnapshots` leaf-level path ổn định, `revertToRevision` tạo revision MỚI không ghi đè |
| `src/edit-lock.ts` | **`useEditConflictLock`** — semantics `useSingleUserResourceCollaborationTracking` legacy re-implement trên api mới: acquire/heartbeat 15s/release, người 2 thấy "đang được sửa bởi X", heartbeat fail → `lost` |
| `src/excel-import.ts` | **Excel import CẢ HAI behavior legacy** (Step 2 — S0.5 drift): `runValidateImport` (k10 validate inline — 1 lỗi api không gọi) + `runQueueImport` (g12 queue + poll). Parser CSV/TSV không-deps; `validateImport` → payloads ĐÃ qua `isQuestionValid` |
| `src/editors/registry.ts` | Editor registry (mirror renderer registry T2 — loud-fail): resolve `legacy:<ENUM>` → `semantic:variant` → `semantic` |
| `src/editors/blank-data-entry.ts` | **BlankDataEntryPlugin port** (model-level, không Slate): token passage `{{hint}}` ↔ segments ↔ Slate-shaped editorValue (contract `slate-view.tsx`) ↔ question HỢP schema; round-trip edit giữ hint + đáp án |
| `src/editors/CompletionWithHintEditor.tsx` | CompletionWithHint = CompletionAdvanceEditor port: passage pane (chèn blank token) + data-entry panel (typed / option-bank) |
| `src/editors/MatchingEditor.tsx` | Matching family — MỘT form thay 4 near-dupe legacy (statements × options × correct matrix × allowReuse) |
| `src/editors/FlowChartComplexEditor.tsx` | **FLOW_CHART_COMPLEX V2** (legacy stuck V1 — spots trên ảnh): structured node list (label + blank + hint), không cần ảnh |
| `src/editors/OptionsAnswerEditor.tsx` | Choice family (S1/S2/S3) + record-audio (S9) — một form dùng chung |
| `src/editors/PassageScriptEditor.tsx` | Passage (reading) / script (listening) — cấp section |

## Contract khóa (test là spec)

1. **Editor emit hợp schema** — mọi editor output qua `onChange` đều
   `parseQuestion` PASS (`tests/editors.spec.tsx`).
2. **State machine luật thật** — approve cần `ONLINE_TESTS_INPUT` +
   `ONLINE_TESTS_REVIEWER`; reject cần reason; publish cần target + chỉ từ
   `approved` (`tests/review-state.spec.ts`).
3. **k10 semantics** — có lỗi import → API không bao giờ được gọi
   (`tests/excel-import.spec.ts`).
4. **Loud-fail** — `resolveEditor`/`resolveEditorForQuestion` thiếu → throw
   (khác legacy silent default).

```ts
import { parseWizardConfig, applyReviewAction, useEditConflictLock } from '@wakii/fe-shared/question-editor';
```

Chạy test: `pnpm --filter @wakii/fe-shared test` (specs `question-editor/tests/`,
jsdom glob trong `vitest.config.ts`). Decision chi tiết: `docs/adr/0019-authoring-review-and-import-drift.md`.
