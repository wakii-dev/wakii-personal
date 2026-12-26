# context-bundle — startup pack 1 call (MASTER-ORG-SPEC v1.2 §9.2)

Worker mới vào room không phải ghép tay 5 nguồn nữa — 1 lệnh, JSON đủ context.

## Chạy

```sh
kit/bin/context-bundle.mjs <room>                    # room cụ thể
kit/bin/context-bundle.mjs                           # room duy nhất đang open
kit/bin/context-bundle.mjs <room> --client acme      # multi-client: team-chat-acme.db
kit/bin/context-bundle.mjs <room> --docs <dir>       # docs status từ dir khác (mặc định ./docs)
kit/bin/context-bundle.mjs <room> --last 20          # số tin room trong pack
```

## 5 khối trả về (schema `context-bundle/1`)

| Khối | Nội dung | Nguồn |
|---|---|---|
| `room` | row room (worktree/feature/repo), tin mới (`--last`), workers đang ngồi | `rooms`, `messages`, `workers` |
| `dag` | tickets active + số queued chưa claim | `tickets` (qua `listActiveTickets`) |
| `checkpoint` | gates pending + `checkpointFlag` (có gate phải giải trước khi làm) | `gates` |
| `lessons` | lessons org.brain mới + số `lesson.approved` 30 ngày | `company_learning_entries`, `events` |
| `docs` | docs status: tổng file .md, stale >30 ngày, 5 file mới nhất | dir `--docs` |

## Bảo đảm

- **Read-only tuyệt đối** — DB mở `{ readOnly: true }`, chỉ `SELECT`. Không mutation.
- **Fence layering (G3.4)** — lib không import sqlite; bin mở `DatabaseSync` như `team-digest.mjs`; path qua `clientDbPath`/`resolveDbPath` (không hardcode).
- **Multi-client (storage amend v1.2)** — `--client <id>` → `team-chat-<client>.db` cạnh db mặc định; `clientId` chỉ `[A-Za-z0-9._-]` (chặn path traversal); db chưa có → fail-loud exit 1.
- **Chịu lỗi db cũ** — thiếu bảng (company/gates/tickets schema khác) → khối rỗng, không chết bundle.

## Test

```sh
npx vitest run lib/context-bundle.test.mjs   # fixture 2 client db + docs tmp — 9 assert
```
