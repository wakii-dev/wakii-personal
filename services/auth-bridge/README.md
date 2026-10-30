# auth-bridge — token exchange Firebase → wakii (Slice 2 Task 3, † transitional)

> **REMOVED at S6** — service transition của master plan §15 (§3 roster #2:
> stateless exchange fb→wakii, rate-limited, audited). Khi legacy apps đã hết
> dùng Firebase token: xoá entry compose + role `auth_bridge` + location
> `= /api/auth/v1/exchange` trong nginx.conf + jwt-check bỏ nhánh issuer
> Firebase (§15 T5 Step 1 — rollback drill 1 dòng nginx).

## Nó làm gì

`POST /api/auth/v1/exchange` — **đầu vào Firebase ID token, đầu ra wakii token**
(contract: `contracts/openapi/auth-bridge.yaml`):

```
Firebase ID token (RS256) ──► verify JWKS public keys Google (cache self-heal khi
                              Google rotate key — kid lạ refetch ngay)
                          ──► find-or-create user theo firebase_uid (schema auth):
                                1. SELECT theo firebase_uid (user đã migrate)
                                2. ADOPT user cùng email (backfill firebase_uid)
                                3. CREATE user SSO-only (password_hash NULL,
                                   roles 'user') — login password bị chặn tự nhiên
                          ──► session 30d vào auth.sessions (refresh 30d opaque,
                              sha256 at rest — token-contract §9)
                          ──► 200 {user, accessToken (JWT HS256 iss=wakii-auth,
                              TTL 15m, claims sub/roles), refreshToken}
```

Mọi attempt (kể cả fail) ghi 1 row `auth.audit_events` (`exchange` /
`exchange_fail` + reason) — §F4 "audit exchange".

## Biên an toàn (đọc trước khi đổi gì)

- **Bridge KHÔNG phải biên bảo mật cho wakii token**: nó mint JWT bằng
  `JWT_SECRET` chung (token-contract §5) — secret này chỉ sống trong compose
  env, KHÔNG bao giờ log/commit. Firebase token verify bằng RS256 + JWKS
  Google (`FIREBASE_JWKS_URL`, iss/aud pin `FIREBASE_PROJECT_ID`).
- **Rate-limit nằm ở gateway**: `limit_req zone=bridge` trên location
  `= /api/auth/v1/exchange` (5r/s burst 10 → 429 envelope). Bridge không tự
  limiter — nó chỉ reachable qua gateway trong compose.
- **Chỉ mình bridge tạo user SSO-only** (`password_hash NULL`). Nếu thấy user
  `firebase-*@sso.wakii.local` lạ → đó là exchange flow, không phải leak.
- Soft-deleted user (`auth.users.deleted_at`) → 401 disabled, KHÔNG tạo lại.

## Env (đầy đủ trong `platform/.env.example`)

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `PORT` | — | default **8091** (conventions/05) |
| `DATABASE_URL` | ✓ | postgres, role `auth_bridge` (chỉ DML schema auth) |
| `JWT_SECRET` | ✓ | chung với auth-svc — sign wakii JWT |
| `FIREBASE_PROJECT_ID` | — | default `wakii-demo` (CHỜ-BẠN #2: project thật lúc cutover) |
| `FIREBASE_JWKS_URL` | — | default endpoint JWKS Google; test override cục bộ |
| `CORS_DEV_ORIGIN` / `LOG_LEVEL` | — | conventions/07/03 |

## Chạy + verify

```bash
cd services/auth-bridge
pnpm install --frozen-lockfile --ignore-workspace   # standalone lockfile (conventions/01 rule 7)
pnpm test                                           # vitest unit (không cần DB)
pnpm build                                          # tsc
```

**Integration (postgres thật)**: cần DB đã migrate schema `auth` (boot auth-svc
1 lần) rồi:

```bash
AUTH_BRIDGE_TEST_DATABASE_URL=postgres://... pnpm test
```

## Compose wiring (đã wire trong platform/docker-compose.yml)

- `auth-bridge` :8091 — build `../services/auth-bridge`, healthcheck `/readyz`
  (SELECT 1 thật — conventions/02 rule 2), depends postgres healthy.
- Gateway: `location = /api/auth/v1/exchange` → pass-through KHÔNG rewrite
  (bridge mount đúng path này); `limit_req zone=bridge`; `error_page 429 =
  @rate_limited_bridge`.
- Postgres role `auth_bridge`: `platform/postgres/init/02-auth-bridge.sh` —
  GRANT DML qua default privileges của `auth_svc` (bảng do migration auth-svc
  tạo). ⚠️ Volume cũ đã chạy init chưa có role này → `docker compose down -v`
  1 lần (gotcha CLAUDE.md, precedent role `auth_svc` SF-5).

## Không có gì ở đây (cố ý)

- **Không migration/DDL** — schema `auth` thuộc auth-svc.
- **Không mirror health qua gateway** — `/api/auth/healthz` qua gateway rơi vào
  auth-svc; bridge serve mirror health ở :8091 trực tiếp cho schemathesis
  (conventions/02 rule 6, ghi chú lệch routing có chủ đích).
- **Không refresh/logout** — wakii refresh/logout là surface auth-svc
  `/api/auth/v1/{refresh,logout}` (chung bảng sessions); bridge chỉ exchange.
