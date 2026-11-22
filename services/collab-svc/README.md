# collab-svc :3007

Collaboration edit-locking (chống sửa đè) — ticket HOI-103. Wakii port 1:1 luật
doltech `libs/ui/src/lib/collaboration/useUserResourceCollaborationTracking.tsx`
(đã đọc code thật + ~20 usage points: eccs XepHocBu, TicketManagement,
course-checklist).

## Luật port (doltech → wakii)

| doltech (Firebase RTDB) | wakii (Redis) |
|---|---|
| path `/user-resource-tracking/{resourceType}/{resourceId}` | key `user-resource-tracking:{type}:{id}` |
| record `{user, startAt, endAt=now+30s}` | value JSON `{sub, email, name, startAt}` + PX 30s |
| heartbeat `startTrack` mỗi 15s → endAt +30s | client PUT lại mỗi 15s → PEXPIRE |
| stale: on-read `now>=endAt` → xoá | PX expiry tự xoá (cùng ngữ nghĩa) |
| `ableToEdit` = no record HOẶC `email` trùng | acquire: owner → refresh; khác → 423 |
| `endTrack` ghi null | DELETE (chỉ owner, Lua nguyên tử) |

OUT of scope (đúng issue): real-time co-edit (OT/CRDT), WebSocket.

## API (`/api/collab` qua gateway :8080 — contract `contracts/openapi/collab.yaml`)

- `GET  /v1/locks/{resourceType}/{resourceId}` — who-is-editing (UI "Đang xử lý task")
- `PUT  /v1/locks/{resourceType}/{resourceId}` — acquire; owner gọi lại = heartbeat refresh; người khác giữ → **423 LOCKED** + holder info
- `DELETE /v1/locks/{resourceType}/{resourceId}` — release (chỉ owner; idempotent)

Bearer JWT bắt buộc trên business routes (gateway presence-check + service tự
verify HS256/iss — conventions/08 rule 4). Identity lấy từ token — KHÔNG tin
client khai báo.

## Chạy

```bash
cd services/collab-svc && pnpm install --ignore-workspace   # standalone lockfile
pnpm dev        # REDIS_URL trống → mock in-memory (log warn LỚN)
pnpm test       # vitest — 14 test luật doltech + HTTP
```

Env: `PORT` (3007) · `JWT_SECRET` (bắt buộc) · `REDIS_URL` (thiếu → mock) ·
`LOCK_TTL_SECONDS` (30 = doltech TIMEOUT_SECONDS) · `CORS_DEV_ORIGIN` ·
`LOG_LEVEL`.

Compose: service `collab-svc` depend `redis:healthy`; healthcheck wget
`/readyz` (redis PING). Lock là ephemeral — Redis restart = mọi resource tự do,
chấp nhận như doltech (mất lock không mất dữ liệu).
