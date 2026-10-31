# Gap Audit 1 — libs/ features coverage (2026-10-29)
> Explore agent. 27 gaps + plumbing list. Business-critical items marked ⚠️.

## GAP LIST (features in libs/ NOT in port map)

### Test/content verticals
1. **IELTS test vertical (BIGGEST GAP)** ⚠️ — full stack: question/result renderers (`libs/domains/ielts-test/src/ui/results/*` — Matching Heading, Flow Chart, Diagram Label... reused by final-test/toeic reading), full-test authoring (`libs/modules/src/lib/ielts-full-test` + marketer + data-entry), sample authoring + student preview (`ielts-sample`, `ielts-sample-student`), IELTS landing (`ielts/landing`), knowledge landing (`landing-ielts-knownledge`), blog CMS (`ie-blog-landing-management`) → wakii: test-engine remote + /admin/ielts + landing routes
2. GMAT & GRE blog/section CMS (`online-test-v2/admin/{gmat,gre}` — no renderers) → content CMS + admin routes
3. K10/K12/G12/HSA grade landings + authoring (`libs/modules/src/lib/{k10,k12,g12,hsa}` landing/marketer/data-entry/edit-seo; authored online-test-v2) → landing remotes + grade content svc
19. Books admin + SEO (`{book,book-preview,book-seo-page}`, sat-book-collection) → content CMS
20. Marketer/blog CMS family (blogs-management with **Linear sync**, admin-blog-management, makerter-grammar/vocab-blog, sharing-experience, marketer-dol-english(+junior-registration), marketer-dolacademy, blog-landing(-detail), sample-landing) → content-ops svc
21. SEO templates + URL management (`libs/modules/src/lib/seo`, `url-management` /admin/ielts/url-management) → SEO metadata svc (SEPARATE from dolvn-redirect)
10. Daily-learning authoring (riddles, vocabs, stories, news — no student consumer found; verify) → content CMS
11. Dol info/news-site CMS (`dol-info-management`: news, news-article, student-story, linear) → content svc
18. Dictionary EN→VI management CMS (`dictionary-en-to-vi` + Excel import; distinct from public landing) → dictionary admin svc

### Student-facing
4. Landing account area: profile, **premium-user, gift-code, reward-info** ⚠️ monetization (`libs/modules/src/lib/account`, my-rewards, rewards) → account route + rewards svc
5. Global site search (`libs/modules/src/lib/search`, /static/search on tuhoc+dolacademy) → search svc + route
13. Practice-test/practice-skills mode (`practice-test` do-test + explanations, `practice-skills`, `practice-test-landing` + management) → practice mode in runner remote
25. Offline-course student breadth (`libs/features/offline-course/student`: attendance, ai-mock entry, rolling-overview, do-sample, toeic-assignment, online-test-result) → offline-course student remote
26. Student history pages (`student-do-test-history`, `dictation-history` w/ audio/video detail) → dashboard scope

### Ops/admin
6. Impersonation (ImpersonatePage via getUserAndHsContact; + engineer UserList) → admin-only route + audit-logged svc
7. Teacher ops/HR (`teacher-management`: penalty, reward, progress-mgmt, course-review — distinct from workspace) → admin console module
8. Memories photo approval workflow (pending/approved/rejected by-course; teacher + eccs + course-mgmt) → EC console + approval svc
9. Material progress/preview (`material-progress, material-preview, course-data-entry`) → course svc submodule
12. Reading statistics (`reading/src/shared/apis`: course-reading-statistic, student-course-blog) → analytics endpoint
22. Marketing staff console (`apps/marketing/pages/admin` + `libs/modules/src/lib/marketing`) → admin shell routes
23. Regional admin deployments (admin-china/global clones) → multi-region config

### AI/speech/infra ⚠️
14. **Speech/pronunciation stack** — voice-recognition (Gemini transcribeSpeechV2/V3 qua speechAnalyzer, withPronunciationAssessment[Public], speech-correction, audio device picker), **useScriptedPCMWebSocketStream (websocket DUY NHẤT trong repo)**, audio-visualizer (waveform/split-channel/speech). Consumers: vocab pronunciation modals (Trial/Public), dictation shadowing, vocab progress, exercise-v2 speaking trial → speech svc + shared audio remote
15. **Collaboration presence/edit-locking** — useUserResourceCollaborationTracking over **Firebase RTDB** (FireBaseRealTimeDBManager; "who is editing" + row locks in ECCS học-bù tables, course-app-sheet ModalDoTask) → cần realtime presence svc (wakii không có Firebase) ⚠️ port-blocking decision
16. Embedded exercises in blog/editor (editor-save-data Slate plugins: gap-fill+hint, quiz, MC, short-answer; useBlogEditorExercisePlugins) → blog-editor plugin pack
17. AI paraphrasing tool (`paraphrasing`: AIButton + ExplanationCard, used in AnswerKeyItem + ListeningExplanationEditor) → AI svc + editor toolbar
24. Assignment / AI-assignment system (`libs/domains/assignment` data-entry/review-attempt/teacher + `ai-assignment` student/teacher + modules/assignment) — teacher assigns → student submits → teacher reviews. VERIFY overlap với "teacher workspace" bucket
27. **Firebase footprint** ⚠️ — RTDB manager in 46 files (presence + realtime page-section data) + auth token manager. Port-blocking infra decision: replace với wakii realtime svc. No FCM/push found.

## NOT features (plumbing — không cần port riêng)
ai/ (generic AIButton), dynamic/ (SoundWave re-exports, NoSSR Lottie), standard/ (form controls), course-data-entry/ (entrance UI — covered), blog/ (api helpers), question-data-model, rule-engine (pre-submit events), located-passage/text-area-highlight/step-header/section-list/table-custome-view (UI parts), word-checker (dictation part), document-history/api (revision API), ai/cognitive-mapping, view-* (result parts — covered), libs/core s3/zip/cache/encrypt/sentry/routing, StudentMessageForm, full-test/test-list/test-detail/test-section* (covered by online-test-v2/TOEIC).
