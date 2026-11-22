# Gap Audit 3 — Question-type reconciliation (2026-10-29)
> 281 inventory entries = ~200 real renderer types + ~81 noise (mappings/labels/layouts/attached).
> GMAT/GRE have NO renderers (blog listings only). Nothing deprecated.

## Reconciliation
| Bucket | Count | Path | Wakii status |
|---|---|---|---|
| student-do-test (ielts v1∪v2) | 30 | `student-do-test-questions/` (18 v1) + `TestQuestionV2/` (14) | 12 done / 18 todo |
| exercise-v2 | 56 enum / 55 pages | `exercise-v2/do-exercise/question-pages/` | todo |
| entrance-test-quiz | 7 (4 unique) | `entrance-test-quiz/shared/question-cards/` | todo |
| TOEIC part grid | part-based | `toeic/do-toeic-entrance-test/question-pages/{reading,listening}` | todo |
| SAT module/section | math/verbal | `sat/user-do-test/` | todo |
| virtual-exam writing/speaking | no enum | `virtual-exam/student-do-test/` | todo |
| k12+k10/dolacademy | 46 (k12 18 + k10 28) | `libs/modules/src/lib/{k12,k10,view-vocab,dictation}/` | partial |
| **g12** | ~25 real | `libs/modules/src/lib/g12/` + online-test-v2 admin/g12 | ⚠️ MISSING |
| **hsa math** | 6 | `libs/modules/src/lib/hsa/` (MULTIPLE_SELECTION, SELF_RESPONSIVE, DRAG_AND_DROP, GAP_FILL, TRUE_FALSE...) | ⚠️ MISSING |
| **ai-mock-test domain** | WritingTask1/2, SpeakingPart1-3 | `libs/domains/ai-mock-test/src/lib/do-test/{ai-writing-do-test,ai-speaking-do-test}` + user-result | ⚠️ MISSING (distinct from virtual-exam) |

## Special-infra flags
- student-do-test: pure select/drag/type, no audio/camera. Hybrids: MatchingTableSelection, DragDropAndSelectComponentV2.
- exercise-v2 special tech: audio recording + avatar (SpeakingMiniMockTest*, FreeSpeechRecorder/MediaRecorder), pronunciation repeating, drag-order-with-audio (SentenceArrangement, DictationWithArrangement), image annotation (VocabLabeling), listening-typing (DICTATION_*, VOCAB_LISTENING_*...).
- junior/cambridge: NO movers/flyers/starters enum — reuses ExerciseQuestionTypeEnum subset; 14 pages `entrance-test-junior/shared/exercises-question/`. Marking flows: `entrance-test-junior/{marking-test,exercise-marking-test}` + mid-final-test `{eccs,tatm}` variants.
- hsa: image-upload options in data entry (ImageUploadSettingHSA).
- k10 answer modes: PICK_OPTION / CORRECT_INCORRECT / TRUE_FALSE_NOT_GIVEN / FILL_ANSWER / FIND_ERROR_FIXED / FREE_TEXT (differ from k12 BlockQuestion*).

## Result renderers
- v1 19 files 1:1 with doing; v2 12 files covers V2-only; reuse elsewhere. No result-only type.
- ⚠️ Duplicate trees to unify: `libs/domains/ielts-test/src/ui/TestQuestionResultV2/` + `libs/features/offline-course/student/src/lib/online-test-result/components/TestQuestionResultV2{,MobileV2}`.

## GAP actions for PORT-MAP
1. Add g12 (~25) + hsa (6) + k10 (28) as explicit renderer buckets (vertical: THPT/k12 family).
2. Add ai-mock-test domain (writing/speaking do-test + AI user-result) distinct from virtual-exam port.
3. Verify exercise-v2 enum 56 vs 55 pages before 1:1 port (one enum lacks page dir).
4. Plan marking-mode wrapper (renderers reused in marker mode: entrance-junior, mid-final-test eccs/tatm).
5. Unify duplicate result trees (port one, alias others).
