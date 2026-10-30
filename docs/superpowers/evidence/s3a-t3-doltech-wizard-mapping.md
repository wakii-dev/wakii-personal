# S3a-T3 — Mapping doltech ↔ wakii wizard v1 (USER DIRECTIVE: UI/UX 1:1)

**Nguồn doltech (READ-ONLY):** `~/Documents/doltech` — wizard thật:
`apps/lms-v2/pages/admin/sat-auto/question-bank/create.tsx` →
`@doltech/domains/sat/.../auto-sat/data-entry/create-update-question-bank/`
+ `libs/ui/src/lib/shared/components/StepHeader/**` + `libs/ui/src/lib/figma/**`.
**Đích:** `app/remotes/authoring/src/wizard/**` — port sang `@wakii/ui-kit`
(không styled-components, không mobx — state React + `useWizard`).

## Chrome / layout

| doltech (file) | wakii (file) | Ghi chú 1:1 |
|---|---|---|
| `StepHeaderComponent.withStepHeader` (libs/ui StepHeader) | `wizard/Wizard.tsx` (shell) + `wizard/doltech/StepNavbar.tsx` | compose → component thường; step store mobx → `useWizard` hook |
| `NavbarDataEntryCreateTestNav` (figma/DataEntryNavbar) | `doltech/StepNavbar.StepNavbar` | fixed 64px trắng: [× close trái] [step items giữa] [actions phải] |
| `ButtonIconPrimaryGeneral` + `IconSystemV2EssentialClose` (Back) | nút `✕` 40px trái (`aria-label="Đóng wizard"`) | `onGoBack` ↔ `defaultBackLink` (backStrategy replaceUrlOnly — SPA demo = callback `onExit`) |
| `StepsItemDataEntryCreateTest` | `doltech/StepNavbar.StepItem` | layout `full` (icon + title + description, min-width 220) cho **current±1**, `simplify` (chỉ icon) còn lại; click nhảy bước (`goToStep`) |
| `StepsItemIcon` (figma/Steps/StepsItemIcon) | `doltech/StepNavbar.StepItemIcon` | circle 40px: `waiting` = gray+số · `in-progress` = green+số · `finished` = green outline + check; transition 0.2s |
| step description (NavbarDataEntryCreateTestNav map) | `STEP_DESCRIPTION` | `Waiting` / `In progress` / `Finished` — cùng logic `isCurrent ? in-progress : index<current ? finished : waiting` |
| `StepActionGroup` (domains/sat shared/steps/header) | `Wizard.tsx` `actionGroup` | **create mode: [Create(primary)] duy nhất**; edit: `[Save(icon+debounce)][Back(outline)][Next(outline)][Finish(primary, step cuối)]`; gate validate (`canGoNext` ↔ `validateNextStep`) |
| `StepContent` (domains/sat shared/steps/Layout — gray10) | `doltech/StepNavbar.StepContent` | nền gray full-height + `padding-top: 64` (SectionContent) |
| `BasicStepLayout` (width 712, margin 24px auto 0) | `doltech/StepNavbar.BasicStepLayout` | 712px giữa màn hình |
| `LayoutAdminSectionCard` + `LayoutAdminSectionHeaderGeneral` (title 16-24 semibold + divider) | `doltech/SectionCard.SectionCard` | card radius 16, header + divider, body padding 16, gap 24 |
| `DataEntryBasicInfo.GroupItem` (grid 2 cột gap 16) | `doltech/SectionCard.GroupItem` | BasicInfo: hàng 2 field |

## Steps (flow + thứ tự)

doltech question-bank: `[{Tạo câu hỏi}, {Preview}, {Publish}]` (steps/index.ts — StepType name + status wait).
wakii: `WizardConfig.steps` (hợp đồng §3.9 — basicInfo/excelImport/content/selectExisting/preview/publishFor) với **label mirror doltech**:

| WizardStep | Label (doltech-style) | doltech step tương ứng |
|---|---|---|
| `basicInfo` | Basic info | `DataEntryBasicInfo` (form-group) — FormItems full-width rồi GroupItem 2 cột |
| `excelImport` | Import | import step (import-draft tree — engine 2 behavior sau config, ADR-0019 D3) |
| `content` / `selectExisting` | Tạo câu hỏi / Chọn câu có sẵn | `QuestionBankCreateQuestionsStep` (+ editor registry S3a-T3 Step 4) |
| `preview` | Preview | `QuestionBankPreviewStep` → `PreviewQuestion` (wakii: render **student renderer** `@wakii/question` — WYSIWYG by construction) |
| `publishFor` | Publish | `QuestionBankPublishForStep` → `ContentSectionBodyPublishFor` |

## PublishFor (port 1:1 `ButtonDataEntryPublishFor`)

| doltech | wakii | Ghi chú |
|---|---|---|
| `ButtonDataEntryPublishFor` (pill: nền trắng viền gray 2px radius 12; selected = nền blue chữ trắng; icon 16) | `doltech/SectionCard.PublishForPill` | cùng visual; options doltech `[No Publish, For All]` → wakii `[No Publish, For cohort, For user, For listing]` (publish-target semantics §3.9 — cohort/user/listing) |
| `publishQuestionBank` + toast success/error | `WizardApi.publish` + StatusBadge/notice | **Khác có chủ đích (governance — ADR-0019):** wakii gate `status === 'approved'` (reviewer duyệt) TRƯỚC khi publish; doltech author tự publish (gap đã freeze) |
| `AvailableForEnum.NO_PUBLISH` (chọn = không publish) | pill `No Publish` → `onPublish(null)` | giữ nguyên semantics "không publish" |

## Khác biệt có chủ đích (không phá 1:1 flow)

1. **Review & duyệt + Audit chain + Revision history** — panel MỚI (legacy không có — governance gap); render cùng ngôn ngữ SectionCard, đặt dưới step body.
2. **State store** — mobx `BaseStep` → React `useWizard` (autosave 15s F20 + edit-conflict lock + server-truth status/audit).
3. **Banners runtime** (dirty/lock/save-error) — Alert cùng tông, không có trong doltech chrome.
4. Ui-kit: `Button` (primary/default + loading ↔ ButtonV2 Primary/Secondary outline), `Flex`, `Alert`, `Tag`, `Select`, `Input`, `Textarea`, `Card`, `EmptyState` — thay styled-components + antd legacy.

## Verify parity

- Vitest: `app/remotes/authoring/tests/Wizard.test.tsx` — chrome test (create mode chỉ [Create]; nav labels; states Waiting/In progress; Bước N aria-label cho item simplified), happy path, governance, import 2 mode — **19/19 GREEN**.
- Browser: `s3a-t3-wizard-standalone.png` (basicInfo + chrome), `s3a-t3-wizard-content-matching.png` (content step: fixed nav với step ✓/số + actions Save/Back/Next, card 712px, Matching editor) — Playwright trên standalone :4004.
