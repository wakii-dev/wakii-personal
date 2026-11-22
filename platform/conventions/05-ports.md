# 05 — PORT TABLE (nguồn sự thật duy nhất)

Port cố định, giá trị dev = giá trị compose (override được qua `.env`, xem [06-configuration.md](06-configuration.md)). Không service nào tự chọn port khác.

## Bảng

| Thành phần | Port | Ghi chú |
|------------|------|---------|
| **nginx gateway** | **8080** | CỔNG DUY NHẤT browser/FE chạm vào |
| shell (MF host) | 3000 | dev server; compose static qua gateway `/` |
| remote `tasks` (FE) | 4001 | dev server; gateway `/remotes/tasks/` |
| remote `activity` (FE) | 4002 | dev server; gateway `/remotes/activity/` |
| node-svc | 3001 | Fastify + TS |
| spring-svc | 8081 | Spring Boot 3 |
| go-svc | 8082 | Go chi |
| dotnet-svc | 8083 | ASP.NET Core 8 Minimal API (notifications — ADR-0011) |
| auth-svc | 8090 | Fastify + TS (auth thật — epic auth-real) |
| auth-bridge | 3005 | Fastify + TS (S2 T3 — exchange fb→wakii; transitional, REMOVED at S6) |
| jwt-check | 8092 | **compose-internal only** (không host port) — gateway sidecar dual-issuer presence check (S2 T3) |
| postgres | 5432 | Postgres 16 |
| `remote authoring` (FE) | 4004 | dev server; gateway `/remotes/authoring/` |
| pdf-svc | 3003 | Fastify + TS |
| `remote ai-mock-test` (FE) | 4003 | dev server; gateway `/remotes/ai-mock-test/` |
| ai-grading-svc | 3002 | Fastify + TS |
| report-svc | 3002 | Fastify + TS |
| exams-svc | 3004 | Fastify + TS (T3 cutover — mock KHÔNG DB) |
| exam-session-svc | 8082 | **Go** WS gateway (S3a-T5 — speech + presence + autosave; port kế thừa go-svc cũ đã decommission) |
| content-svc | 8084 | Fastify + TS (content port — doltech Page Management CMS model cho landing sites) |
| lms-svc | 3006 | Fastify + TS (LMS core — course/class/assignment/memories, port 1:1 domain doltech; ticket HOI-99) |
| collab-svc | 3007 | Fastify + TS (HOI-103 — doltech edit-locking port; Redis TTL lock, không DB) |

## Env var tương ứng (khai trong `platform/.env.example`)

```
GATEWAY_PORT=8080
SHELL_PORT=3000
REMOTE_TASKS_PORT=4001
REMOTE_ACTIVITY_PORT=4002
NODE_SVC_PORT=3001
SPRING_SVC_PORT=8081
GO_SVC_PORT=8082
DOTNET_SVC_PORT=8083
AUTH_PORT=8090
AUTH_BRIDGE_PORT=3005
POSTGRES_PORT=5432
EXAMS_SVC_PORT=3004
EXAM_SESSION_SVC_PORT=8082
CONTENT_SVC_PORT=8084
LMS_SVC_PORT=3006
COLLAB_SVC_PORT=3007
```

## Quy tắc

1. Service **listen** theo env `PORT`/`SERVER_PORT` riêng của nó, default = bảng trên.
2. Inter-service call ĐI QUA TÊN COMPOSE (`http://node-svc:3001`), không qua gateway, không qua `localhost` — trong mạng docker `localhost` = container mình.
3. Native mode (không docker, dev local): gọi thẳng `http://localhost:<port>` — CORS rule xem [07-cors.md](07-cors.md).
4. Đổi port = sửa file này + `.env.example` + compose + README **trong cùng commit** (4 chỗ phải khớp).
