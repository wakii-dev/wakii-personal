# Goal State — Wakii Program (coordinator đọc ĐẦU MỌI turn)

## Đích hiện tại
✅ HOÀN TẤT (2026-10-30): Run `run_fff2b3fa7003` — 5/5 tasks DONE + merged + verified. Student flow chạy trên localhost:8080 (login → /exam/form-ielts-mock-001 → nộp 202 → scored). Platform: 17/17 containers, verify:quick 9/9 PASS.

## Run run_fff2b3fa7003 — ĐÃ ĐÓNG
| Task | Merge | Verify độc lập (captain) |
|---|---|---|
| T1 question lib | 4cf08a4 | fe-shared 50/50 (10 semantics zod + legacy-map 281 keys), shell 55/55 no-regression |
| T2 docker stack | (runtime) | 16 containers; + captain fix f72d202 report-svc PORT drift (healthcheck chết + deadlock up -d từ 1547cc6) |
| T5 auth dry run | 76ceda7 | fixture rehearsal PASS: INSERT 5 → count 10 → idempotent UPDATE 5 → cleanup; live export CHỜ-BẠN #2 |
| T3 exams-svc | 64c27a6 | 13/13 tests; curl thật: form 200 → submit 202 → replay-same-key 202 / diff-key 409 → poll pending→partial→scored 1/5; fixed nginx.conf missing-braces regression (crash-loop nguy hiểm); gitleaks allowlist fixture (b1545bf) |
| T4 student UI | a0f450d | shell 62/62 (7 test flow mới) + build PASS; compose shell rebuild — bundle :8080 có exam-api (grep mockAttemptId ✓) |

## Platform state (final verify 2026-10-30 ~17:30)
- docker ps: 17 containers (15+ ✓) — thêm exams-svc
- Login alice@demo.local → GET /api/tasks 200 ✓ (không token = 401 đúng design)
- app/shared/question/: schema.ts + legacy-map.ts + specs ✓
- Student flow API e2e qua :8080: login → form 200 → submit 202 → scored 1/5 ✓
- Shell :8080 đã rebuild (T4) — UI student flow /exam/:id live
- exams-svc port 3004 (4-places rule: conventions/05 + .env.example + compose + CI) · nginx /api/exams/*

## VU-67 (run_66650654dae2) — ĐÃ ĐÓNG 2026-10-30
7/7 tasks done + merged, audit trên Linear VU-67 (Done). Supersede: s1-ai-mock-full (e5257fe) giữ branch ref.

## Bước tiếp theo (cho coordinator kế tiếp)
1. S3a exams thật: renderer registry (S3a-T2), POST /attempts (flow thật thay mockAttemptId), Kafka grading seam (T3 note)
2. S2 live Firebase export — CHỜ-BẠN #2 (service account JSON); import pipeline đã verify
3. media-svc (audioRef rec-local-*) · AZURE_SPEECH_KEY
4. 2 auto-default gate: gateway KHÔNG có healthcheck (by design FI-75); form data mirror schema structurally (Dockerfile build-context — T3 note)

## CHỜ-BẠN (không chặn — chỉ mở khóa thêm)
1. staging URL + test account → golden-master characterization (S3a-T1 Step 3:
   `prepareDataForSubmit` byte-for-byte chưa wire — fixture S0.5 chưa capture;
   substitute T1 v1 = coverage lock 281/281 keys→semantics, xem app/shared/question/README.md)
2. secret rotation (console access) — Firebase service account JSON cho live export
3. budget thật (finance)
4. BE repo access (scoring engine port)
5. ADR review (6 auto-defaults)

## Wake mechanism
Primary: check --wait --types worker_done,escalation,question (background task)
Backup: user message
