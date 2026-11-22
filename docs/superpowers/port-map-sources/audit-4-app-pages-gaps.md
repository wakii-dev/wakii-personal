# Gap Audit 4 — App-internal surfaces (2026-10-29)
> Explore agent verdict: 35-app enumeration 100% accurate (36th check: `online-test` dead-empty confirmed).
> BUT map summarized away ~15% of user-facing surfaces → real coverage was ~85–90%. These items must be added to PORT-MAP.

## GAP LIST (43 items, grouped)

### Student (lms-student + landings)
1. free-trial onboarding wizard — `apps/lms-student/pages/free-trial/onboarding.tsx` → student-onboarding module
2. profile/personal-info self-serve — `.../profile/personal-info.tsx` → account/profile service
3. submit-feedback per-class form — `.../submit-feedback/[subClassKey]/[studentRegistrationKey].tsx` → feedback domain (pairs teacher feedback-mgmt)
4. playground/virtual-exam-mock — internal harness → dev-only, low pri
27. landing-tuhoc+dolacademy account center (`static/my-account|my-profile|my-rewards`) → web account center
28. `referred/[id]` referral deep-link onboarding (Google login, phone verify, GTM + CustomerIO) → referral growth funnel
29. landing-tuhoc global site search (`static/search`) → site search
30. landing-tuhoc practice micro-apps (`static/dictation|virtual-exam|full-test|practice-test|sat|toeic`) → public practice hub
31. compliance & SEO APIs (`api/data-deletion` FB/GDPR, `rss-feed`, 4 sitemaps, CMS `preview`) → platform SEO/compliance

### Teacher ops (lms-teacher)
5. logwork — teaching-hours logging (input to PAY) `pages/logwork.tsx` → teacher-ops
6. penalty-management + reward-management/course-review — salary-adjacent → teacher-ops
7. statistic/my-statistic — personal performance dashboard → teacher reporting
8. ticket-management/my-ticket — support-ticket center → support/ticketing
9. misc ops bundle: feedback-management, note-management, memories/by-course, extra-assignment-management/manage-teacher, recover-account → teacher-ops

### ECCS / course-management ops
10. red-flags (courses, mark-cheating) `lms-eccs/pages/admin/red-flags/` → eccs risk module
11. danh-sach-goi-vang = "gold list" pending-payment/hot leads = **debt-renewal tracking** → eccs daily-task
12. daily-task sub-flows: attendance-gv/hv, email-la-lop-online, missing-form, student-request, xep-hoc-bu → eccs daily-task
13. eccs referral/user-code — EC referral-code mgmt → referral domain
14. van-hoa-dol (culture, training) — internal culture hub → internal content
15. eccs statistic + schedules → eccs reporting
16. **ec-cs-uef** — entire UEF-partner program variant (course-management ×4 views) → course-management (partner programs)
17. CD ops suite: alert-management/session-check, cs-management (check-list, goi-vang, red-flag, xep-dummy, xep-hoc-bu, note), course-trial, free-day, log-work, syllabus-preview, video-session-management, teacher-management → center-director module
18. PD teacher lifecycle: teacher-penalty/reward/progress-management, course-review → program-director module
19. **video DRM API** — `pages/api/video-cert.ts` + `video-license-key.ts` = Widevine license proxy guarding PAID video → media/DRM infra ⚠️ monetization

### entrance-test-v2 (marker/admin)
20. **manage-by-company/[company]** — all EC tools re-scoped per franchise company → multi-tenant test-manager ⚠️ FRANCHISE
21. **EC lead pipeline** — my-contact, all-contacts, ec-summarize, missing, from-old-system, overall → admission CRM ⚠️ SALES
22. engineer/test-report → internal ops
23. offline-test + junior: offline paper marking, junior manage-user-test + course-data-entry → entrance-test domain

### lms-v2 (authoring + TA)
24. admin/syllabus (all/detail/shared-resources) → authoring platform
25. admin/sat-auto/question-bank + admin/virtual-exam — auto test generation + AI exam authoring → authoring platform
26. ta/assignment/ta-management — TA workforce assignment → ta module

### Referral (money flows)
32. referral-admin payout ops: withdrawal-request/{pending,transferred,completed,complaint,payment-account-invalid} → referral payments
33. KYC + fraud: identity-card approve/reject/waiting, suspicious-activity by-ec/by-user, program/, KOL/teacher approval queues → trust & safety
34. referral-user full app: login-by-code, sign-up, retrieve-password, onboarding, redemption → referral end-user app
40. sale-admin user-code assigned.tsx → referral admin

### Content/marketing
36. online-test-v2 CMS breadth: blog-management, news-site, home-page-preview, dictionary-management(-en-to-vi), book, sat-book-collection, daily-learning, sharing-experience, speaking/writing-sample, admin/seo/redirect → content platform
37. regional ops: admin-china/, admin-global/, admin/sat-global, sat-mini-global (role-gated) → multi-region content ops
39. lms-grammar marketer CMS (home/author/theory/exercise/gioi-thieu) → content authoring

### Notification / AI grading
41. email templates: referral (otp/user-account/user-code/withdrawal) + student-request → notification templates
42. ai-correction flow (lms-v2 + lms-teacher `assignment/ai-correction/[correctionId]`) → assignment grading

### Cross-cutting shell
38. mid-final-test tatm/ + eccs/ + engineer marking → mid-final-test app
43. Global `_app.tsx` shell: withGlobalModal(+Portal) + DolSystemDesignThemeProvider; landings add withPixelTracking + withMetaPixelTracking (**TikTok/Meta ads attribution**) → shared app-shell + analytics wrapper ⚠️ PAID ACQUISITION

## Business signals (feed business assessment)
- Franchise: manage-by-company = multi-tenant per company ⚠️
- Sales CRM: EC contacts/leads/legacy-import ⚠️
- Revenue ops: gold-list debt/renewal ⚠️
- Paid video DRM (Widevine) ⚠️
- Paid ads attribution (TikTok/Meta pixels) + CustomerIO lifecycle ⚠️
