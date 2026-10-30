# Evidence — S2-T3 Gateway dual-issuer + auth-bridge (task_e6b1cb59e5e3)

> Ngày: 2026-10-31 · Branch: `s2-t3-bridge` · Master plan §15 Slice 2 Task 3
> Worker: forge (Orca dispatch). Verify CHẠY THẬT — số liệu gốc trong transcript
> dispatch; các lệnh tái lập ghi ở mỗi mục.

## Phạm vi đã làm

| Brief step | Deliverable |
|---|---|
| Step 1 — gateway dual-issuer | **auth_request → sidecar jwt-check** (`platform/gateway/jwt-check.js`, compose-internal :8092) — biến thể sidecar thay vì njs: `nginx:1.27-alpine` stock đã mang `--with-http_auth_request_module` (verify bằng `nginx -V`), không phải rebuild image gateway; gateway decode-only issuer+exp (token-contract §6 — vẫn không phải biên bảo mật). Tất cả presence zones (`tasks/users/activity` + 3 gen services + `exams` ×2) thêm `auth_request /_jwt_presence`. Issuer chấp nhận: `wakii-auth` + `https://securetoken.google.com/<FB_PROJECT_ID>`. Fail-closed (ADR-0005): sidecar chết → 503, không request nào lọt. |
| Step 2 — auth-bridge exchange | `services/auth-bridge/` (Fastify+TS+Drizzle, standalone lockfile như auth-svc): `POST /api/auth/v1/exchange` — Firebase ID token verify RS256 JWKS Google (jose, self-heal khi Google rotate kid) → find-or-create user theo firebase_uid (① theo uid ② adopt theo email ③ tạo SSO-only `password_hash NULL`) → session 30d `auth.sessions` → wakii JWT HS256 `iss=wakii-auth` TTL 15m. Rate-limited ở gateway (`limit_req zone=bridge` 5r/s burst 10 → 429 envelope riêng `@rate_limited_bridge`); audit MỌI attempt vào `auth.audit_events` (`exchange`/`exchange_fail`). Contract-first: `contracts/openapi/auth-bridge.yaml` v0.1.0 (spectral 0 error). |
| Step 3 — tests | Ma trận 4 case chạy 2 tầng: `node --test platform/gateway/` (jwt-check: **14/14 pass**) + vitest auth-bridge (**24 pass**, 4 integration skip khi không có DB). |

## Verify thật (chạy 2026-10-31, không mock — tài liệu ở dưới là output gốc)

### 1. Ma trận Step 3 — client → gateway → auth_request → jwt-check

Rig docker riêng (`s2t3-test` network; gateway nginx:1.27-alpine với conf MỚI,
jwt-check chạy script thật, dummy upstreams `node-svc:3001`/`auth-bridge:8091`;
đã teardown sau khi chụp):

| Case | Qua gateway `/api/tasks` | jwt-check `/check` trực tiếp (đích auth_request) |
|---|---|---|
| fb-token (`iss=…securetoken.google.com/wakii-demo`) | **200** → proxy node-svc | **204** |
| wakii-token (`iss=wakii-auth`) | **200** → proxy node-svc | **204** |
| expired (`exp` quá khứ) | **401** envelope `UNAUTHORIZED` | **401** |
| garbage | **401** envelope `UNAUTHORIZED` | **401** |
| thiếu header | 401 envelope (lớp `if` cũ) | 401 |
| issuer lạ (`https://evil.example/`) | 401 envelope | 401 |

### 2. auth-bridge chạy THẬT (postgres:16 ephemeral + JWKS fixture RS256 cục bộ)

`readyz`/`healthz` 200 → chuỗi lệnh + kết quả:

- `POST /api/auth/v1/exchange` (fb-token RS256 thật): **200**
  `{user:{id:09d3d584-…, email:legacy@dol.vn, roles:["user"]}, accessToken, refreshToken(43 char)}`
  claims decode: `{"iss":"wakii-auth","sub":"09d3d584-…","roles":["user"],"ttl":"900s"}`
- exchange lần 2 cùng token → **200**, cùng user id (nhánh find, KHÔNG tạo trùng).
- garbage → **401** `{"error":{"code":"UNAUTHORIZED",…}}`; thiếu idToken → **400** `VALIDATION_ERROR`.
- DB sau e2e: users 1 row (`password_hash IS NULL` = SSO-only ✓, firebase_uid đúng) ·
  sessions **2** (mỗi exchange 1 row) · audit_events: `exchange ×2 + exchange_fail ×1 (invalid_token)` ✓.
- Cross-check nhị phía: accessToken bridge trả ra đưa thẳng vào jwt-check `/check` → **204**
  (token bridge mint được gateway chấp nhận — chuỗi legacy-app end-to-end khép kín).

### 3. Rate limit + routing

- 15 POST `/api/auth/v1/exchange` liên tiếp qua gateway: `200 ×11` rồi `429 ×4`
  — envelope: `{"error":{"code":"RATE_LIMITED","message":"Too many exchange attempts — auth-bridge rate guard (5 r/s)."…}}`
- `/api/auth/v1/login` vẫn về auth-svc (502 trong rig không có auth-svc — KHÔNG dính
  route bridge; route exact chỉ bắt `/api/auth/v1/exchange`).

### 4. Config + contract gates

- `nginx -t` (nginx:1.27-alpine, conf mới + legacy-mirror): `syntax is ok / test is successful`.
- `pnpm lint:contracts`: **0 error** (auth-bridge.yaml sạch; 2 warning cũ của ai-grading-svc).
- `pnpm install --frozen-lockfile` (root, sau khi thêm auth-bridge vào workspace +
  regen lockfile): green. `pnpm --filter auth-bridge test`: 24 pass.

## Files

- `platform/gateway/jwt-check.js` + `jwt-check.test.js` (MỚI — sidecar + matrix)
- `platform/gateway/nginx/nginx.conf` (auth zones + `/_jwt_presence` + route
  exchange + `@rate_limited_bridge` + zone `bridge`)
- `services/auth-bridge/**` (MỚI — service + tests + Dockerfile + README)
- `contracts/openapi/auth-bridge.yaml` (MỚI — contract)
- `platform/docker-compose.yml` (+jwt-check +auth-bridge +depends_on, header log)
- `platform/postgres/init/02-auth-bridge.sh` (MỚI — role `auth_bridge`, DML-only)
- `platform/.env.example` (`AUTH_BRIDGE_*`, `FB_PROJECT_ID`) · `platform/conventions/05-ports.md` (+8091/8092)
  · `platform/conventions/08-gateway-and-remotes.md` (route row + rule 5) · `README.md` (ports)
- `scripts/generators/lib/nginx.mjs` (template gen thêm `auth_request` — gen lần sau
  không drift) · `pnpm-workspace.yaml` + `pnpm-lock.yaml` (+auth-bridge)

## Ghi chú cho task sau

- **T4 (shell login)**: bridge contract shape = `S2AuthSession` (auth.yaml) — FE dùng
  chung client không phân biệt nguồn; wakii token PASS gateway ngay (matrix trên).
- **CHỜ-BẠN #2 (goal-state)**: khi có project Firebase thật — set `FB_PROJECT_ID`
  trong `platform/.env`, KHÔNG đổi code (iss/aud ghép từ env, rehearsal đã pin `wakii-demo`).
- **Volume cũ**: thiếu role `auth_bridge` (init chạy trước khi có 02-auth-bridge.sh) →
  `docker compose down -v` 1 lần rồi up lại (gotcha CLAUDE.md, precedent role `auth_svc`).
- **S6 xoá bridge**: 1 block nginx (`= /api/auth/v1/exchange`) + entry compose +
  role `auth_bridge` + nhánh issuer Firebase trong `jwt-check.js` (§15 T5 Step 1).
- Service-level verify vẫn PIN `iss=auth-mock` (token-contract §6/§9) — wakii token
  qua gateway sẽ 401 ở từng service cho tới task chấp nhận dual-issuer phía service
  (tách rời có chủ đích: gateway không phải biên bảo mật).
