# Evidence — S2-T5 Rollback drill ×3 trên stack compose chính (task_efe381ea2a54)

> Ngày: 2026-10-31 · Branch: `s2-t5-rollback` · Master plan §15 Slice 2 Task 5 Step 1
> Worker: Orca dispatch (worktree `s2-t5-rollback`). Mọi số liệu dưới là output THẬT
> của lệnh tái lập ghi ở mỗi mục; token không in raw (policy security-audit SF-7).

## Phạm vi

Rollback drill (T5 Step 1) chạy THẬT **3 pass** trên stack compose chính :8080
(19 container healthy lúc drill) — **không đụng file nào ngoài worktree** (drill
container alias-swap trên mạng `wakii_default`, xoá sau từng pass; restore trả
stack về compose-managed đúng trạng thái trước đó, lần cuối verify dual-path 200).
ENRICH captain (1): thêm **`ISSUERS` env switch** vào jwt-check (trước đây hardcode)
để rollback = flip env — đã làm + test lại ma trận sau flip; ENRICH (5): dùng
stack chính :8080, KHÔNG compose project riêng ✓ (alias-swap trên mạng có sẵn,
không nhân đôi tải — go-svc "boot thử" không tạo được container gì, `no such service`).

## 1. Cơ chế rollback — `ISSUERS` switch (ENRICH captain: "THÊM cho drill được")

**Drill #1–2 (fallback — patch file, trước khi có switch):**

```diff
--- platform/gateway/jwt-check.js:67
-  if (iss === AUTH_MOCK_ISSUER || iss === WAKII_ISSUER) {
+  if (iss === AUTH_MOCK_ISSUER) { // ROLLBACK S2-T5: wakii-auth dropped
```

`diff` xác nhận chỉ line 67 đổi. Tái lập unit matrix (5/5 PASS, không cần listen):

```bash
docker run --rm -v /tmp/s2-rollback-jwt-check.js:/app/jwt-check.js:ro \
  --network wakii_default node:22-alpine node -e \
  "const{presenceCheck}=require('/app/jwt-check.js'); /* mk(iss,exp) helper … */
   // wakii-auth→401 · firebase DEV→204 · auth-mock→204 · garbage→401 · expired→401"
```

Kết quả: `PASS ×5` — wakii-auth token (S2) → **401**, firebase DEV token → **204**,
auth-mock token (v2) → **204**, garbage → 401, expired wakii → 401.

**Drill #3 (cơ chế CHÍNH — đã commit trong branch này):** `jwt-check.js` nhận
`ISSUERS` env (comma list; **unset = đủ 3** `auth-mock,wakii-auth,firebase` — hành
vi dual-issuer T3 nguyên vẹn, zero drift với image cũ). Rollback prod = 1 dòng
`JWT_CHECK_ISSUERS=auth-mock,firebase` trong platform/.env +
`docker compose up -d jwt-check` + `docker compose stop auth-bridge`. Code path:

```js
const ISSUERS = (process.env.ISSUERS || 'auth-mock,wakii-auth,firebase').split(',').map(s=>s.trim()).filter(Boolean);
// presenceCheck(authHeader, nowMs, fbProject = FB_PROJECT_ID, issuerSwitch = ISSUER_ENABLED)
// — từng nhánh issuer gate bởi switch; boot in warn khi wakii-auth bị tắt
```

Boot log drill #3 (thật):

```
{"level":"warn","service":"jwt-check","msg":"ROLLBACK S2 active — issuer wakii-auth DROPPED (ISSUERS=auth-mock,firebase; §15 T5 Step 1)"}
{"level":"info","service":"jwt-check","msg":"listening","port":8092,"issuers":["auth-mock","firebase"],...}
```

Wire-through: compose `jwt-check` thêm `ISSUERS: ${JWT_CHECK_ISSUERS:-auth-mock,wakii-auth,firebase}`
(`docker compose config` VALID) · `.env.example` thêm `JWT_CHECK_ISSUERS` kèm giải thích.
Thử nghiệm xác nhận unset = không đổi hành vi: restore xong original sidecar
(file cũ, không có switch) hoạt động như trước — env unset ở cả 2 version cho cùng
acceptance set.

## 2. Pre-state (trước drill — tất cả xanh)

| Check | Kết quả |
|---|---|
| v1 login `:8080/api/auth/v1/login` (alice) | 200 — claims `iss=wakii-auth`, TTL 900s, roles `["admin"]` |
| wakii token → `GET :8080/api/tasks` | **200** `{"items":[],"total":0}` (sidecar 204 + node-svc verify) |
| garbage → `:8080/api/tasks` | 401 envelope gateway |
| exchange `{}` (bridge UP) | 400 (validation — route sống) |

## 3. Drill — 3 pass trên cùng stack

| | Drill #1 | Drill #2 | Drill #3 (**env-flip — cơ chế chính**) |
|---|---|---|---|
| APPLY | ≈2s (container timestamps: sidecar StartedAt 21:24:52.87Z → bridge FinishedAt 21:24:53.28Z) | **3965ms** | **4278ms** |
| TỔNG (apply + chờ resolver 12s + matrix) | — | **16 384ms** | **16 615ms** |
| Cơ chế | file-patch swap | file-patch swap | `-e ISSUERS=auth-mock,firebase` (file committed) |

Ma trận verify — đúng 7/7 ở CẢ 3 pass (drill #3):

| Check | Got | Want | Verdict |
|---|---|---|---|
| wakii→`/api/tasks` | 401 `"Missing, invalid or expired token (iss must be firebase or wakii-auth)"` | 401 envelope gateway | ✓ wakii dropped |
| fb-dev→`/api/tasks` | 401 `"Missing or invalid JWT"` (envelope **node-svc**, khác envelope gateway) | sidecar PASS, layer-2 từ chối (token drill không sign) | ✓ firebase vẫn qua gateway |
| garbage→`/api/tasks` | 401 | 401 | ✓ fail-closed |
| v2 login | 200 | 200 | ✓ legacy KHÔNG ĐỘNG |
| v2 token→`/api/tasks` | 200 | 200 | ✓ protected với issuer cũ |
| v1 login | 200 | 200 | ✓ auth-svc surfaces không đụng (route mở) |
| exchange | 502 | 502 (bridge đứng) | ✓ bridge disabled |

**GATE < 5 min (300 000ms): ĐẠT — dư ~18×.**

## 3b. Tests + verify sau khi thêm switch (ENRICH captain: "test 4 case lại sau flip")

- `node --test platform/gateway/jwt-check.test.js` → **25/25 PASS** (19 cũ + 6 mới:
  describe `ISSUERS switch — rollback S2-T5`: sau flip fb VẪN 204 · wakii → 401 ·
  expired 401 · garbage 401 · auth-mock VẪN 204 (DoD e) + parse/default case).
  ⚠️ node v24: `node --test <dir>` không còn nhận thư mục (loader MODULE_NOT_FOUND)
  — chạy đúng file (lệnh T3 evidence dùng dir arg trên node cũ).
- `docker compose -f platform/docker-compose.yml --env-file <main>/.env config --quiet` → VALID.
- `pnpm verify:quick` (sau `pnpm install --frozen-lockfile` worktree) → **9/9 PASS, 28s**
  (gitleaks · typecheck shell/remotes ×4 · fe-shared test · spectral · fixtures).

## 4. Restore (×3) + regression sau restore

| Lần | APPLY | Sau resolver wait |
|---|---|---|
| #1 | 857ms | wakii→tasks **200** · exchange **400** (alive) · v2 login **200** |
| #2 | 759ms | → regression bên dưới |
| #3 (cuối) | 827ms | wakii→tasks **200** · v2 login **200** · v1 login **200** · exchange **400** (alive) — dual-issuer trở lại, original sidecar boot log KHÔNG có warn rollback (đúng) |

Regression sau restore (bộ tương đương `scripts/smoke/s2-t4-proof.sh`, thứ tự đúng):

| Check | Got |
|---|---|
| v2 login / v2 protected | 200 / 200 |
| v1 login / v1 refresh (cookie jar) | 200 / 200 |
| v1 refresh **reuse refreshToken cũ** | **401** (revoke-all) |
| v1 logout (cookie-only, body `{}`) | **204** |
| `auth.audit_events` sau drill | `login 20 · refresh 9 · refresh_fail 6 · logout 2 · exchange_fail 1` — populated |

Ghi chú trung thực: logout trả **400** nếu gọi KHÔNG có body (schema `body:
refreshBodySchema` bắt JSON) — behaviour đúng theo code (`sessions.ts:246`), proof
script gọi đúng `-d '{}'` → 204; không phải bug.

## 5. Phát hiện phụ (báo coordinator)

- `scripts/smoke/e2e.sh` **không chạy được trên compose generation hiện tại**: step 3/4
  cần `go-svc:8082` (nginx route `/api/activity`) nhưng `go-svc` KHÔNG còn là service
  trong `platform/docker-compose.yml` (12 service: postgres…exams-svc, không go-svc) →
  502 upstream. Không liên quan rollback (xác minh: v2-protected→tasks 200 trong lúc
  drill; 502 chỉ trên route go-svc). T4 "17/17" dùng `scripts/smoke/s2-t4-proof.sh`.
  → Convergence CI khi bật lại sẽ đỏ ở bước này nếu không boot go-svc riêng.
- Rollback blast radius chính xác: auth-svc surfaces (login/refresh/logout) SỐNG
  qua rollback (không presence-gate); chỉ gateway-chấp-nhận wakii trên protected
  routes gãy → FE new-surface phải rollback song song (đã ghi trong runbook §2.4).

## 6. Tái lập drill (tóm tắt)

1. Login v1 lấy wakii token; craft firebase DEV token (unsigned, DEV-mode `FB_PROJECT_ID` unset).
2. Drill #3 (env-flip): `docker stop wakii-jwt-check-1` → `docker run -d --name s2-drill-jwt-check
   --network wakii_default --network-alias jwt-check -v <worktree>/platform/gateway/jwt-check.js:/app/jwt-check.js:ro
   -e PORT=8092 -e ISSUERS=auth-mock,firebase node:22-alpine node /app/jwt-check.js`
   → `docker stop wakii-auth-bridge-1`. (Drill #1–2: mount /tmp copy đã patch — §1.)
3. Chờ 12s → chạy ma trận 7 check (bảng §3) → ghi thời gian; đọc boot log warn rollback.
4. Restore: `docker rm -f s2-drill-jwt-check` → `docker start wakii-jwt-check-1` →
   `docker start wakii-auth-bridge-1` → regression (§4).
   *(Prod procedure tương đương, chuẩn hơn: 1 dòng `JWT_CHECK_ISSUERS` trong platform/.env +
   `docker compose up -d jwt-check` + `docker compose stop auth-bridge` — runbook
   `docs/runbooks/s2-cutover.md` §2.2.)*
