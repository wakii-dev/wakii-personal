# Evidence — S2 auth core (§15 T1) + rehearsal pipeline (§15 T2) — 2026-10-31

Branch `s2-t1-auth` · commit `23bc5ee` (T1) + Task 2 commit (runbook + import v2 + fixture v2).

## T1 — auth-svc core

- **TDD:** scrypt.test.ts (10) — known-vector GHIM sinh từ spec Firebase (scryptSync độc lập
  trước khi viết impl), chặn param-drift (N=4096 → reject), tamper-1-char → reject, hash 16-byte
  verify được (keylen theo expected.length). RED xác nhận (module không tồn tại → assertion fail).
- sessions.test.ts (9) — JWT round-trip (`iss=wakii-auth`, TTL 900s, roles từ auth.roles,
  fallback users.roles), rotation revoke-old, reuse → revoke-all + audit refresh_fail, logout
  idempotent, audit MỌI login/refresh/fail. RED xác nhận (404 → route chưa có).
- **Unit: 46/46 PASS** (verify:quick auth-svc step) · **Integration postgres thật: 61/61 PASS**
  (sessions.drizzle.integration.test.ts mới: migration 001 đúng target state, CAS concurrent
  ĐÚNG 1 thắng `['ok','reuse']`, audit row thật — postgres:16 ephemeral, pattern CI service container).
- vitest.config.ts: `fileParallelism=false` khi `AUTH_SVC_TEST_DATABASE_URL` có mặt — 2 integration
  suite chạy migration trên 1 DB mới song song = race CREATE TABLE (flake loại bỏ).
- verify:quick **10/10 PASS** (gitleaks, auth-svc test, spectral, FE fallback) — exit 0.
- Contract: auth.yaml **v0.3.0** (3 paths `/v1/*` + S2TokenPair/S2AuthSession) + token-contract §9
  (bảng so sánh v2 vs S2) — spectral 0 error (2 warning cũ ở ai-grading-svc.yaml, ngoài phạm vi).

## T2 — export/import pipeline + REHEARSAL (runbook: docs/runbooks/s2-auth-rehearsal.md)

- import-firebase.ts v2: `ON CONFLICT (firebase_uid)` + backfill legacy row theo email,
  email_verified vào cột S2, roles → auth.roles (delta-sync) + mirror users.roles,
  password_hash composite `saltB64:hashB64` (placeholder không đè hash sẵn có),
  sample verify 100 random + `--check` known-account, **GATE exit 1** khi broken/check-fail/0-dòng.
- make-rehearsal-fixture.ts: 10 user DETERMINISTIC, hash scrypt THẬT đúng shape export Firebase
  (gitleaks allowlist theo path giữ nguyên — b1545bf).
- **Rehearsal #1 (2026-10-31, postgres:16 ephemeral, native auth-svc :8091):**
  export 1337ms · import INSERT 10 (139ms SQL) · re-import **INSERT 0 / UPDATE 10** (54ms) ·
  sample verify 15/15 sạch (10 scrypt-ok + 5 argon2 legacy) · known-account 2 PASS +
  sai-password cố ý → GATE FAIL exit 1 (negative test) · **login smoke 10/10** (avg 95ms,
  roles đúng từ auth.roles) · rotation 200→reuse 401 · audit_events 12 rows (10 login +
  refresh + refresh_fail) · iss=wakii-auth TTL 900s.
- GATES: tất cả ĐẠT. Live export + rehearsal lần 2: **CHỜ-BẠN #2** (service account JSON).

## Dọn dẹp

postgres ephemeral (auth-s2-it-pg, auth-s2-rehearsal-pg) đã rm; server :8091 đã stop;
env-file rehearsal (/tmp, có secret) đã xoá; không secret nào vào commit (gitleaks PASS).
