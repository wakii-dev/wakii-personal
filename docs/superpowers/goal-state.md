# Goal State — Wakii Program (coordinator đọc ĐẦU MỌI turn)

## Đích hiện tại
S1 greenfield: ai-mock-test + ai-grading + report-svc + pdf-svc + load-test — 100% trên rail mới.

## Tasks đang chạy (VU-67, run_66650654dae2)
| Task | ID | Worker | Worktree | Files |
|---|---|---|---|---|
| T5 pdf-svc | task_e9dc408bd | claude (manual dispatch) | s1-pdf-svc | 11+ |
| T6 load-test | task_a58e6f860 | claude (manual dispatch) | s1-load-test | 2 |
| T7 ai-mock-ui | task_6013b9fd | claude (worker-start ✅) | s1-ai-mock-ui | 0 (mới) |

## Đã hoàn thành
- VU-66: 4/4 tasks DONE + merged (report-svc, shell-route, gen-patch, kafka)
- Slice 0: exit gate ĐẠT
- Spec v1.0 + Master Plan 4.6k dòng

## Attempt ledger
(tự động ghi khi re-dispatch)

## CHỜ-BẠN (không chặn — chỉ mở khóa thêm)
1. staging URL + test account → golden-master characterization
2. secret rotation (console access)
3. budget thật (finance)
4. BE repo access (scoring engine port)
5. ADR review (6 auto-defaults)

## Wake mechanism
Primary: check --wait --types worker_done,escalation,question (background task)
Backup: user message
