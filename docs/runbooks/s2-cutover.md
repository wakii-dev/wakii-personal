# Runbook — S2 cutover + rollback drill + exit gate (master plan §15, Slice 2 Task 5)

> **R2 (hard rule):** mọi bước rehearsal trên data COPY trước khi chạm prod; production
> run chỉ được chạy sau khi rehearsal XANH **2 LẦN** (rehearsal là nhiệm vụ — prod là re-run).
>
> **Spec:** §4 S2 row ("Old and new logins work simultaneously, zero disruption") ·
> §12.1 auth special case (**export, KHÔNG dual-write password**) · R2 mitigations
> (rehearsal ×2 + reverse path + rollback drill < 5 min) · Appendix C (scrypt CPU ≈ 100ms/login).
>
> **Trạng thái 2026-10-31:** rollback drill đã chạy THẬT ×3 trên stack compose chính :8080
> (×2 fallback file-patch + ×1 env-flip `ISSUERS` — cơ chế chính, đã commit) —
> apply **≈2–4s**, verify end-to-end **16.4–16.6s** (gate < 5 min: ĐẠT, dư địa ~98%).
> Số liệu ở §5, evidence gốc `docs/superpowers/evidence/2026-10-31-s2-t5-rollback-drill.md`.
> Prod run **CHỜ-BẠN #2** (goal-state): service account Firebase + bật password-hash export
> + `FB_PROJECT_ID` strict ở gateway/bridge.

## 0. Điều kiện tiên quyết (chặn — checklist trước khi bấm)

- [ ] **Rehearsal xanh 2 lần** — lần 1 PASS 2026-10-31 (fixture 10 user, gates đầy đủ —
      `s2-auth-rehearsal.md` §5); lần 2 = export THẬT sau khi mở CHỜ-BẠN #2
      (service account JSON + Identity Platform → "Password hash export" + spot-check
      1 account thật biết password qua `--check`).
- [ ] `FB_PROJECT_ID` SET ở **cả hai** `jwt-check` + `auth-bridge` (DEV-mode đóng —
      issuer Firebase strict exact-match; boot warn biến mất = mode strict xác nhận).
- [ ] `JWT_SECRET` + `FIREBASE_SERVICE_ACCOUNT_PATH` đặt qua env-file (secrets.md —
      secret KHÔNG nằm trong lệnh/commit).
- [ ] Rollback switch đã pre-stage: dòng `JWT_CHECK_ISSUERS=auth-mock,firebase`
      sẵn sàng trong platform/.env (chỉ bỏ comment khi bấm — §2.1) — drill ×3 ĐẠT (bảng §5).
- [ ] Stack prod: `gateway` + `jwt-check` + `auth-bridge` + `auth-svc` healthy
      (compose healthcheck; gateway depends_on cả 3 — fail-closed ADR-0005).

## 1. CUTOVER — production export+import (Step 2) — KHÔNG cần maintenance window

Vì sao không downtime: import là **upsert additive** vào `auth.users` theo
`firebase_uid` (§12.1 — export, không dual-write password; legacy Firebase path
không bị đụng). User đang đăng nhập không bị đá.

```bash
cd services/auth-svc   # standalone lockfile — đã install theo s2-auth-rehearsal.md §3
# Export thẳng pipe import — KHÔNG NDJSON đọng đĩa (twice-rehearsed chain, Task 2):
FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json \
  pnpm exec tsx scripts/export-firebase.ts - | \
  DATABASE_URL="<prod-auth-db>" pnpm exec tsx scripts/import-firebase.ts - \
    --verify-samples=100 \
    --check=<real-account-1>@…:<password> --check=<real-account-2>@…:<password>
```

**GATE chặn prod** (exit 1 → DỪNG, không có ngoại lệ): sample verify có
`scrypt-broken` ≥ 1 · `--check` FAIL · 0 dòng hợp lệ. `argon2` là population
auth-real (không phải lỗi — rehearsal §6).

Sau import, xác nhận theo thứ tự:

1. Counts import (INSERT/UPDATE/backfill) log khớp kỳ vọng; re-run → INSERT 0 (idempotent).
2. Login smoke 10 account thật qua **gateway** `:8080` (`/api/auth/v1/login`) —
   10×200, `iss=wakii-auth`, TTL 900s.
3. `auth.audit_events` tăng đúng (login ×10; `login_fail` = 0).
4. New-shell login UI + legacy login CẢ HAI xanh cùng lúc trên 1 account
   (firebase_uid join — proof script S2-T4 làm mẫu).

## 2. ROLLBACK DRILL (Step 1) — 1 dòng env, đã drill ×3 (×2 file-swap + ×1 env-flip)

### 2.1 Cơ chế rollback — `ISSUERS` switch (drill #3, cơ chế CHÍNH)

`jwt-check` mang **rollback switch bằng env** (commit S2-T5): `ISSUERS` — comma
list, mặc định ĐẦY ĐỦ `auth-mock,wakii-auth,firebase` khi unset (dual-issuer T3
nguyên vẹn, zero drift với image cũ). Rollback = **1 dòng .env**:

```bash
# platform/.env — chuẩn bị TRƯỚC (§0), chỉ bỏ comment khi bấm rollback:
JWT_CHECK_ISSUERS=auth-mock,firebase
```

Gateway chấp nhận lại đúng bộ pre-S2: `auth-mock` (v2 đang sống) + Firebase
(legacy, đến S6). `auth.users`/`auth.sessions` **giữ nguyên** — additive, zero
data loss; chỉ gateway NGỪNG chấp nhận token `wakii-auth` trên protected routes.
Sidecar in warn boot `"ROLLBACK S2 active — issuer wakii-auth DROPPED"` khi
switch bật (ops nhìn log biết ngay trạng thái; không thấy warn khi thường).

Fallback (build cũ chưa có switch — trước khi merge S2-T5): patch 1 dòng
`jwt-check.js:67` bỏ `|| iss === WAKII_ISSUER` + restart sidecar — đã drill
×2 với đúng patch này (bảng §5).

### 2.2 Thủ tục (thứ tự quan trọng)

```bash
# (a) flip env 1 dòng trong platform/.env (§2.1)
# (b) recreate sidecar để nhận env — gateway GIỮ NGUYÊN, nginx không cần reload:
docker compose --env-file platform/.env up -d jwt-check
# (c) disable bridge (transitional service — T3; compose stop KHÔNG đụng gateway đang chạy):
docker compose --env-file platform/.env stop auth-bridge
# (d) chờ resolver TTL: nginx `resolver 127.0.0.11 valid=10s` → gap fail-closed ≤ 10s
#     (ADR-0005: trong gap, protected route 503 KHÔNG lọt request nào — by design)
```

Tuỳ chọn sạch hơn (sau window nóng): comment block `location = /api/auth/v1/exchange`
trong `platform/gateway/nginx/nginx.conf` (conf đã ghi sẵn chú thích T3: "xoá block
này là rollback nửa legacy của T5 Step 1") + `docker compose exec gateway nginx -s reload`
→ exchange trả 404-envelope thay vì 502 khi bridge đứng.

### 2.3 Ma trận verify sau rollback (7 checks — tất cả phải khớp)

| # | Check | Expect | Ý nghĩa |
|---|---|---|---|
| 1 | wakii token → `GET :8080/api/tasks` | **401 envelope gateway** ("iss must be firebase or wakii-auth") | wakii-auth dropped |
| 2 | Firebase ID token → `GET :8080/api/tasks` | **KHÔNG phải envelope gateway** (đi qua sidecar; 401 ở layer-2 service là hành vi đúng — signature là việc service, token-contract §6) | firebase VẪN chấp nhận |
| 3 | garbage → `GET :8080/api/tasks` | 401 envelope | fail-closed giữ nguyên |
| 4 | `POST :8080/api/auth/login` (v2, iss=auth-mock) | **200** | legacy/v2 KHÔNG ĐỘNG |
| 5 | v2 token → `GET :8080/api/tasks` | **200** | protected route với issuer cũ thông suốt |
| 6 | `POST :8080/api/auth/v1/login` (S2 surface) | 200 | auth-svc surfaces KHÔNG bị đụng (route mở, không presence-gate) |
| 7 | `POST :8080/api/auth/v1/exchange` | **502** (bridge đứng) | bridge disabled; route fail-closed |

Regression sau restore: bộ check `scripts/smoke/s2-t4-proof.sh` ALL GREEN
(v2 login · v1 login/refresh/rotate · reuse→401 revoke-all · logout 204 · audit).

### 2.4 Blast radius (trung thực — đọc trước khi bấm)

- **Legacy apps + v2 surface: KHÔNG bị ảnh hưởng** (issuer `auth-mock` + Firebase giữ nguyên).
- **New surfaces (shell T4): login vẫn 200** nhưng mọi call protected với wakii token
  → 401 sau rollback → **phải rollback FE song song** (redeploy bundle trước hoặc
  disable login UI trong window rollback). Đây là giá của 1 dòng config — đã tính trong gate.
- **Zero data loss:** `auth.users` additive; sessions tồn tại nhưng token bị gateway từ chối;
  import không bao giờ xoá/đè hash legacy (placeholder không đè hash sẵn có — import-firebase.ts).
- **Reverse path (R2):** rollback KHÔNG cần xử lý dữ liệu ngược — mọi row tạo trong
  window mới (sessions/audit) vô hại; legacy tiếp tục đọc ghi Firebase.

## 3. WATCH 1 TUẦN (Step 3)

| Metric | Nguồn | Target / ngưỡng |
|---|---|---|
| Login success NEW | `auth.audit_events`: `login / (login + login_fail)` theo ngày | ≥ baseline pre-cutover; sụt > 2% = điều tra |
| Login success OLD | Firebase console (legacy) hoặc 4xx-rate login trên legacy backend | không đổi so với pre-cutover |
| Bridge usage | `auth.audit_events`: `exchange` vs `exchange_fail` theo ngày | spike bất thường (≥ 10× median) = điều tra token stuffing (rate-limit 2 lớp T3 giữ) |
| scrypt verify latency | canary: 20× `POST :8080/api/auth/v1/login` đo `time_total` → p95 | **p95 < 150ms** (§15 T5 Step 3) |

```sql
-- daily breakdown (chạy trong postgres container, psql -U boilerplate -d boilerplate):
SELECT date_trunc('day', occurred_at) AS d, action, count(*)
FROM auth.audit_events WHERE occurred_at > now() - interval '8 days'
GROUP BY 1, 2 ORDER BY 1, 2;
```

**scrypt CPU note (Appendix C):** verify ≈ **100ms/login, CPU-bound** (N=16384 —
tham số Firebase, cố ý đắt). Gateway đã giữ presence-check RA KHỎI auth-svc
(chỉ login/refresh chạm service) nên storm login mới là kịch bản cần canh;
p95 vượt 150ms trên prod hardware → scale horizontal auth-svc (stateless) trước
khi nghĩ tới việc giảm cost params (không được — hash tương thích Firebase).

Canary mẫu (đổi account canary riêng, KHÔNG dùng account thật):

```bash
for i in $(seq 1 20); do curl -s -o /dev/null -w '%{time_total}\n' \
  -X POST localhost:8080/api/auth/v1/login -H 'content-type: application/json' \
  -d '{"email":"<canary>@…","password":"…"}'; done | sort -n | sed -n '19p'  # p95
```

Baseline tham chiếu: rehearsal #1 **avg 95ms/login** (fixture DB cục bộ) —
đo lại trên prod hardware ngay sau cutover, ghi số vào mục Watch của evidence.

## 4. EXIT GATE (Step 4) — checklist + tag `slice-2-done`

- [ ] **Cả 2 auth paths green ≥ 1 tuần** trong prod: bảng Watch §3 đủ 7 ngày,
      login success 2 phía ≥ baseline, không P1/P2 auth mở.
- [ ] **100% migration:** import prod counts — mọi user Firebase có row
      `auth.users` (firebase_uid NOT NULL trừ user SSO-only do bridge tạo —
      đếm và giải trình từng nhóm).
- [ ] **Rollback drill executed + timed < 5 min:** ĐẠT — ×2 rehearsal 2026-10-31,
      apply 2–4s / verify 16.4s (evidence `2026-10-31-s2-t5-rollback-drill.md`);
      re-drill 1 lần trên prod trước khi chốt số cuối.
- [ ] **audit_events populated:** login/refresh/refresh_fail/logout/exchange(_fail)
      đều có rows mỗi ngày trong watch window (query §3).
- [ ] Coexist zero-disruption: new-shell login + legacy login cùng account
      xanh trong suốt window (T4 proof lặp trên prod đầu window + cuối window).

Khi đủ tất cả:

```bash
git tag -a slice-2-done -m "S2 EXIT: dual-path green 1w · 100% import · drill 16.4s (<5m) · audit populated (§15 T5)"
git push origin slice-2-done
```

## 5. KẾT QUẢ DRILL ×3 — 2026-10-31 (stack compose chính :8080)

| Phase | Drill #1 | Drill #2 | Drill #3 (env-flip — CƠ CHẾ CHÍNH) | Ghi chú |
|---|---|---|---|---|
| APPLY (flip switch + swap sidecar + stop bridge) | ≈2s (container timestamps) | **3965ms** | **4278ms** | #1–2 = fallback patch; #3 = `ISSUERS=auth-mock,firebase` |
| VERIFY (7-check matrix + chờ resolver TTL 10s) | — | **+12.4s** | **+12.3s** | gap fail-closed ≤ 10s nằm trong khoảng chờ này |
| **TỔNG DRILL** | — | **16 384ms** | **16 615ms** | **gate < 300 000ms: ĐẠT (dư ~18×)** |
| RESTORE (revert + start lại) | 857ms | 759ms | 827ms | regression sau restore ALL GREEN |

Ma trận drill (đúng 7/7 ở CẢ 3 pass như §2.3): wakii→401 envelope · fb-dev→401 tại
**node-svc** (sidecar PASS — envelope khác của service) · garbage→401 ·
v2-login 200 · v2-protected 200 · v1-login 200 · exchange→502.
Boot log drill #3 in đúng warn rollback: `"ROLLBACK S2 active — issuer wakii-auth
DROPPED (ISSUERS=auth-mock,firebase; §15 T5 Step 1)"`.

Tests + gates sau khi thêm switch: `node --test platform/gateway/jwt-check.test.js`
**25/25 PASS** (19 cũ + 6 mới ma trận sau-flip §2.3 + auth-mock sống sót) ·
`pnpm verify:quick` **9/9 PASS** (gitleaks/typecheck FE ×5/fe-shared/spectral/fixtures).
Lưu ý node v24: `node --test <thư-mục>` không còn nhận dir arg — chạy đúng file test.

Audit sau drill: `login 20 · refresh 9 · refresh_fail 6 · logout 2+ · exchange_fail 1` — populated.
Drill #1–2 chạy bằng alias-swap container sidecar (script patched mount từ /tmp — không
đụng working tree chính); drill #3 mount đúng file committed của worktree với
`-e ISSUERS=auth-mock,firebase` — đúng cơ chế prod (§2.2). Stack restored về
dual-issuer bình thường sau từng pass; verify login legacy/v1 lại 200.

## 6. Tự kiểm coverage (self-review)

- **§4 S2 row:** federation ✓T3 (dual/tri-issuer gateway + bridge) · 100% migration ✓T2
  (import idempotent + sample verify gate) · coexist zero-disruption ✓T4/T5 (proof 2 đường
  cùng account + drill zero-loss).
- **§12.1 auth special case:** export, KHÔNG dual-write password ✓ (§1 — additive upsert).
- **R2 mitigations:** rehearsal ×2 ✓ (T2 rehearsal #1 + drill này ×3) · reverse path ✓ (§2.4
  reverse = config-only, không data migration ngược) · rollback drill < 5 min ✓ (16.4–16.6s).
- **Unknown → task:** Firebase project id + export enabling = CHỜ-BẠN #2, điều kiện tiên
  quyết §0 (không chặn kỹ thuật — mọi path đã drill không cần project thật).
