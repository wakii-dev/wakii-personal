# Goal State — Wakii Program (coordinator đọc ĐẦU MỌI turn)

## Đích hiện tại
Run `run_fff2b3fa7003` — "Complete S1-S2: question lib + exam engine + auth + student flow" (goal: student flow chạy trên localhost:8080 — login → làm bài → nộp → xem kết quả; docker 15+; question lib ported; auth dry-run xong).

## Run run_fff2b3fa7003 — 5 tasks
| Task | ID | Trạng thái |
|---|---|---|
| T1 question lib port | task_7b1abe4cbf0c | ✅ DONE + merged (4cf08a4): `app/shared/question/` 10 semantics zod + legacy-map 281 keys, fe-shared 50/50, shell 55/55 no-regression |
| T2 docker stack | task_249962fba67d | ✅ DONE + verified: 16/16 containers; captain fix thêm report-svc PORT drift (f72d202 — deadlock compose đã xử lý) |
| T3 exams-svc bootstrap | task_ecc3db1cc766 | 🔄 DISPATCHED (ctx_d0c989e520cd, worktree t3-exams) — deps T1 xong; captain brief: port 3004, 3 endpoints (forms/attempts submit+status), memory repo, nginx /api/exams/* |
| T4 student flow UI shell | task_c5a96a6dd197 | ⏳ ready — chờ T3 (deps) |
| T5 auth migration dry run | task_a4df16424c67 | ✅ DONE + merged (76ceda7): fixture rehearsal PASS (INSERT 5 → count 10 → idempotent UPDATE 5 → cleanup), live export CHỜ-BẠN #2 |

## Platform state (verify 2026-10-30 ~15:30)
- Docker 16/16 all healthy; gateway routes /api/report-svc/readyz + /api/grading/readyz + /readyz = 200
- Login alice@demo.local → token 272 chars → GET /api/tasks 200 ✓ (không token = 401 đúng design)
- f72d202: report-svc PORT 3002 restore + ai-grading healthcheck (regression 1547cc6 làm healthcheck chết vĩnh viễn + deadlock up -d)
- .env: đã thêm PDF_SVC_DB_PASSWORD (không commit — .env không vào git)

## VU-67 (run_66650654dae2) — ĐÃ ĐÓNG 2026-10-30
7/7 tasks done + merged, evidence verify độc lập, audit trên Linear VU-67 (Done). Chi tiết trong git log + Linear comment. Supersede: s1-ai-mock-full (e5257fe) giữ branch ref, không merge (trùng T7).

## Bước tiếp theo (cho coordinator kế tiếp)
1. T4 (student flow UI shell /exam/:id) — dispatch khi T3 xong (deps)
2. S2 live Firebase export — CHỜ-BẠN #2 (service account JSON); pipeline import đã verify
3. media-svc (audioRef rec-local-* chưa có upload thật) · AZURE_SPEECH_KEY
4. Renderer registry (S3a-T2) cho @wakii/question (T1 note để lại)

## CHỜ-BẠN (không chặn — chỉ mở khóa thêm)
1. staging URL + test account → golden-master characterization
2. secret rotation (console access) — Firebase service account JSON cho live export
3. budget thật (finance)
4. BE repo access (scoring engine port)
5. ADR review (6 auto-defaults)

## Wake mechanism
Primary: check --wait --types worker_done,escalation,question (background task)
Backup: user message
