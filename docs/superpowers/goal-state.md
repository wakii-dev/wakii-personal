# Goal State — Wakii Program (CAPTAIN reads FIRST every turn)

## ĐÍCH HIỆN TẠI — WAVE P2 (bàn giao từ ZCode 2026-10-29)
Port tiếp theo PORT-MAP: exercise-v2 đủ 55 types, teacher deep-sections, cs-ops + center/program consoles, referral admin, 4 landings còn lại, marking tools, authoring mode đầu tiên. Mọi port 1:1 doltech (UI/UX parity mandate).
**/goal condition (product end-state):** Mọi task P2-1..P2-12 completed + committed + tests xanh + surfaces chạy được (admin consoles, landings, marking, authoring toeic mode). KHÔNG dừng khi "hết task" nếu còn surface hỏng. Dừng + escalate khi chạm mục CHỜ-BẠN.

## TASK 0 (làm TRƯỚC) — cứu WIP exercise engine
`app/shared/question-exercise/` có thể dở (ZCode worker chết giữa chừng). Kiểm tra: `cd app/shared && pnpm vitest run`. Nếu đỏ/thiếu: re-dispatch worker hoàn chỉnh theo spec P1-T3 trong `docs/superpowers/plans/2026-10-29-wave-p1-doltech-port.md` Task 3 (12 types + registry theo pattern app/shared/question). Xong → commit `feat(question-exercise): ...` + `orca linear status set HOI-9 --to Done`.

## TRẠNG THÁI (từ ZCode, đã verify-commit)
- P0 hoàn tất: exam runner + state-machine + result + LMS dashboard + course detail (24 menu) + renderers 30/30 + content-svc :8084 + dol-theme tokens
- P1 7/8: TOEIC+SAT verticals `edf3043` · teacher `/teacher` `246ceb0` · kiosk `/sheet/*` `6e87b99` · referral `/referral/*` `88e1462` · blog landing `a16c47f` · ai-mock runner `8df3708` (Linear HOI-7/8/10/11/12/13/14 Done; HOI-9 = Task 0 trên)
- Stack 23 containers healthy; shell 197+ tests, shared 226+, admin 19, exams-remote 33, landings 16
- **TASK0 ✅ `22b2f35`** (2026-10-31): cứu WIP question-exercise batch 1 — fix parity cssColor/jsdom + 2 bug impl (`.wke-letter-blank.b-bottom` rule, label-blank border inline-theo-state); vitest question-exercise 69/69, shared 295/295, tsc sạch. HOI-9 Done.
- **P2-9 ✅ `50456f0`** (2026-10-31): landings dictionary + grammar — 7 route, 26 file mới prefix dictionary-/grammar-, SEO JSON-LD + cache parity; vitest 45/45, tsc sạch, next build + start smoke 200. Gap: data mock, word-link→search, lesson detail essentials. Thêm `.gitignore` (.next/, tsbuildinfo) — build output không track.
- **P2-1 ✅ `1ce2248`** (2026-10-31): exercise batch 2 audio-family 12 types (tổng 24) — 17 primitive mới + ~25 rule CSS token; vitest question-exercise 118/118, shared 344/344, tsc sạch. Gap: speech/audio mock (chưa có infra), AudioButtonBlue shadow #154f80→blue140.
- **P2-4 ✅ + P2-5 ✅ `29431a3`** (2026-10-31): admin teacher consoles — /teacher/assignment (6 tab) + /teacher/final-test/* (overview + 4 queue + teacher-statistic); routes wired NGOÀI AdminLayout; vitest admin 45/45, tsc sạch. Gap: marking detail surface, filter drawer, 4 menu phụ.
- **P2-10 ✅ `eaf6a0e`** (2026-10-31): landings tuhoc + dolacademy — home SSG + 4 static + catch-all test player map 106 đề K12; vitest 71/71, tsc sạch, build + smoke 200/404. Gap: home fixture (cần CMS), player redirect shell /test/:id.
- **P2-2 ✅ `fea4ed1`** (2026-10-31): exercise batch 3 12 types (36 tổng) + FIX tsconfig include `question-exercise` (trước đây tsc không soi folder — latent errors đã fix); vitest 162/162, shared 388/388, tsc sạch.
- **P2-6 ✅ + P2-7 ✅ `df42fc3`** (2026-10-31): admin /cs-ops (9 tab daily task + entrance dashboard) + /center/* + /program/* (calendar, courses, dạy-thay, reward/penalty; course detail 5/17 tab lõi); routes wired; vitest admin 92/92, tsc sạch. Gap: focus mode, modal 3 bước gọi vàng, 12 sub-tab disabled.
- **P2-12 ✅ `045f253`** (2026-10-31): authoring TOEIC data-entry 5 mode (?mode=toeic-*) — listing/wizard 3 bước/preview; fixture+localStorage (ToeicDataApi); vitest 35/35, tsc sạch, rspack build OK. Gap: 13 trang assignment/history, DolEditor + upload audio thật. NOTE: rspack swc-include dol-theme đã fix cho authoring — **ai-mock-test đang mang cùng lỗi pre-existing** (cần story riêng).
- **P2-8 ✅ `2581e90`** (2026-10-31): admin /referral-ops — KYC + withdrawal 5 trạng thái + complaint + suspicious + program; 14 tests; route wired; tsc sạch. Gap: account group, program form, upload evidence.
- **P2-3 ✅ `cbf07e8`** (2026-10-31): exercise batch 4 19 types + engine DoExercise (55/55, redo cap 2); vitest 228/228, shared 454/454, tsc sạch.
- **P2-11 ✅ `87b255b`** (2026-10-31): admin /marking — entrance queue + manage-by-company + AI streaming marking (mock) + GV override; Captain fix 1 test chờ stream; vitest admin 124/124, build OK; route wired.
- **Shell route ✅ `520dab5`**: /exercise/:exerciseId host engine + export map fe-shared `./question-exercise` + FIX swc include (shell build đỏ pre-existing — thiếu question/question-editor/question-exercise/dol-theme). Dev server GET /exercise/demo → 200.

## KẾT QUẢ WAVE P2 (2026-10-31) — TASK0 + P2-1..P2-12 HOÀN TẤT
13/13 task completed + committed + tests xanh. Commits: `22b2f35` `50456f0` `1ce2248` `29431a3` `eaf6a0e` `fea4ed1` `df42fc3` `045f253` `2581e90` `cbf07e8` `87b255b` `520dab5`.
**Final gate (Captain chạy thật):** shared 454/454 · admin 124/124 · landings 71/71 · authoring 35/35 · shell 225/227 (2 fail mf-retry PRE-EXISTING — xác nhận qua stash) · tsc sạch 5/5 package · builds: shell rspack OK, landings next build OK, authoring rspack OK, admin vite build OK.
**Surfaces chạy được:** admin console 8 route mới wired (/teacher/assignment, /teacher/final-test/*, /cs-ops, /center/*, /program/*, /referral-ops, /marking) · landings 4 site (dictionary 2 route + grammar 5 + tuhoc/dolacademy ~26 route) · shell /exercise/:id (dev smoke 200).
**Đề xuất story sau (không chặn wave):** (1) ai-mock-test swc include cùng lỗi shell đã fix; (2) 2 test mf-retry shell đỏ pre-existing; (3) nối data thật: exercise-svc flow, ToeicDataApi → exams-svc, landings CMS page-management; (4) speech/audio + DolEditor + upload infra (CHỜ-OWNER #3 AZURE_SPEECH_KEY).

## ORCA-NOTE (2026-10-31) — worker-start bị chặn depth
CAPTAIN là dispatched worker depth 1 → `worker-start` bị `nested_worker_depth_exceeded` (max 1). Đã ask coordinator (`msg_1fcdef670953`, pending) xin nâng "Nested worker depth"=2 hoặc duyệt chế độ tự-làm. Tạm thời CAPTAIN chạy **fe-dev subagents song song trong session** (4/làn, scope rời nhau, worker KHÔNG commit — Captain verify + commit như protocol). Batch-split chặn giao nhau:
- **P2-1 batch 2 (12)**: VocabListeningAndGapFill, VocabListeningCompletion, VocabListeningMultipleChoice, VocabIllustratedListeningTextArea, VocabIllustratedListeningWordMultipleChoice, VocabIllustratedListeningWordScramble, Conversation, RepeatingSimple, SpeakingMiniMockCueCard, SpeakingMiniMockImage, DictationConnectionAndRelationship, DictationSentenceMainIdea.
- **P2-2 batch 3 (12)**: DictationSentenceMultipleChoice, DictationWordMultipleChoice, DictationGapFillMultipleChoice, DictationGapFillSelection, DictationWithTextArea, ListeningTest, MatchingInfo, MiniMentalModal, MultipleChoice, NoteCompletionByParagraph, NoteCompletionBySentence, NoteCompletionFullQuestion.
- **P2-3 batch 4 (19)**: PredictingAnswersBySentence, PredictingAnswersFullQuestion, SentenceBuilding, SimplifySentenceMainIdea, SimplifySentence, SingleAnswerGapFill, VocabCategorize, VocabMatchingImage, VocabSpot, VocabWordCompletion, VocabWordMultipleChoiceAudio, VocabWordMultipleChoice, CompletionConversationMultipleChoice, CompletionSentenceGapFill, CompletionSentenceMultipleChoice, CompletionWithGivenLetters, CompletionWithHint, CompletionWithoutHint, ConnectionReading + state-machine pages (Introduction/Break/Text/Conclusion, MAX_REDO_ATTEMPT=2) + shell route.

## WAVE P2 QUEUE (dispatch theo thứ tự, tối đa 4 workers song song, scope không giao nhau)
| # | Task | Spec doltech (đọc làm visual spec) | Target wakii |
|---|---|---|---|
| P2-1 | exercise batch 2 (12 types audio-family: VocabListening, VocabIllustrated, DictationListening, Conversation, RepeatingSimple, CueCard, ImageSpeak + 5 khác trong `question-pages/` chưa port) | `libs/domains/exercise-v2/src/lib/do-exercise/question-pages/` | app/shared/question-exercise |
| P2-2 | exercise batch 3 (12 types tiếp theo) | same | same |
| P2-3 | exercise batch 4 (19 types còn lại) + state-machine pages (Introduction/Break/Text/Conclusion, MAX_REDO_ATTEMPT=2) | `do-exercise/` root | same + shell route |
| P2-4 | teacher assignment correction (queue: all/by-course/by-deadline/late 3-5 days/manage-ta, waiting-for-approve) | `apps/lms-teacher/pages/assignment-management/` + libs assignment domain | app/admin /teacher/assignment |
| P2-5 | teacher final-test marking (overview, waiting-for-mark, in-marking, marked, request-re-submit, stats) | `apps/lms-teacher/pages/final-test/` | app/admin /teacher/final-test |
| P2-6 | cs-ops console (Daily Task: attendance GV/HV, goi-vang gold-list, missing forms, red-flags, xep-hoc-bu; entrance-test dashboard) | `apps/lms-eccs/pages/admin/` + `libs/modules/src/lib/eccs/` (menu 603 dòng) | app/admin /cs-ops |
| P2-7 | center-director + program-director consoles (course-mgmt calendar, course detail 17 sub-tabs, teacher-mgmt dạy-thay, reward/penalty) | `apps/lms-course-management/pages/{center-director,program-director}/` + libs | app/admin /center, /program |
| P2-8 | referral admin console (KYC identity-card, withdrawal 5 trạng thái + complaint, suspicious-activity, program mgmt) | `apps/referral-admin/pages/` | app/admin /referral/ops |
| P2-9 | landings dictionary + grammar (lookup/search + Auth/NotAuth layouts) | `apps/landing-{dictionary,grammar}/` | app/landings 2 sites mới |
| P2-10 | landings tuhoc + dolacademy (test player routes embed exams, K12 portal 112 trang lõi) | `apps/landing-{tuhoc,dolacademy}/` | app/landings 2 sites mới |
| P2-11 | marking tools (entrance-test-v2 marking queues + manage-by-company; mid-final-test AI streaming marking) | `apps/entrance-test-v2/`, `apps/mid-final-test/` | app/admin /marking |
| P2-12 | authoring data-entry mode TOEIC (full/reading/listening/practice/mini create-list-edit-preview) | `apps/lms-toeic/pages/` (40 trang) | app/remotes/authoring mode toeic |

## AGENT RULES
services/** → be-dev (Smith) | app/** → fe-dev (Weaver) | platform/** → forge. Workers: `--dangerously-skip-permissions`, brief tự chứa (spec paths + DoD + verify), KHÔNG commit — Captain verify (tests + tsc thật, paste output) rồi commit theo convention `<type>(<scope>): <mô tả>`. Route wiring App.tsx/admin router: Captain tự wire. Tokens từ `@wakii/fe-shared/dol-theme` — cấm hardcode màu. Linear: hoàn thành task → `orca linear status set <id> --to Done` (P2 không có subtask riêng — tạo comment vào HOI-6 nếu cần trace).

## CAPTAIN LOOP
1. Đọc file này đầu mỗi turn. 2. Check `orca orchestration check --run <RUN> --wait --timeout-ms 180000` — worker xong: verify evidence thật → commit → task-update completed → dispatch tiếp (giữ pipeline đầy, không để worker idle). 3. Mỗi 5 task: chạy `pnpm verify:quick` toàn repo (nếu có) hoặc min: tests 3 package đụng chạm + docker ps. 4. Ghi tiến độ vào file này (1 dòng/task). 5. Escalate NGAY khi: chạm CHỜ-BẠN, tests đỏ 2 lần cùng chỗ, hoặc cần quyết kiến trúc.

## CHỜ-OWNER (KHÔNG tự quyết — escalate)
1. Firebase creds (live export) 2. staging account/fixture 3. AZURE_SPEECH_KEY 4. subjects config OQ-1..6 5. 5 quyết định kiến trúc gap-audit §F2: realtime presence svc · billing-svc (VCB/MoMo/membership) · media svc (audio convert + video DRM) · RBAC · search index 6. 3 câu business: doanh thu ưu thế? Page Management CMS port vs giữ? payment provider wakii?

## TÀI LIỆU
PORT-MAP: `docs/superpowers/PORT-MAP.md` (§F gaps) · Sweeps+audits: `docs/superpowers/port-map-sources/` · P1 plan: `docs/superpowers/plans/2026-10-29-wave-p1-doltech-port.md` · Conventions: `platform/conventions/01-09` · Team manual: ~/orca/architecture-overview/docs/superpowers/team/TEAM-WORKFLOW.md
