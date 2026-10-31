# Goal State — Wakii Program (Captain reads FIRST every turn)

## ĐÍCH HIỆN TẠI (USER DIRECTIVE 2026-10-29: "mọi tính năng của doltech đều phải map vào wakii" + "UI/UX phải giống doltech")
Port TOÀN BỘ tính năng doltech vào wakii. Đã xong: exam core path (12 renderers 1:1, scorer ielts-band, session WS, authoring, dual-write). Còn thiếu: LMS student/teacher, landings (blog/dictionary/grammar/dolacademy/tuhoc), admin/ops (course-mgmt, sale, referral, eccs, marketing), AI mock test UI, multi-vertical configs. Mọi port UI bám source doltech làm visual spec.
→ Bản đồ port authoritative: `docs/superpowers/PORT-MAP.md` (sinh từ 5 sweep agents 2026-10-29).

## ĐÍCH CŨ (ĐÃ ĐẠT)
Wakii :8080 có full student flow: login → chọn đề → làm bài → nộp → xem kết quả. Auth migration completed.

## TRẠNG THÁI
✅ S0 + S0.5 (partial) + S1 hoàn thành (17 containers, verify 9/9)
✅ WAVE 1 DONE (2026-10-31): S3a-T1 merged 7e4d0b9 (layout brief + registry) · S2-T1 merged (scrypt + sessions iss=wakii-auth + import v2, verify live :8080 — legacy 200, v1 login/refresh/reuse-detect OK)
✅ WAVE 2 DONE: S3a-T2 renderers (056276f) + T2b doltech-parity (ad30f4c — 12 renderer 1:1, 123/123) · S2-T3 bridge tri-issuer (jwt-check + auth-bridge :3005)
✅ S2-T3b DONE: layer-2 dual-issuer 5 services (3379399) — v1 token → /api/tasks 200 live
✅ WAVE 3 DONE: S3a-T4 exams thật (partition + ONE scorer ielts-band verbatim doltech + outbox exam-events, 85 tests, live create→submit→scored-ish partial aiPending BY DESIGN) · S2-T4 shell login (79c1958 — auth-client memory-only + wakii_rt cookie + redux session + login UI doltech, proof 17/17 + browser)
✅ WAVE 4 DONE: S3a-T3 editor + authoring remote :4004 (216fe5d — wizard doltech parity, 195+19 tests) · S3a-T5 Go exam-session-svc (8f7b3ee — WS + Redis + autosave→session-events, live consumers joined) · S3a-T6 dual-write + reconciliation + S3b-T1 test-bank (flags DEFAULT-OFF) · S2-T5 rollback drill ×3 thật 16.4–16.6s + ISSUERS switch
✅ WAVE 5 DONE — CHƯƠNG TRÌNH HOÀN TẤT (2026-10-31): 20/20 orchestration tasks processed (18 completed + 1 record-cleanup + 1 probe-cancelled). Final verify: student flow e2e qua :8080 bằng v1 token (login → form 5 câu → submit 202 → result ielts-band perQuestion 5) + legacy login 200 + tri-issuer 200 + exam-session ready 200. Stack 22 containers all healthy. verify:quick 9/9, fe-shared 195, exams 113, shell 62, auth-svc 52, auth-client 17.
📦 Stack: 22 containers (redis, exam-session-svc :8082 Go, remote-authoring :4004, auth-bridge :3005, jwt-check 8092)
🎯 CHỜ-BẠN để đi tiếp: (1) Firebase creds — live export + exchange thật; (2) staging/real exam cycle — R5 gate cho cutover thật + exit-gate verdict; (3) AZURE_SPEECH_KEY — speech thật (session fake provider đang dùng); (4) subjects config OQ-1..6 (runbook s3a-cutover §7); (5) e2e.sh convergence cần quyết go-svc Decommission (S2-T5 note).
⚠️ OPS: Docker Desktop crash-loop 2026-10-31 — root cause swap 10.9/11GB (isolated worker stacks nhân đôi tải). Quy tắc mới: KHÔNG isolated compose project; proof trên stack chính. Engine nhạy memory — theo dõi sysctl vm.swapusage.
⭐ USER DIRECTIVE (2026-10-31): "UI/UX phải làm giống như doltech" — MỌI task UI từ giờ bám UI thật doltech (~/Documents/doltech: libs/ui/question-group, libs/modules/student-do-test-questions, libs/domains/ielts-test/questionsV2). Áp dụng: S2-T4 shell login + mọi FE sau này.

## KẾ HOẠCH 5 WAVES

### WAVE 1 — Foundation (ĐANG CHẠY)
| Task | Agent | ID | Việc |
|---|---|---|---|
| S3a-T1 | fe-dev | task_6c43ad110a11 | question schema (10 semantics) |
| S2-T1 | be-dev | task_a4a1d96fd073 | auth scrypt + sessions |

### WAVE 2 — Build (sau Wave 1)
| Task | Agent | ID | Việc |
|---|---|---|---|
| S3a-T2 | fe-dev | task_9db95c09613e | renderers (12 components) |
| S2-T3 | forge | task_e6b1cb59e5e3 | gateway dual-issuer |

### WAVE 3 — Core (sau Wave 2)
| Task | Agent | ID | Việc |
|---|---|---|---|
| S3a-T4 | be-dev | task_2d75da88d527 | exams-svc submit+scorer |
| S2-T4 | fe-dev | task_805ac111d0c | shell login |

### WAVE 4 — Resilience (sau Wave 3)
| Task | Agent | ID | Việc |
|---|---|---|---|
| S3a-T5 | be-dev | task_c9cf498a737a | exam-session Go WS |
| S3a-T6 | be-dev | task_08ce61ade7df | dual-write |
| S2-T5 | forge | task_efe381ea2a54 | rollback drill |

### WAVE 5 — Ship (sau Wave 4)
| Task | Agent | ID | Việc |
|---|---|---|---|
| S3a-T7 | forge | task_02573a4ac261 | cutover + first exam |

## AGENT RULES
services/** → be-dev | app/** → fe-dev | platform/** → forge

## CAPTAIN INSTRUCTIONS
1. Check orchestration every 3 min (sleep 180)
2. When worker completes: verify evidence, commit, merge, cleanup
3. Dispatch NEXT WAVE tasks (respect agent assignment)
4. /goal condition: full student flow + auth works on :8080

## CHỜ-OWNER
1. Staging account + fixture S0.5 → golden-master `prepareDataForSubmit` (S3a-T1 Step 3 bỏ qua — substitute: coverage lock 281/281 keys→semantics, app/shared/question/README.md)
2. Secret rotation — Firebase service account JSON (live export)
3. Budget  4. BE repo  5. ADR review
