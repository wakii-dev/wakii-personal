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
