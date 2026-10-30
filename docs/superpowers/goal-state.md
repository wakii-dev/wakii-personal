# Goal State — Wakii Program (coordinator đọc ĐẦU MỌI turn)

## Đích hiện tại
S1 greenfield HOÀN TẤT (2026-10-30): ai-mock-test + ai-grading + report-svc + pdf-svc + load-test — 100% trên rail mới. Run `run_66650654dae2` (VU-67) đã đóng: 7/7 tasks completed, evidence verify độc lập PASS, terminals released, worktrees dọn sạch.

## Tasks VU-67 — tất cả DONE + merged vào main
| Task | Commit trên main | Verify độc lập (captain tự chạy) |
|---|---|---|
| T5 pdf-svc skeleton | 76c3221 (merge 32f54af) | `pnpm --filter pdf-svc test` 13/13 PASS |
| T6 k6 load-test baseline | 313d4b0 (merge 510b8bc) | files `scripts/load/s1-baseline.k6.js` + `docs/runbooks/s1-baseline.md` tồn tại, cấu trúc k6 chuẩn |
| T7 ai-mock-test UI (spin 2) | 9f68a8a (merge fdfa694) | typecheck sạch + vitest 10/10 + rspack build xanh |
| T8 auth-svc Firebase export | 016a237 (merge 58ab286) | auth-svc test 27 PASS + `typecheck:scripts` exit 0 |
| T11 verify-quick + pre-push | 9f9dfbe (merge 76d3fec) | `pnpm verify:quick` 9/9 PASS |
| k12 characterization (doltech) | be8867cb @ doltech repo | commit có thật trên nhánh wakii-dev/feat/slice-0.5-characterization-bootstrap |
| P0 gate fix (lockfile) | 0b6d11d | root pnpm-lock sync firebase-admin importer; `pnpm install --frozen-lockfile` exit 0 |

## Quyết định supersede (audit trail)
- `s1-ai-mock-full` (e5257fe, task_337811493adc) là implement TRÙNG feature T7 (double-dispatch). T7 bản spin-2 đã merge + verify xanh trên main → bản full bị thay thế, KHÔNG merge (merge sẽ conflict 2 bản cùng feature). Branch ref `s1-ai-mock-full` GIỮ LẠI để tham khảo; worktree đã xoá. Muốn dùng: soi diff e5257fe vs main.
- Worktree đã dọn: s1-ai-mock-full, s05-k12-types, auto-captain-heartbeat-run-1 (đều clean, 2 branch đầu trỏ commit đã có trong main history → xoá branch).

## Gate tìm được khi verify (đã fix)
Root pnpm-lock thiếu firebase-admin cho importer services/auth-svc (T8 chỉ cập nhật standalone lockfile) → `pnpm install --frozen-lockfile` fail toàn workspace, verify:quick fail remote-ai-mock-test typecheck. Fix commit 0b6d11d.

## Bước tiếp theo (cho coordinator kế tiếp)
1. S2 auth migration — rehearsal dry-run ĐÃ XONG (2026-10-30, task_a4df16424c67): import-firebase.ts + fixture 5 user synthetic, PASS (INSERT 5 → DoD count=10 → idempotent UPDATE 5 → cleanup về 5 seed; evidence `docs/superpowers/evidence/s2-firebase-import-dry-run.txt`, README `services/auth-svc/scripts/README.md`). LIVE export vẫn CHỜ-BẠN #2 — khi có service account JSON chỉ cần chạy `export-firebase.ts` rồi import lại (pipeline không đổi).
2. S3 exams-svc (đề thi hiện là fixture FE-side trong ai-mock-test)
3. media-svc (audioRef hiện là quy ước rec-local-* chưa có upload thật)
4. AZURE_SPEECH_KEY để speech-token chạy token thật

## CHỜ-BẠN (không chặn — chỉ mở khóa thêm)
1. staging URL + test account → golden-master characterization
2. secret rotation (console access)
3. budget thật (finance)
4. BE repo access (scoring engine port)
5. ADR review (6 auto-defaults)

## Wake mechanism
Primary: check --wait --types worker_done,escalation,question (background task)
Backup: user message
