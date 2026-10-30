# ADR-0019 — Authoring governance (review/approve) + Excel-import dual-behavior

**Status: ACCEPTED (S3a-T3 — wizard v1)**
**Context:** Legacy authoring (online-test-v2, deep-read 2026-10-29 §3.9) có 2 gap vận hành xuất hiện cùng lúc khi collapse ~670 cây page vào 1 config-driven wizard:

1. **Governance gap — author tự publish.** Legacy KHÔNG có reviewer role: Data Entry (`ONLINE_TESTS_INPUT`) soạn xong tự publish, không có hàng rào duyệt. Master plan Simulation B + 3a.2 yêu cầu thêm bước review/approve.
2. **Excel-import drift — k10 vs g12.** Hai family nhìn cùng bước import nhưng behavior khác nhau (S0.5 Task 5, artifact `characterization/artifacts/drift-findings.md` — doltech characterization workspace, KHÔNG nằm trong repo này): **k10 validate inline** (client validate toàn bộ rows, sạch mới gọi import — 1 lỗi → không import gì), **g12 queue + polling** (upload → job handle → poll tới `done|failed`, server là bên validate). Chưa có product decision behavior nào thắng → wizard v1 phải giữ CẢ HAI.

## Decisions

### D1 — Review/approve state machine (governance MỚI)

`draft → in_review → approved → published`, hiện thực ở `@wakii/fe-shared/question-editor` (`src/review-state.ts`):

| Transition | From → To | Role gate |
|---|---|---|
| `submit_review` | draft → in_review | `ONLINE_TESTS_INPUT` (author) |
| `approve` | in_review → approved | **`ONLINE_TESTS_INPUT` + `ONLINE_TESTS_REVIEWER` (cả hai)** |
| `reject` | in_review → draft | reviewer, **bắt buộc reason** |
| `publish` | approved → published | `ONLINE_TESTS_INPUT`, bắt buộc `publishFor` target (cohort/user/listing) |
| `revert` | bất kỳ → draft | author — tạo revision MỚI, không ghi đè (F24) |

- **MỌI transition là 1 audit event** (who/when/from→to/reason — Simulation B step 9). Audit chain là truth của server; wizard chỉ render.
- Publish gate ở UI: nút Publish disabled tới khi `status === 'approved'` — legacy "self-publish" chết theo thiết kế.
- `ONLINE_TESTS_REVIEWER` là role MỚI (legacy không có) — provisioning thuộc S2/auth; wizard chỉ đọc `actor.roles`.

### D2 — Legacy-import map `publish` → `approved`

Content migrate hàng loạt (excel import) KHÔNG qua review: `reviewMode: 'legacy-import'` map action `publish` trên draft → **`approved`** (không phải `published`) kèm audit event `import_publish` ghi rõ `"import:publish→approved (ADR-0019)"`. Content migrate sau đó vẫn phải publish governed (approved → published cần target + audit) — như vậy kho migrate không tắc nghẽn reviewer, nhưng không có gì lọt ra student mà không qua 1 transition có audit.

### D3 — Excel-import: CẢ HAI behavior sống sau config

`WizardConfig.excelImportMode: 'validate' | 'queue'` (default `validate`):

- `'validate'` (k10): `runValidateImport` — client validate TOÀN BỘ rows qua `isQuestionValid`; 1 lỗi → API **không bao giờ** được gọi (test khóa).
- `'queue'` (g12): `runQueueImport` — upload → job → poll `importStatus` tới `done|failed`; server là bên validate (lỗi surface từ job).

Config schema ép `queue` phải khai `api.importStatus`. Hai behavior cùng engine parse (CSV/TSV v1; binary .xlsx là adapter sau — cùng engine khác parser). **Drift decision (behavior nào thắng) là product decision** — mở khi S0.5 drift-findings được owner sign-off; lúc đó bỏ 1 nhánh + xoá config.

### D4 — S6 select-into-blank KHÔNG mang AST trong schema v1

`SelectIntoBlankQuestionSchema` v1 = blanks + options (fixture @wakii/question ghi rõ: "Schema v2 (T3 editor-kit) sẽ chính thức hoá AST inline cho S6"). Editor `CompletionWithHintEditor` giữ passage ở **state wizard**; mở lại câu S6 có sẵn chỉ tổng hợp được passage theo số blank (đáp án = optionKey giữ nguyên). Text-blank (S5) round-trip đầy đủ passage + hint qua AST. Editor-kit (W2 order: sau question-editor) sẽ vá phần này — không chặn wizard v1.

## Consequences

- Wizard v1 có governance đầy đủ mà không đụng backend: `InMemoryWizardApi` enforce cùng `applyReviewAction` (test wizard chạy đúng luật, không phải mock giả luật); HTTP transport (`createHttpWizardApi`) thiếu URL cho action nào → throw loud `MissingEndpointError`.
- Backend contracts/exams authoring surface (future) phải nhận (a) status machine + audit rows, (b) 2 chế độ import, (c) lock single-user — `app/remotes/authoring/src/wizard/wizard-api.ts` là mirror chuẩn của surface đó.
- Vitest khóa luật: `question-editor/tests/review-state.spec.ts` (bảng transition + role gate + audit), `tests/excel-import.spec.ts` (2 behavior), remote `tests/Wizard.test.tsx` (UI gate + publish disable + audit trail hiển thị).
