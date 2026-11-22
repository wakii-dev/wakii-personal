# Evidence — S3a-T7 cutover prep (2026-10-31)

Nhiệm vụ (captain brief): hoàn thiện prep ĐƯỢC phép local + paperwork cutover —
KHÔNG chạy exam thật (R5 gate CHỜ-BẠN). DoD: tests PASS · verify:quick PASS ·
runbook Steps 1–4 hoàn chỉnh + verdict CHỜ-BẠN ghi rõ điều kiện mở · KHÔNG
isolated compose project.

---

## 1. Fix merge-mangle `exams-svc/src/server.ts` (blocker tìm thấy khi survey)

Merge S3a-T5 (`8f7b3ee`) đã splice block `AutosaveConsumer` VÀO TRONG object
literal options của `LegacyMirrorWorker` → constructor chưa đóng, brace lệch →
exams-svc KHÔNG build được từ main (CI GitHub đang disable + pre-push hook chỉ
check FE packages nên defect vào main ù lì).

- Repair: đóng options literal mirror (`dlq` + `log`), tách autosave thành
  block riêng, khôi phục 2 `void *.start().catch(...)`.
- Proof: `tsc -p tsconfig.json` clean · `pnpm --filter exams-svc test`
  **113 passed / 6 skipped** (contract test submit 202, mirror, flags,
  reconciliation, autosave).

## 2. Compose wire cutover flags (S3a T6/T7)

`platform/docker-compose.yml` exams-svc environment: 7 flag env
(`EXAMS_DUAL_WRITE/PILOT_STAGE/PILOT_STAFF/PILOT_COHORT/READ_SOURCE/LEGACY_BRIDGE_URL/_TOKEN`)
default-off. Flip = shell env lúc `up -d exams-svc` (không sửa .env) — cùng cơ
chế "1 dòng env" với rollback switch S2 (`ISSUERS`). `EXAMS_PILOT_STAGE` dùng
`${VAR:-off}` để empty-string không xuyên qua fail-fast của `loadCutoverFlags`.

## 3. Rollback drill ×3 THẬT trên stack chính :8080 (runbook §4)

Script committed: `scripts/smoke/s3a-rollback-drill.sh` (fail-closed, bấm giờ
từng phase) + stub bridge committed: `scripts/dev/stub-legacy-bridge.mjs`
(materialize từ runbook, shape ĐÚNG contract `legacy-bridge.ts` — getAttempt
trả AttemptView field `id`).

Mỗi pass: flag ON (dual-write + bridge) → recreate exams-svc → healthy →
login → create attempt → submit 202 → assert mirror đến stub +
`exams.legacy_mirror_log` → flag OFF (bridge VẪN live — đúng rollback thật) →
submit attempt 2 → assert zero mirror mới + zero DLQ `mirror_failed_after_retries`
+ reads: attempt1 phục vụ từ legacy (status `scored`, không submissionId local)
+ attempt2 fall-through local → restore default-off + regression submit.

| Pass | APPLY-ON (ms) | VERIFY-ON (ms) | APPLY-OFF (ms) | VERIFY-OFF (ms) | TOTAL (ms) | Gate <300 000ms |
|---|---|---|---|---|---|---|
| 1 | 9757 | 20663 | 9626 | 12318 | **52364** | ĐẠT |
| 2 | 9872 | 941 | 9601 | 12806 | **33220** | ĐẠT |
| 3 | 9681 | 28179 | 9645 | 12644 | **60149** | ĐẠT |

- APPLY (flip + recreate + health) ổn định ≈9.7s — rollback flag-off là
  per-message no-op + commit (`legacy-mirror.ts`), không rewind offset.
- VERIFY-ON dao động 0.9–28.2s = consumer group rebalance sau restart (window
  assert 40s đủ cho worst-case session timeout).
- DLQ baseline `mirror_failed_after_retries` = 0 trước/sau mọi pass.
- Lần chạy đầu (pre-fix) bắt 3 bug của chính drill: APPLY-OFF drop bridge URL
  (sai trạng thái rollback thật — reads không test được), stub trả `attemptId`
  thay `id` (lệch AttemptView), window 20s thiếu cho rebalance. Đã sửa + re-run.

⚠️ **Incident trong lúc drill (honest log):** `up -d exams-svc` lần ĐẦU làm
project compose re-form từ 3-file config (Documents/wakii + worktree T5) về
1-file (worktree này) → postgres recreate → 6 service phụ thuộc (auth-svc,
auth-bridge, node-svc, report-svc, pdf-svc, ai-grading-svc) Exited(1) ~1 phút.
Đã `up -d` lại đủ 6 service (image có sẵn, không rebuild) — ALL healthy,
login 200 trước khi drill chạy. Bài học: lần re-form project chỉ xảy ra 1 lần;
sau đó mọi flip chỉ đụng exams-svc.

## 4. Load-gen k6 exam-session WS (staging-only — chưa chạy 10k thật)

`scripts/load/s3a-exam-session.k6.js` — model exam-day Appendix C (VUS=10k
default, ramp ≈28 handshakes/s, draft.diff 60s/conn ≈167 msg/s), env-overridable,
thresholds: zero connect-fail/error-frame/unexpected-close · ready p95<500ms ·
ack p95<200ms · ack-rate>90% · checks>99%. TOKEN_MODE login (default) / mint
(HS256 cùng shape `cmd/loadtest` mintToken — cần JWT_SECRET, staging-only).

Smoke local (VUS=5, RAMP_HERD=5, SOAK=15s, DRAFT=2s) qua gateway :8080:

```
| WS connect→ready | p50 2ms | p95 5.4ms |
| draft.diff→ack   | p50 1ms | p95 2.5ms |
connects: 13 · connect-fails: 0 · drafts: 91 · acks: 91 (100%) ·
error frames: 0 · checks 100% — KHÔNG threshold nào crossed
```

Service-side đếm KHỚP (`docker logs exam-session-svc`): `opened=42, closed=42`
(kể cả probe curl), `flushedBatches=39, flushedEvents=91` = đúng 91 draft vào
topic `session-events`, `degradedFlushes=0`.

k6 v2.2.0 findings (cho ai chạy lại):
- `crypto.randomBytes()` trả **ArrayBuffer** → phải bọc `new Uint8Array(...)`
  (không thì attemptId = `"----"` → server 400).
- `k6/net/websockets` không tồn tại ở v2 → module là `k6/websockets`.
- API `k6/websockets` (non-blocking) **defer event qua cuối iteration** —
  readyState kẹt CONNECTING suốt sleep → KHÔNG giữ được session dài → script
  dùng `k6/ws` (blocking, socket.setTimeout/setInterval) + phát hiện handshake
  fail bằng flag callback-đã-vào (k6/ws không throw khi bị 401/400/429).
- handleSummary k6 v2 đọc values qua `data.metrics[name].values`.
- Handshake guard 10/s/IP (burst 40) là guard exam-day: load-gen phải nới
  `HANDSHAKE_RATE/HANDSHAKE_BURST` (compose env có sẵn) trước khi bấm 10k.

## 5. Runbook (docs/runbooks/s3a-cutover.md)

- §0: flip mechanism qua compose env (7 flags wired).
- §3: điều kiện mở R5 ghi tường minh (6 điều kiện + ai ký verdict).
- §4: drill tự động 1 lệnh + bảng kết quả ×3 + verdict drill CHỜ-BẠN (re-drill
  staging thật trước ngày G).
- §4b (mới): load-gen 2 harness + guard + smoke numbers + cảnh báo
  staging-only.
- §7 (mới): Open Questions subjects config — OQ-1 k10 provinces (owner), OQ-2
  g12 11-vs-13 môn (S3b-T3), OQ-3 hsa universities (marketer), OQ-4 wizard.api
  (authoring contract), OQ-5 excelImport drift (ADR), OQ-6 legacy bridge
  endpoints (ADR-0008). Schema + data đã landed ở S3b-T1
  (`contracts/exams/schemas/thpt-grade.schema.json` + 4 grade configs) —
  phần KHÔNG biết không tự chế, chờ owner.
- Mọi `[VERDICT]` của cutover thật GIỮ NGUYÊN trống (CHỜ-BẠN) — không tự điền.

## 6. DoD verification

| Check | Kết quả |
|---|---|
| `pnpm --filter exams-svc test` | 113 passed / 6 skipped (vi tính lại sau fix server.ts) |
| `tsc -p tsconfig.json` (exams-svc build) | clean |
| Drill ×3 | PASS, worst TOTAL 60.1s < 5m gate, 0 DLQ mirror-fail |
| k6 smoke | 13 connects · 91/91 acks · 0 threshold crossed |
| `go test ./...` (exam-session-svc, container golang:1.24) | `ok wakii/exam-session-svc 0.034s` — service Go KHÔNG bị đụng trong T7 (local go 1.19 build không được module 1.24 — pre-existing env, không phải do branch) |
| `pnpm verify:quick` | **10/10 PASS** (secrets gitleaks · exams-svc test · fallback typecheck shell/tasks/activity/ai-mock/admin · fe-shared · spectral · learner-events) — total 29s |
| Isolated compose project | KHÔNG — toàn bộ trên project `wakii` :8080 |
