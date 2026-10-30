# S3a-T2b — Parity pass UI/UX renderers ↔ doltech (2026-10-31)

User directive: **"ui ux phải làm giống như doltech"**. 12 renderer `app/shared/question/src/renderers/`
đã port interaction + layout + affordance 1:1 từ source doltech (`~/Documents/doltech` — READ-ONLY,
không file nào của doltech bị sửa). Màu port sang **@wakii/ui-kit tokens 2.x** (`--accent/--c-s1/
--line/--ink*/--r-*/--sp-*`, kèm fallback hex cho standalone-copy); **0 dep mới** (dùng đúng
`@dnd-kit/core` + `@dnd-kit/sortable` sẵn có; KHÔNG thêm `@dnd-kit/modifiers` dù doltech dùng —
xem "Khác biệt có chủ đích").

Parity asserts lấy **TỪ doltech source** (DOM/class/inline-style invariants trong
`app/shared/question/renderers.parity.spec.tsx` — mỗi test ghi tên file doltech làm nguồn);
screenshot harness (`parity/run-parity.mjs`) giữ làm **secondary** chống thối-hoá
(baseline re-seed v2 sau khi đổi layout — lý do trong commit).

## Bảng đối chiếu từng renderer ↔ file doltech

| # | Renderer (wakii) | Nguồn doltech (đọc 2026-10-31) | Affordance đã port |
|---|---|---|---|
| 1 | `SingleChoice.tsx` | `libs/domains/ielts-test/src/ui/questions/SingleAnswer/SingleAnswer.tsx` + `ui/components/QuestionItemSingleChoiceAnswer/QuestionItemSingleChoiceAnswerV2.tsx` + `libs/ui/src/lib/figma/CircleText/QuestionRadio.tsx` | Card radius 16 border 1px (padding 16/12 mobile · 20/16 ≥769px); row grid `max-content minmax(0,1fr)` gap 12 padding `4px 8px` radius 12; hover nền xám + selected nền tint (CSS class `wkq-option-row`); circle radio 18px/ruột 16px đặc accent; class legacy `single-choice`/`question-radio selected` giữ nguyên để assert 1:1 |
| 2 | `MultiChoice.tsx` | `questions/MultipleAnswer/MultipleAnswer.tsx` + `CircleText/QuestionCheckbox.tsx` + `shared/models/progress/multiple-answer/multiple-answer-progress.store.ts` | Cùng row S1 với checkbox vuông 16px radius 6 tick trắng; **cap = silent no-op** đúng `setUserAnswers` (click khi đủ `maxSelectedOptions` không đổi state, option KHÔNG bao giờ disabled — v1 disable-at-cap đã bỏ); toggle-off luôn cho phép |
| 3 | `ThreeWay.tsx` | `libs/modules/src/lib/student-do-test-questions/TFNAnswer.tsx` + `YNNAnswer.tsx` (= `styled(SingleAnswer)`) | TFN/YNN legacy = SingleAnswer → mỗi statement = block "đề (QuestionV2 chip số accent bold) + 3 radio row" đúng affordance S1; thứ tự True→False→Not Given; preset `correct-incorrect` đổi nhãn qua `labels` |
| 4 | `Matching.tsx` | heading/ending: `libs/domains/ielts-test/src/ui/questionsV2/MatchingHeadingAnswerV2.tsx` + `MatchingEndingAnswerV2.tsx` + `MatchingAnswerV2.tsx` + `libs/ui/src/lib/figma/Question/DropOrSelect.tsx` + `QuestionItemSelect/OptionSelectItem.tsx`; paragraph/feature: `questionsV2/MatchingParagraphAnswerV2.tsx` + `MatchingFeatureNameAnswerV2.tsx` + `MatchingTableSelection.tsx`; bank chung: `questionsV2/OptionContentDraggable.tsx` | **2 UI theo variant như doltech**: heading/ending = statement rows + pill dashed radius 10 "Drop or Select" → popover `N OPTIONS` + `OptionSelectItem` (dashed radius 12, selected dashed accent, AnswerNode chữ cái); paragraph/feature-name = ma trận tick (hàng statement × cột A/B/C, ô 40px radius 12, selected viền accent + ✓, crosshair hover `item-hovered`, header chip 36px viền accent-hi khi dùng, `withTableOption` chỉ feature-name). Bank: chip dashed radius 12 padding `4px 10px 4px 4px` + drag icon, **option đã dùng ẨN**, drag @dnd-kit sensors 1:1 Mouse 3px/200ms + Touch 250ms + Keyboard; `allowReuse=false` (schema wakii) → option đã dùng disabled trong popover |
| 5 | `TextBlank.tsx` | `libs/ui/src/lib/figma/BlankEditor/DoTest/Blank.tsx` (`BLANK_INPUT_MIN_WIDTH=83`, border-bottom 2px, focus/has-value accent) + `ui/components/QuestionItemGapFillInput/QuestionItemGapFillInput.tsx` | Bỏ Input boxed v1 → **input underline**: trong suốt, radius 0, chỉ border-bottom 2px (focus accent, has-value accent), min-width 83px, rộng theo `ch`; kèm chip số câu QuestionV2 (bold accent + dot); nút ✕ xoá (ButtonClose); AST thiếu node blank → blank rơi vào danh sách dưới đề |
| 6 | `SelectIntoBlank.tsx` | `questionsV2/CompletionWithHintAnswerV2.tsx` + `ui/components/DropDownAnswerQuestion/HintElementDropdown.tsx` + `ui/components/QuestionTypeItemDragIn/QuestionTypeItemDragIn.tsx` (+`RemoveItem`, `OptionListCompletionWithHintPopover`-style panel) | Pill blank radius 20: trống = literal "Select answer" + chevron; đầy = `QuestionItemAnswerNode selected fill-color` (tròn 24 nền accent chữ trắng chữ cái A/B/C) + text accent + chevron (`filled-x-hover`) + ✕ gỡ (20px nền đỏ nhạt); click → popover `N OPTIONS`/OptionSelectItem; bank "LIST OF OPTIONS" chip dashed KÉO được thả vào pill (droppable); blank chưa render inline → danh sách dưới đề |
| 7 | `DragPair.tsx` (desktop + mobile) | `questionsV2/DragInAnswerV2.tsx` + `libs/ui/src/lib/figma/QuestionWithSpotsV2/DragInV2.tsx` + `DraggingItem/DraggingItem.tsx`; mobile: `questionMobileV2/DoTestDragInAnswerMobileV2.tsx` + `QuestionItemSelect/QuestionItemSelectBordered.tsx` | Ảnh radius 8 + **spot pill blur** (nền trắng 80% backdrop-blur, radius 12, chip số + inner dashed radius 10): trống = literal "Drop or Select" (accent khi drag-over), đầy = text accent + ✕ gỡ; bank panel radius 16 border + shadow, chip ẩn khi đã dùng; **DragOverlay** chip nổi (DraggingItem radius 12 viền solid + shadow + drag icon); sensors Mouse/Touch/Keyboard 1:1. **Mobile đổi hẳn** (đúng doltech): ảnh chỉ có marker số, dưới là "ANSWERS" per-spot `QuestionItemSelectBordered` (radius 16 dashed, "Select answer"/text accent → popover) — thay tap-option→tap-spot của v1 |
| 8 | `OrderedList.tsx` | `libs/domains/exercise-v2/src/lib/do-exercise/question-pages/SentenceArrangementPage/components/BlockItemSentenceArrangementAnswer/AnswerArrangement/AnswerArrangement.tsx` + `libs/ui SortableItem` + `ExerciseOptionLayout` + `ExerciseOptionContentTextSort` + `ExerciseOptionNumber` | Bỏ 2 nút ▲▼ của v1 (doltech KHÔNG có) → **toàn row kéo được** (useSortable, PointerSensor + KeyboardSensor `sortableKeyboardCoordinates`, closestCenter, verticalListSortingStrategy); row radius 16 padding `12px 16px 12px 12px` viền 1px hover xám; chip số tròn 28px nền xám = VỊ TRÍ trong sequence; drag icon trái ≥744px / phải dưới (media query khớp `fromScreen(744)`) |
| 9 | `RecordAudio.tsx` | **Ngoài 3 dir của brief** (questionsV2 không có speaking) — partial port: `libs/domains/ai-mock-test/src/lib/shared/ui/SpeakingRecorder/SpeakingRecorder.tsx` + `libs/ui/src/lib/figma/Recorder/AudioRecorder/AudioRecorder.tsx` | Panel đang ghi: nền xám radius 8 min-height 172, nhãn "Recording" + timer **MM:SS** semi-bold 20/28 (`formatSecondToMMss`) + nút dừng; idle = nút ghi primary + playback + ghi lại. Flow MediaRecorder local giữ nguyên (blob không rời máy — media-svc là T5). Đánh giá: partial — visualizer/WS stream không port (ngoài scope brief) |
| 10 | `Categorize.tsx` | `libs/modules/src/lib/entrance-test-junior/shared/exercises-question/VocabCategorizePage/VocabCategorizePage.tsx` + `components/BlockItemVocabCategorizeCategoryPanel` + `BlockItemVocabCategorizeOptionPanelInline` + `CategorizeOptionDrag`; `libs/domains/exercise-v2/.../ExerciseCategoryCard/ExerciseCategoryCardLayout` + `ExerciseDragAndDropOptionCard/ExerciseDragAndDropOptionCardLayout` | Option card: radius 12 padding `8px 16px 8px 4px`, click → **selected tint + viền accent** (drag-over cùng trạng thái); header "Đáp án (N)" uppercase; hết option → empty state dashed radius 20 literal "Đã sắp xếp xong hết đáp án."; category card **radius 24** tiêu đề bold/20-28 căn giữa, drag-over/có-picked → viền accent; grid ≥960 2 cột / dưới cuộn ngang 344px (media query); sensors Mouse/Touch/Keyboard; gán = MOVE item (`setUserAnswers` lọc entry cũ) |
| 11 | `TableCompletion.tsx` (+`slate-view.tsx`) | `libs/domains/ielts-test/src/ui/questions/TableCompletionAnswer/TableCompletionAnswer.tsx` | Bảng AST + Blank **underline trong ô** (QuestionV2 số + border-bottom 2px) thay Input boxed; cell viền 1px; blank ngoài bảng → grid dưới |
| 12 | `DiagramLabel.tsx` | `libs/modules/src/lib/student-do-test-questions/TestQuestionV2/DiagramLabelCompletionAnswerV2.tsx` + `libs/ui/src/lib/figma/QuestionWithSpots/SpotEditor.tsx` (`SpotOrder`) | Đổi layout v1 "input trên ảnh" → đúng doltech: **ảnh chỉ có marker số** (tròn 24 nền đen chữ trắng bold 12) tại x/y; inputs nằm trong cột `.input-blank` dưới ảnh (Blank underline + chip số); blank không toạ độ → inline trong AST; không toạ độ nào → rơi về TextBlank |

Shared primitives mới trong `renderers/shared.tsx`: token bridge `Q` (doltech role → ui-kit token),
stylesheet inject idempotent `ensureStyles()`/`QUESTION_STYLES_CSS` (hover/focus/media — inline style
không diễn đạt được; class `wkq-*` + class legacy doltech `question-radio/question-checkbox/single-choice/
question-type-item-drag-in/question-item-select-bordered/spot-item`), `QuestionCard`, `QuestionNo`,
`CircleRadio`, `CircleCheckbox`, `AnswerNode`, `OptionRow`, `OptionSelectItem`, `BankChipStyle`,
`usePopover`, `DragGlyph`.

## Khác biệt có chủ đích (không phải 1:1 máy móc)

1. **Popover custom thay `DolPopover`/antd popover** — dùng cùng structure panel (min-width 220,
   radius 12, viền, shadow, header `N OPTIONS`, OptionSelectItem) nhưng tự viết để không thêm dep.
2. **`✕` gỡ đáp án luôn clickable** (opacity 0.45 → 1 trên hover) thay `display:none` tới hover —
   doltech hover-only làm nút không với tới được bằng keyboard; affordance hình ảnh giữ nguyên.
3. **`@dnd-kit/modifiers` KHÔNG thêm** (vi phạm "không thêm dep mới") — mất `restrictToWindowEdges`
   (DragIn/DragOut/matching) và `restrictToFirstScrollableAncestor` (arrangement). Drag vẫn hoạt
   động; chỉ thiếu clamp mép cửa sổ. Nếu muốn đủ 1:1 → cần duyệt thêm dep.
4. **Categorize: không có unassign** — doltech V2 cũng không có (option đã dùng ẩn khỏi bank, category
   card không có nút xoá). v1 "click bucket để gỡ cả bucket" đã bỏ theo 1:1.
5. **Record-audio partial** — counterpart nằm ngoài 3 dir brief (`ai-mock-test` SpeakingRecorder +
   `ui/Recorder/AudioRecorder`); port panel/timer/nút, bỏ visualizer + WS stream (media-svc T5).
6. **A11y**: thêm `role="listbox/option/checkbox"`, input radio/checkbox thật ẩn trong label,
   `aria-pressed`/`aria-expanded` — doltech dùng div trần; wakii giữ chuẩn a11y của ui-kit.

## Verify (chạy thật 2026-10-31)

- `pnpm --filter @wakii/fe-shared test` — **123/123 PASS** (6 files; gồm `renderers.parity.spec.tsx`
  ~40 asserts đối chiếu doltech + `renderers.spec.tsx` interaction cập nhật theo UI mới).
- `pnpm --filter @wakii/fe-shared typecheck` — 0 error.
- `pnpm --filter @wakii/shell typecheck` / `test` (62/62) / `build` — PASS.
- `pnpm --filter @wakii/fe-shared parity` — 24/24 PASS (baseline re-seed v2, compare-mode ổn định).
- `pnpm verify:quick` — 9/9 PASS (kết quả chi tiết trong report của worker).
