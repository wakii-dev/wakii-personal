# Goal State — Wakii Program (Captain reads FIRST every turn)

## ĐÍCH
Wakii :8080 có full student flow: login → chọn đề → làm bài → nộp → xem kết quả. Auth migration completed.

## TRẠNG THÁI
✅ S0 + S0.5 (partial) + S1 hoàn thành (17 containers, verify 9/9)
✅ WAVE 1 DONE (2026-10-31): S3a-T1 merged 7e4d0b9 (layout brief + registry) · S2-T1 merged (scrypt + sessions iss=wakii-auth + import v2, verify live :8080 — legacy 200, v1 login/refresh/reuse-detect OK)
🔄 WAVE 2 đang chạy: S3a-T2 renderers (merged 056276f, 82/82) + T2b parity pass (task_9b131fcf82a5) · S2-T3 bridge (ctx_3ff183871758)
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
