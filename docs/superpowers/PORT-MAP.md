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
| Question renderers (30 types) | `libs/modules/src/lib/student-do-test-questions/` + `TestQuestionV2/` | app/shared/question | ✅ **30/30 runtime types (12/2026-10-29 + 5 new + 13 dedupe-verified)** |
| Renderer registry | `student-do-test/components/TestContent.tsx` | app/shared/question registry | ✅ |
| RBAC roles/auth-v2 (guard engine, thuần TS) | `libs/core/src/lib/roles/RoleEnum.ts` + `roles/index.ts` + `auth/withAuth.tsx` (HOI-98) | app/shared/auth-client/src/rbac | ✅ 26 role / 21 priority / 13 app matrix + resolveRouteAccess — 505 test xanh (2026-11-22, roles[0] switch-role đúng nhánh withAuth). LƯU Ý: plan-B/C cross-app resolve + redirect different-app (roles/index.ts:129-156) CHƯA port — consumer tự navigate |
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

## F. GAP AUDIT (2026-10-29, 4 audit agents) — bổ sung vào map
> Chi tiết: `port-map-sources/audit-{1..4}-*.md`. Kết luận: 35-app enumeration 100% chính xác,
> nhưng các audits phát hiện thêm ~15% surfaces bị summarize mất + 9 cụm gap hạ tầng.

### F1. Feature gaps (thêm vào §B)
| Gap | Nguồn | Target wakii |
|---|---|---|
| IELTS test vertical riêng (results renderers, full-test/sample authoring, IELTS + knowledge landing, ie-blog CMS) — gap LỚN NHẤT | `libs/domains/ielts-test`, `libs/modules/src/lib/ielts-*` | exams remote + /admin/ielts + landing routes |
| g12 (~25 types) + hsa math (6) + k10 (28 answer-modes) | `libs/modules/src/lib/{g12,hsa,k10}` | app/shared/question verticals THPT/K12 |
| ai-mock-test domain (distinct virtual-exam: WritingTask1/2, SpeakingPart1-3 + AI result) | `libs/domains/ai-mock-test` | remotes/ai-mock-test (build full) |
| Student: free-trial onboarding, profile, per-class feedback form, test/dictation history | lms-student pages | shell /my-classes sub-routes |
| Teacher ops suite: logwork (pay input), penalty/reward, my-statistic, tickets, recover-account | lms-teacher pages | admin /teacher/* |
| ECCS: gold-list (công nợ/duy trì) ⚠️, red-flags (mark-cheating), daily-task sub-flows, van-hoa-dol, referral user-code | lms-eccs pages | admin /cs-ops/* |
| ec-cs-uef (partner program variant) ⚠️ franchise | lms-course-management | admin /cs-ops/uef |
| entrance-test-v2: manage-by-company (multi-tenant franchise) ⚠️ + EC lead pipeline (admission CRM) ⚠️ + offline/junior marking | entrance-test-v2 pages | admin /marking/* + /crm/* |
| lms-v2: syllabus admin, sat-auto generation, virtual-exam authoring, TA workforce mgmt | lms-v2 pages | authoring modes + admin /ta |
| Referral đầy đủ: payout ops (5 trạng thái + complaint), KYC, fraud, KOL/teacher approval | referral-admin | admin /referral/ops |
| Landing account: premium-user ⚠️, gift-code ⚠️, rewards, referred deep-link (GTM+CustomerIO) | account libs | shell /account + billing |
| Global site search, practice micro-apps, compliance APIs (data-deletion, rss) | search + tuhoc | landings + content-svc |
| Speech/pronunciation stack (Gemini transcribe, PCM WS — websocket duy nhất repo, audio-visualizer) | voice-recognition libs | ai-grading-svc + shared audio |
| Collaboration edit-locking + presence (RTDB, 46 files) ⚠️ block | collaboration libs | realtime presence svc (MỚI) |
| AI paraphrasing (author tool), embedded blog quizzes (Slate plugins) | paraphrasing + editor-save-data | ai-svc + blog editor |
| SEO templates + URL management (riêng dolvn-redirect) | seo libs | content-svc SEO module |
| Memory capsule approval workflow, material progress, reading statistics | memories/material/reading | course svc module |
| Books admin/SEO, news-site CMS, daily-learning, dictionary EN→VI CMS (Excel import), marketer blog CMS (Linear sync) | online-test-v2 + libs | content-svc + admin content modes |
| Impersonation (admin support tool) | impersonate | admin /system (audit-logged) |
| Global shell: withPixelTracking (Meta/TikTok attribution) ⚠️ | landing _app | analytics wrapper |

### F2. Backend gap clusters (thêm services / quyết định)
| Cụm | Bằng chứng | Hướng |
|---|---|---|
| Realtime marking collaboration (RTDB) | useOnlyOneEditRealtimeFlow, TA mark sync, marking notify | realtime presence svc MỚI (không dùng Firebase) |
| User-activity events từ BROWSER qua kafka-rest | api.urls L535-539 | outbox chuẩn wakii + activity svc |
| Billing/payments (membership, VCB gen-qr, MoMo payouts) ⚠️ tiền thật | qr BFF + referral redemption | billing-svc MỚI |
| RBAC authorization svc | api-int /authorization | mở rộng auth-svc hoặc svc riêng |
| Object-storage + upload tokens + audio convert | s3-service-v2, Cloud Run /convert | media/storage svc MỚI |
| Video DRM licensing (Shaka raw-key qua BFF) | video-license-key.ts, video-cert.ts | media svc + gateway |
| Search index (dictionary-only hiện tại) | search-transform svc | content-svc + ES/OpenSearch quyết định |
| Worker platform (course-app-sheet Google-Sheets sync-job) | env L306-308 | cron/worker trong platform |
| Course domain services (course-mgmt, syllabus, course-app-sheet) | ~70 API clients | lms-svc MỚI (khởi điểm cho P0-B course detail) |
| Speech-analyzer WS + LLM proxy | wss speech-analyzer, english-utils-worker | ai-grading-svc extension |
| AppSync M2M token store | m2mTokenUtil | wakii service-token nội bộ |
| Keep external: Hubspot, CustomerIO (→notify-svc relay), GTM/Meta pixel, Sentry, VNG/FPT CDN, Gotenberg (→pdf-svc), Zoom (data only), AWS SUBMIT_LEAD | — | gateway proxy/content-svc |
| Dead (skip): DESMOS_API_KEY, WRITING_ASSESSMENT, user-location CF; GMAT/GRE renderers (blog only) | — | — |

### F3. Corrections
- Question universe = ~200 renderers thật + 81 noise enums (281 inventory). Buckets đúng trừ: g12/hsa/k10 tách riêng; exercise-v2 56 enum vs 55 pages (verify 1 enum trước port); marking-mode wrapper cần thiết (renderers tái dùng ở marker mode); 3 bản sao TestQuestionResultV2 (ielts-test + offline-course ×2) → unify khi port result renderers.

