# Gap Audit 2 — Backend/integrations surface (2026-10-29)
> Evidence: environment.example.ts (hosts), api.config.ts (~70 API clients), api.urls.ts (endpoints).
> 37 items. GAP clusters marked ⚠️. Keep-external listed. Dead config skipped.

## Integration list (doltech → wakii home)
1. Firebase Auth (`pronun`) → auth-svc legacy bridge ✅ HAVE
2. auth-v2 (better-auth + Google OAuth) → auth-svc ✅
3. **Firebase RTDB** ⚠️ — consumers: assignment marking only-one-edit presence (useOnlyOneEditRealtimeFlow), marking-event notify, TA speaking/writing mark sync stores, collaboration tracking, final-test/toeic marking participants. exam-session-svc WS covers test-taking ONLY; marking collaboration/presence has NO home
4. **Kafka REST from BROWSERS** ⚠️ — topics `activity.data-update.user-status`, `academic-resource-interaction`, `user-activity` produced directly from browser. Wakii MUST route qua backend outbox. GAP: user-activity/activity-event domain svc
5. verify-token svc (phone OTP /otp/request /otp/verify) → auth-svc
6. user/go-user/public-user svc (profile, identities, purchases) → auth-svc profile; ⚠️ subscription/purchase fields
7. **authorization svc (RBAC: apps/activities/permissions)** ⚠️ — no wakii RBAC home named
8. activity svc (ban/unban, tracking) ⚠️ — pairs with #4
9. Page-management (+china/global variants, encrypted page payloads) → content-svc (planned)
10. Directus CMS (avatars, marking instructions, dropdowns, leaderboard imgs) → decide keep-external behind content-svc
11. GraphCMS (blog/landing server-only + asset CDN) → decide keep vs migrate content-svc
12. **search-transform svc** (dictionary /result /suggestion) ⚠️ — only dictionary indexed; decide ES/OpenSearch home
13. **s3-service-v2** (token-based direct PUT upload + zip/single downloads) ⚠️ — no wakii object-storage svc
14. **audio-service (Cloud Run /convert)** — audio transcode on speaking upload ⚠️ — candidate media-svc
15. TTS ×3 surfaces (internal /tts/api cognitive, public /public/tts/api PHONETIC + background play, VNG vcdn text-to-speech) → decide keep external vs port into ai-grading/node-svc
16. **speech-analyzer (REST + wss PCM)** — speaking scoring stream (useScriptedPCMWebSocketStream; toeic/exercise-v2/ai-mock recorders) ⚠️ — closest home ai-grading-svc
17. english-utils-worker (LLM proxy: /ai/complete, gemini-pro, entrance-test-gpt-41-nano-json) → ai-grading-svc
18. word-checker svc (dictation validation) → exams-svc/test-bank decide
19. Exam domain APIs (online-test-v2±regional, entrance-test±sat/toeic/junior, mid-final-test, sat, toeic, quiz-test, virtual-exam, ai-mock-test, exercise±v2, vocab-v2, dictation, roadmap, memories, material, marking-form, hsa, k10/k12/junior, g12) → exams-svc + exam-session-svc; ⚠️ course/offline-course-management + syllabus + course-app-sheet domains NO named home
20. **course-app-sheet + sync-job** (Google-Sheets-backed ops + scheduled worker) ⚠️ — no worker platform named
21. **membership svc** (plans/subscriptions) ⚠️ — no billing svc
22. **VCB payment svc** (bank QR gen; BFF apps/qr/pages/api/generate-qr.ts → /vcb/gen-qr; referral payouts) ⚠️ — payment svc
23. **MoMo** (referral payout account input, ModalCashRequest) — pairs with #22
24. Hubspot (DOL + UEF portals: lead forms, contacts) → keep external; notify-svc relay
25. CustomerIO (behavioral email; templates apps/email-template + final-test email pages) → notify-svc (planned)
26. AWS API Gateway student-registration (SUBMIT_LEAD from landing lien-he) → keep external or notify-svc
27. **AWS AppSync M2M token store** ⚠️ — replace with wakii internal service-token mechanism
28. CDN: VNG vcdn (private/public/preview-audio buckets) + FPT s3-sgn10 → keep external (URL mapping via useS3Download)
29. Gotenberg (/gotenberg docx→editor conversion) → pdf-svc same engine
30. **video svc (/video/v1/api) + DRM** (encrypted course videos; BFF video-license-key.ts + video-cert.ts, Shaka raw-key) ⚠️ — video/DRM licensing no home
31. Zoom (TA zoom links data-only, no API) → data port only
32. Firebase CF user-location — commented out, DEAD ignore
33. Analytics: GTM/gtag all landings + lms-student, Meta Pixel (FACEBOOK_APP_ID, withMetaPixelTracking), FB data-deletion BFF → keep external; port data-deletion compliance endpoint
34. Sentry → keep external
35. SEO machinery (sitemap/robots/rss per landing, seo-redirect svc, dolvn-redirect, checkUrl deep-exists, CMS preview.ts) → gateway/content-svc
36. Slack CI notifications → devops, not product
37. Dead config: DESMOS_API_KEY, WRITING_ASSESSMENT_API_HOSTNAME (no consumers) — skip

## GAP clusters (cần quyết định/thêm service)
A. **Realtime marking collaboration** (RTDB #3) — realtime presence svc
B. **User-activity/activity events** (#4, #8) — từ browser-kafka → backend outbox + activity svc
C. **Billing/payments** (#21, #22, #23) — membership + VCB QR + MoMo payouts
D. **RBAC authorization** (#7)
E. **Object storage + upload tokens** (#13) + **media (audio convert #14, video DRM #30, TTS #15)**
F. **Search index** (#12)
G. **Worker platform** (#20 sheets-sync; potentially email jobs)
H. **Course domain services** (#19: course-management, syllabus, course-app-sheet)
I. **Speech-analyzer WS** (#16) + **LLM proxy** (#17) — ai-grading-svc extension

## Cross-cutting notes
- Kafka từ browser = security/architectural violation wakii không tái lập — outbox chuẩn.
- RTDB là realtime surface lớn nhất chưa port (marking collaboration).
- AppSync M2M → wakii service-token nội bộ.
