# Runbook — S2 Firebase→auth-svc rehearsal (master plan §15, Slice 2 Task 2)

> **R2 (hard rule):** mọi bước rehearsal trên data COPY trước khi chạm prod.
> **Rehearsal LÀ nhiệm vụ** — production run (Slice 2 Task 5 cutover) chỉ được chạy
> script này sau khi rehearsal XANH **2 LẦN**.
>
> **Trạng thái 2026-10-31:** rehearsal lần 1 PASS (fixture 10 user, các số liệu ở §5).
> Lần 2 + live export **CHỜ-BẠN #2** (goal-state): cần Firebase service account JSON
> + bật "Password hash export" (Identity Platform) trên project COPY.

## 1. Phạm vi + pipeline

```
[export-firebase.ts]  →  [import-firebase.ts]  →  [sample verify 100]  →  [login smoke 10]  →  [số liệu]
  Firebase Auth           auth.users (S2)          GATE: 100% sạch         GATE: 10/10 200      runbook này
  NDJSON stream           ON CONFLICT              + --check account       qua :8091/v1/login   → cutover T5
  (uid, email, …,         (firebase_uid)           biết password           scrypt verify thật
  passwordHash/Salt)      composite scrypt
```

File: `services/auth-svc/scripts/{export-firebase,import-firebase,make-rehearsal-fixture}.ts`
· migration schema: `services/auth-svc/src/db/migrations/001_auth.sql` · verify primitives: `src/scrypt.ts`.

## 2. Điều kiện chạy (checklist trước khi bấm)

- [ ] **Live only:** Firebase service account JSON (`FIREBASE_SERVICE_ACCOUNT_PATH`) — CHỜ-BẠN #2.
- [ ] **Live only:** project đã bật Identity Platform → Auth settings → "Password hash export"
      (không bật = export trả `passwordHash: null` cho mọi user — export-firebase tự warn,
      import sẽ đánh dấu placeholder không-login và GATE chặn).
- [ ] DB đích là **COPY/staging** (không phải prod) + đã chạy migration `001_auth.sql`
      (boot auth-svc 1 lần, hoặc để runner chạy lúc boot — xem §4).
- [ ] `JWT_SECRET` đặt qua env-file (secrets.md — secret KHÔNG nằm trong lệnh/commit).
- [ ] 10 test account biết password (fixture: `make-rehearsal-fixture.ts` — password test
      CÔNG KHAI, user `@rehearsal.invalid`).

## 3. Chạy rehearsal (fixture — không cần Firebase)

```bash
cd services/auth-svc
pnpm install --frozen-lockfile --ignore-workspace

# (a) DB COPY riêng (ví dụ container postgres:16 tạm trên :55433 — xoá sau rehearsal)
docker run -d --name s2-rehearsal-pg -e POSTGRES_USER=boilerplate \
  -e POSTGRES_PASSWORD=<throwaway> -e POSTGRES_DB=boilerplate -p 55433:5432 postgres:16

# (b) boot auth-svc NEW lên COPY → runner áp 0000+001, seed 5 user argon2 (users.json)
#     (env đặt trong env-file /tmp/…env — DATABASE_URL trỏ :55433, PORT=8091)
set -a; . /tmp/s2-rehearsal.env; set +a
nohup pnpm exec tsx src/server.ts > /tmp/s2-rehearsal.log 2>&1 &
curl -s localhost:8091/readyz   # {"status":"ok"} = migration + seed xong

# (c) export (fixture thay live export khi CHỜ-BẠN):
pnpm exec tsx scripts/make-rehearsal-fixture.ts /tmp/export.ndjson
#    live: FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts /tmp/export.ndjson

# (d) import + sample verify + known-account check (Gate §15 T2):
DATABASE_URL="$DATABASE_URL" pnpm exec tsx scripts/import-firebase.ts /tmp/export.ndjson \
  --check=fixture.user01@rehearsal.invalid:rehearsal-pass-01 \
  --check=fixture.user10@rehearsal.invalid:rehearsal-pass-10

# (e) idempotent re-run — phải INSERT 0 (chain ổn định cho prod re-run)
# (f) login smoke 10 account (§5) + refresh rotation + audit counts (§5)
```

## 4. Chạy production (SAU KHI rehearsal xanh 2 lần — cutover Task 5)

1. Export thẳng pipe import, không file trung gian (không NDJSON đọng đĩa):
   `FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts - | DATABASE_URL=... pnpm exec tsx scripts/import-firebase.ts - --verify-samples=100`
2. Không cần maintenance window — upsert additive (R2 §15 T5 Step 2); user đang Đăng nhập không bị đá.
3. GATE chặn prod: sample verify có `scrypt-broken`/`check FAIL`/0 dòng hợp lệ → exit 1 → DỪNG.
4. Rollback (T5 Step 1): gateway bỏ chấp nhận issuer `wakii-auth` (1 dòng nginx) + disable bridge —
   `auth.users` row additive, legacy Firebase path không đổi.

## 5. KẾT QUẢ REHEARSAL #1 — 2026-10-31 (fixture 10 user + 5 seed argon2, postgres:16 ephemeral)

| Phase | Wall-clock | Kết quả |
|---|---|---|
| Export (fixture = 10 NDJSON line) | **1337ms** (kể cả tsx boot) | 10 user, đủ passwordHash+Salt |
| Import #1 (INSERT 10) | **139ms** (SQL, không tính tsx boot) | INSERT 10, UPDATE 0, backfill 0, bỏ qua 0 |
| Import #2 (idempotent) | **54ms** | **INSERT 0, UPDATE 10** — chain ổn định |
| Sample verify (100 random → lấy 15/15 vì DB nhỏ) | gộp vào import | **scrypt-ok 10 · scrypt-broken 0 · argon2 5 (legacy, đúng) · placeholder 0** |
| Known-account check (`--check`) | gộp | PASS ×2 đúng password; **sai-password cố ý → `verifyPassword FAIL` → exit 1 (GATE chặn — negative test)** |
| Login smoke 10/10 (`POST /api/auth/v1/login`) | **total 955ms, avg 95ms/login** | 10×200; roles từ `auth.roles` đúng (`user03/06/09` teacher, `user10` admin+teacher) |
| Refresh rotation + reuse | 98ms / 63ms | refresh #1 200 (cặp mới, cũ revoked); **reuse token cũ → 401** (+ revoke-all user) |
| JWT claims access | — | `iss=wakii-auth`, TTL **900s** (15m), sub=UUID, roles[]; refresh opaque 43 ký tự, server chỉ có sha256 |
| DB sau rehearsal | — | users 15 (10 có firebase_uid) · sessions 11 · roles_rows 11 · **audit_events 12 = 10 login + 1 refresh + 1 refresh_fail** |

**GATES — tất cả ĐẠT:** sample verify 100% sạch · login 10/10 · rotation revoke-old + reuse-401 ·
audit đầy đủ · idempotent re-import INSERT 0.

## 6. Interpretation + ghi chú

- **avg 95ms/login** ≈ chi phí scrypt N=16384 (tham số Firebase) — nằm gọn dưới mục tiêu
  p95 < 150ms của §15 T5 Step 3; scrypt verify CPU-bound, đo lại trên prod hardware lúc cutover.
- Sample verify đếm `argon2` là population auth-real (không phải lỗi) — gate chỉ đánh fail
  `scrypt-broken` (composite hỏng) và `--check` FAIL.
- Backfill `firebase_uid` theo email giữ chain VU-67 (import cũ không có cột) → re-import
  lên DB đã import bởi script cũ vẫn conflict theo firebase_uid đúng luật.
- `ORDER BY random()` sample verify: chấp nhận cho one-time migration (prod 100 row random
  trên bảng users vài trăm nghìn vẫn < 1s; đã ghi nhận nếu scale lớn hơn cần TABLESAMPLE).
- Fixture commit (`scripts/fixtures/firebase-export-fixture.ndjson`) là DETERMINISTIC
  (salt băm từ uid) — re-generate ra nội dung giống hệt, gitleaks allowlist theo path (.gitleaks.toml).

## 7. Còn lại trước cutover (Task 5)

- [ ] Rehearsal lần 2 (bắt buộc — "green twice") — có thể lặp đúng §3 sau khi reset DB COPY.
- [ ] **CHỜ-BẠN #2:** service account + bật password hash export → rehearsal lần 2 chạy với
      NDJSON export THẬT (spot-check thêm 1 account thật biết password qua `--check`).
- [ ] Gateway dual-issuer (T3) + bridge exchange — rehearsal login smoke qua :8080 lúc đó.
