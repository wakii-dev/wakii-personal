# PORT-MAP — Every doltech feature → wakii target (AUTHORITATIVE)

> **MANDATE (user, 2026-10-29):** "mọi tính năng của doltech đều phải map vào wakii" + "UI/UX phải giống như doltech".
> Wakii = doltech rebuilt. No feature loss, no redesign. Doltech source code IS the visual/behavior spec.
> Detail sources: `docs/superpowers/port-map-sources/sweep-{1..5}-*.md` (generated from doltech repo 2026-10-29).

## A. Mapping rules
1. **Visual parity = token port**: doltech design tokens (sweep-5) → wakii theme package on @wakii/ui-kit. NOT an antd import.
2. **Behavior parity = state-machine port**: identical Introduction → Question → Submit → Result flows, timer semantics, autosave, resume.
3. Every port cites its doltech source paths; worker reads those files as spec before writing wakii code.
4. Thin-app pattern preserved: doltech apps that are config over shared libs map to wakii configs (verticals) over shared remotes.

## B. 35 apps → wakii targets (status: ✅ done · 🔨 partial · ❌ todo)

### Exam core (shared engine)

#### §B1a. online-test-v2 breakdown (verified 2026-10-29 — 678 page files, 50+ admin sections)
NOT a student app — it is the content/marketer authoring back-office for ALL online-test + marketing content:
- Test content: sat (one-type math/verbal, full-test, mini, single, global, book-collection), ielts (full-test), toeic, reading/listening-test-sections, tests, gmat, gre, view-explanation (× admin-china + admin-global regional variants)
- Skills content: dictations (+listing/urls), dictionary-management (+en-to-vi, listing, preview), maketer-grammar, maketer-vocab, speaking-sample, writing-sample, daily-learning
- Blogs/SEO: blogs (dol-linear, student-story, dol-news, typical-event, linear-listing, linear-all-urls), seo, news-site, sharing-experience, home seo-info, home-page-preview
- K12: k10, g12, hsa, k12, dolacademy, book, sat-book-collection
- Ops: accounts, impersonate, playground (blog-editor, segment)
- wakii mapping: test/skill content → app/remotes/authoring data-entry modes; blogs/SEO/K12 marketing content → content-svc + app/admin content modes; regional variants → locale/locale config on the same modes.

| # | doltech app | wakii target | Status |
|---|---|---|---|
| 1 | entrance-test-student | app/shell `/test/*` (state machine + renderers) | 🔨 runner TODO |
| 2 | entrance-test-junior-student | same engine, cambridge vertical | ❌ |
| 3 | entrance-test-toeic-student | same engine, toeic vertical (Part 1–7 grid) | ❌ |
| 4 | entrance-test-sat-student | same engine, sat vertical (module/section tests) | ❌ |
| 5 | entrance-test-v2 | app/admin marking queues (marker/admin app!) | ❌ |
| 6 | final-test-student | app/shell `/test/*` final variant + `/sheet/*` kiosk | ❌ |
| 7 | final-test-toeic-student | sheet variant toeic | ❌ |
| 8 | final-test-sat-student | sheet variant sat | ❌ |
| 9 | mid-final-test | app/admin AI-streaming marking tool | ❌ |
| 10 | online-test (dead/empty) | — (nothing to port) | ⬜ skip |
| 11 | online-test-v2 | content/marketer authoring back-office → app/remotes/authoring extensions + app/admin (see §B1a) | ❌ **678 trang — surface lớn** |
| 12 | course-exercise-v2 | exercise state machine (55 interactive types) → app/shared/question + shell routes | 🔨 (12 MC renderers done; 55 exercise types todo) |

**Shared exam systems** (from sweep-1):
| System | doltech source | wakii target | Status |
|---|---|---|---|
| Question renderers (30 types) | `libs/modules/src/lib/student-do-test-questions/` + `TestQuestionV2/` | app/shared/question | ✅ 12/30 (1:1) — remaining 18 ❌ |
| Renderer registry | `student-do-test/components/TestContent.tsx` | app/shared/question registry | ✅ |
| Exam runner UI | `libs/modules/src/lib/student-do-test/` (timer/palette/2-pane/nav/modals/autosave) | app/shell ExamPage | ❌ **P0** |
| Result screens | `libs/modules/src/lib/student-test-result/` | app/shell result view | ❌ **P0** |
| Scoring ielts-band | exams-svc ONE scorer | services/exams-svc | ✅ verbatim |
| Session WS/autosave | exam-session-svc Go | services/exam-session-svc | ✅ |
| Authoring wizard | online-test-figma authoring | app/remotes/authoring | ✅ chrome 1:1 |
| virtual-exam AI runner | `libs/ui/src/lib/virtual-exam/` | app/remotes/ai-mock-test | 🔨 thin — full runner ❌ |

### LMS
| # | doltech app | wakii target | Status |
|---|---|---|---|
| 13 | lms-student (152p) | app/shell `/my-classes/*` (dashboard + course detail + resource flows) | ❌ **P0** |
| 14 | lms-teacher (226p) | app/admin `/teacher/*` | ❌ |
| 15 | lms-eccs (235p) | app/admin `/cs-ops/*` | ❌ |
| 16 | lms-course-management (336p, CD/PD/police) | app/admin `/center/*` `/program/*` `/police/*` | ❌ |
| 17 | lms-toeic (40p authoring) | app/remotes/authoring toeic data-entry modes | ❌ |
| 18 | lms-grammar (authoring) | app/remotes/authoring grammar modes | ❌ |
| 19 | lms-mental-model (authoring) | app/remotes/authoring mental-model modes | ❌ |
| 20 | lms-ai-mock-test (authoring) | app/remotes/authoring ai-mock modes | ❌ |
| 21 | lms-v2 (175p authoring + TA) | app/remotes/authoring v2 modes + app/admin `/ta/*` | ❌ |
| — | course-app-sheet (1348 tsx shared) | app/admin shared course workspace package | ❌ (backs 14–16) |

### Landings
| # | doltech app | wakii target | Status |
|---|---|---|---|
| 22 | landing-blog | app/landings site:blog | ❌ |
| 23 | landing-blog-detail | app/landings site:blog detail | ❌ |
| 24 | landing-dictionary | app/landings site:dictionary + search API | ❌ |
| 25 | landing-dolacademy | app/landings site:dolacademy (K12) | ❌ |
| 26 | landing-tuhoc | app/landings site:tuhoc (test player routes → embed exams remote) | ❌ |
| 27 | landing-grammar | app/landings site:grammar | ❌ |
| — | Page Management CMS (content source) | services/content-svc (page/section model) | ❌ **prereq for 22–27** |

### Admin/ops/edge
| # | doltech app | wakii target | Status |
|---|---|---|---|
| 28 | marketing (ECCS console) | app/admin `/cs-ops/*` (same as 15) | ❌ |
| 29 | sale-admin | app/admin `/referral/sale/*` | ❌ |
| 30 | referral-admin | app/admin `/referral/ops/*` (KYC, withdrawals) | ❌ |
| 31 | referral-user | app/shell `/referral/*` (password portal) | ❌ |
| 32 | email-template (~150 emails) | services/notify-svc renderer | ❌ |
| 33 | qr (VietQR) | app/admin `system/qr` tool | ❌ |
| 34 | dolvn-redirect | platform/gateway nginx 301 map | ❌ (config) |
| 35 | (figma design system libs) | wakii theme token package | 🔨 **P0 prereq** |

## C. Design tokens (prereq for ALL FE ports) — sweep-5
Port into `app/shared/packages/dol-theme`: colorsV2 (#D42525 primary, neutrals, semantic, AI gradients), radius 8/12/15, Inter font, shadows zIndex1–5, breakpoints (768/1366/1920 + 320–767/768–1279/1280+/1681+), typography variant system ("Bold/16px | 24px"), LMS shell geometry (64px topbar + 264px sidebar, gray10 canvas, 1016px exam content width). Source: `libs/ui/src/lib/figma/colors-v2.ts`, `shadows.ts`, `Typography/v3/`, `Common/theme.tsx`, `Layout/PageLayout.tsx`.

## D. Wave plan (each wave = parallel workers, briefs cite doltech paths)
- **WAVE P0-A (now)**: (1) dol-theme token package; (2) exam runner UI parity (timer/palette/2-pane/nav/TimeUp/Continue modals); (3) result screen parity (score sidebar + palette + explanations); (4) LMS student dashboard shell (sider + home widgets).
- **WAVE P0-B**: (5) remaining 18 renderers; (6) entrance/final state-machine pages (Introduction/Preparation/Submitted/Expired); (7) LMS course detail sider + resource menu; (8) content-svc skeleton (Page Management model) for landings.
- **WAVE P1**: toeic Part-grid vertical; sat module/section variants; exercise-v2 interactive types (batch); lms-teacher workspace; kiosk `/sheet/*` public flows; referral portals.
- **WAVE P2**: authoring data-entry modes (toeic/grammar/mental-model/ai-mock/v2); cs-ops/center/program consoles (course-app-sheet port); email renderer; landings 6 sites; marking tools (entrance-test-v2, mid-final-test); qr + redirect config.
- Verticals as config: IELTS/TOEIC/SAT/THPT/Cambridge on one engine (already designed in contracts).

## E. Verification per port
1. Unit tests green + build green in wakii.
2. Side-by-side screenshot comparison vs doltech source page where feasible (browser).
3. Behavior checklist from sweep flow descriptions (timer direction, autosave 60s, time-up 15s auto-submit, resume modal, retake semantics).
