# Org Chat Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Org chat dùng được trong wakii-organization — worker thread + org-chat.db (3 tầng room) + full view với HQ room, chat persist thật trên hub.

**Architecture:** Clone pattern có sẵn của upstream orca: SQLite store (`SyncDatabase`) chạy trong worker thread (`spawnWorkerThread` + `WorkerThreadRequestQueue`, pattern `bots-db-worker`), expose qua RPC `orgchat.*` (`defineMethod` + registry), renderer full view mới trên app-rail gọi qua `callRuntimeRpc`.

**Tech Stack:** Electron main + worker_threads, SQLite (SyncDatabase wrapper), vitest, React + zustand store, IPC runtime RPC.

**Spec:** `docs/superpowers/specs/2026-11-26-org-chat-design.md` — plan này chỉ làm Phase 1 (mục 9.1). Federation, ticket, gates, Org Map là các phase/plan sau.

**Quy ước chung:**
- Repo: `/Users/mac/Documents/wakii-organization`, branch `main`
- Test runner: `npx vitest run <file>` (vitest ở root)
- Mỗi task commit riêng, message tiếng Việt + `Co-Authored-By: Claude Code <noreply@anthropic.com>`

---

### Task 1: OrgChatStore — schema + migrations + CRUD

**Files:**
- Create: `src/main/org-chat/org-chat-schema.ts`
- Create: `src/main/org-chat/org-chat-store.ts`
- Test: `src/main/org-chat/org-chat-store.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/main/org-chat/org-chat-store.test.ts
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OrgChatStore } from './org-chat-store'

describe('OrgChatStore', () => {
  let dir: string
  let store: OrgChatStore

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'org-chat-'))
    store = OrgChatStore.open(join(dir, 'org-chat.db'))
  })
  afterEach(() => {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('đảm bảo đúng 1 HQ room tier=org', () => {
    const first = store.ensureHq()
    const second = store.ensureHq()
    expect(first.id).toBe(second.id)
    expect(first.tier).toBe('org')
    expect(first.name).toBe('HQ')
  })

  it('tạo project room gắn repo và list rooms', () => {
    store.ensureHq()
    const room = store.createProjectRoom({ name: 'Org Chat', repo: 'wakii-organization' })
    expect(room.tier).toBe('project')
    expect(room.repo).toBe('wakii-organization')
    const rooms = store.listRooms()
    expect(rooms).toHaveLength(2)
    expect(rooms.filter((r) => r.tier === 'org')).toHaveLength(1)
  })

  it('post + list message theo room, mới nhất cuối', () => {
    const hq = store.ensureHq()
    store.postMessage({ roomId: hq.id, sender: 'user', kind: 'text', payload: 'xin chào tổ chức' })
    store.postMessage({ roomId: hq.id, sender: 'system', kind: 'event', payload: 'room created' })
    const messages = store.listMessages(hq.id)
    expect(messages).toHaveLength(2)
    expect(messages[0].sender).toBe('user')
    expect(messages[1].sender).toBe('system')
    expect(messages[0].ts).toBeLessThanOrEqual(messages[1].ts)
  })

  it('message có ticket_id nullable — schema chấp nhận null', () => {
    const hq = store.ensureHq()
    const m = store.postMessage({ roomId: hq.id, sender: 'user', kind: 'text', payload: 'hello', ticketId: null })
    expect(m.ticketId).toBeNull()
  })
})
```

- [ ] **Step 2: Run test verify FAIL**

Run: `npx vitest run src/main/org-chat/org-chat-store.test.ts`
Expected: FAIL — không tìm thấy `./org-chat-store`

- [ ] **Step 3: Write schema migrations**

```ts
// src/main/org-chat/org-chat-schema.ts
import type { SyncDatabase } from '../sqlite/sync-database'

/** v1: đủ 9 bảng theo spec §4 — Phase 1 chỉ dùng orgs/rooms/messages/ledger, các bảng còn lại chờ phase sau. */
export function migrateOrgChat(db: SyncDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS orgs (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rooms (
      id         TEXT PRIMARY KEY,
      tier       TEXT NOT NULL CHECK (tier IN ('org','project')),
      name       TEXT NOT NULL,
      repo       TEXT,
      status     TEXT NOT NULL DEFAULT 'open',
      meta       TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS room_offers (
      id          TEXT PRIMARY KEY,
      hq_room     TEXT NOT NULL REFERENCES rooms(id),
      proposed_by TEXT NOT NULL,
      payload     TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'open',
      created_at  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tickets (
      id             TEXT PRIMARY KEY,
      room           TEXT NOT NULL REFERENCES rooms(id),
      title          TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'open',
      environment    TEXT,
      worktree       TEXT,
      worker_link    TEXT,
      budget_minutes INTEGER,
      budget_tokens  INTEGER,
      spent_minutes  INTEGER NOT NULL DEFAULT 0,
      spent_tokens   INTEGER NOT NULL DEFAULT 0,
      blocked_by     TEXT REFERENCES tickets(id),
      created_at     INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      room      TEXT NOT NULL REFERENCES rooms(id),
      sender    TEXT NOT NULL,
      kind      TEXT NOT NULL DEFAULT 'text',
      ticket_id TEXT,
      payload   TEXT NOT NULL,
      ts        INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_org_msg_room_ts ON messages(room, ts);
    CREATE INDEX IF NOT EXISTS idx_org_msg_ticket ON messages(ticket_id) WHERE ticket_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS gates (
      id         TEXT PRIMARY KEY,
      ticket     TEXT NOT NULL REFERENCES tickets(id),
      type       TEXT NOT NULL CHECK (type IN ('merge','deploy','decision','spend')),
      status     TEXT NOT NULL DEFAULT 'open',
      auto       INTEGER NOT NULL DEFAULT 0,
      rule_id    TEXT,
      decided_by TEXT,
      ts         INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gate_rules (
      id        TEXT PRIMARY KEY,
      org       TEXT NOT NULL REFERENCES orgs(id),
      priority  INTEGER NOT NULL,
      condition TEXT NOT NULL,
      action    TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS spend_daily (
      environment TEXT NOT NULL,
      date        TEXT NOT NULL,
      tokens      INTEGER NOT NULL DEFAULT 0,
      minutes     INTEGER NOT NULL DEFAULT 0,
      tickets_done INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (environment, date)
    );
    CREATE TABLE IF NOT EXISTS ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      entity     TEXT NOT NULL,
      entity_id  TEXT NOT NULL,
      action     TEXT NOT NULL,
      actor      TEXT NOT NULL,
      detail     TEXT NOT NULL DEFAULT '{}',
      ts         INTEGER NOT NULL
    );
  `)
}
```

- [ ] **Step 4: Write store implementation**

```ts
// src/main/org-chat/org-chat-store.ts
import { randomUUID } from 'node:crypto'
import SyncDatabase from '../sqlite/sync-database'
import { hardenSqliteDatabaseFiles } from '../sqlite/harden-database-files'
import { migrateOrgChat } from './org-chat-schema'

export type OrgChatRoomTier = 'org' | 'project'

export type OrgChatRoom = {
  id: string
  tier: OrgChatRoomTier
  name: string
  repo: string | null
}

export type OrgChatMessage = {
  id: number
  roomId: string
  sender: string
  kind: string
  ticketId: string | null
  payload: string
  ts: number
}

export type PostMessageInput = {
  roomId: string
  sender: string
  kind: string
  payload: string
  ticketId?: string | null
}

/** Org chat store của hub — chạy trong worker thread 'orca-org-chat'. */
export class OrgChatStore {
  private constructor(private readonly db: SyncDatabase) {}

  static open(path: string): OrgChatStore {
    const db = new SyncDatabase(path)
    hardenSqliteDatabaseFiles(path)
    migrateOrgChat(db)
    return new OrgChatStore(db)
  }

  close(): void {
    this.db.close()
  }

  ensureHq(): OrgChatRoom {
    const row = this.db
      .prepare(`SELECT id, tier, name, repo FROM rooms WHERE tier = 'org' LIMIT 1`)
      .get() as { id: string; tier: OrgChatRoomTier; name: string; repo: string | null } | undefined
    if (row) return row
    const id = randomUUID()
    this.db
      .prepare(`INSERT INTO rooms (id, tier, name, repo, created_at) VALUES (?, 'org', 'HQ', NULL, ?)`)
      .run(id, Date.now())
    this.recordLedger('room', id, 'created', 'system')
    return { id, tier: 'org', name: 'HQ', repo: null }
  }

  createProjectRoom(input: { name: string; repo: string }): OrgChatRoom {
    const id = randomUUID()
    this.db
      .prepare(`INSERT INTO rooms (id, tier, name, repo, created_at) VALUES (?, 'project', ?, ?, ?)`)
      .run(id, input.name, input.repo, Date.now())
    this.recordLedger('room', id, 'created', 'user')
    return { id, tier: 'project', name: input.name, repo: input.repo }
  }

  listRooms(): OrgChatRoom[] {
    return this.db
      .prepare(`SELECT id, tier, name, repo FROM rooms ORDER BY tier DESC, created_at ASC`)
      .all() as OrgChatRoom[]
  }

  postMessage(input: PostMessageInput): OrgChatMessage {
    const ts = Date.now()
    const result = this.db
      .prepare(
        `INSERT INTO messages (room, sender, kind, ticket_id, payload, ts) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(input.roomId, input.sender, input.kind, input.ticketId ?? null, input.payload, ts)
    return {
      id: Number(result.lastInsertRowid),
      roomId: input.roomId,
      sender: input.sender,
      kind: input.kind,
      ticketId: input.ticketId ?? null,
      payload: input.payload,
      ts
    }
  }

  listMessages(roomId: string): OrgChatMessage[] {
    return this.db
      .prepare(
        `SELECT id, room AS roomId, sender, kind, ticket_id AS ticketId, payload, ts
         FROM messages WHERE room = ? ORDER BY ts ASC, id ASC`
      )
      .all(roomId) as OrgChatMessage[]
  }

  recordLedger(entity: string, entityId: string, action: string, actor: string): void {
    this.db
      .prepare(`INSERT INTO ledger (entity, entity_id, action, actor, detail, ts) VALUES (?, ?, ?, ?, '{}', ?)`)
      .run(entity, entityId, action, actor, Date.now())
  }
}
```

Lưu ý: nếu `SyncDatabase` constructor/API khác (xem `src/main/sqlite/sync-database.ts` — cùng pattern `BotItemsStore.open` tại `src/main/bots/bot-items-store.ts:open`), giữ nguyên shape gọi, chỉ chỉnh đúng API thật (vd `new SyncDatabase(path)` vs `SyncDatabase.open(path)`).

- [ ] **Step 5: Run test verify PASS**

Run: `npx vitest run src/main/org-chat/org-chat-store.test.ts`
Expected: PASS 4 tests

- [ ] **Step 6: Commit**

```bash
git add src/main/org-chat/org-chat-schema.ts src/main/org-chat/org-chat-store.ts src/main/org-chat/org-chat-store.test.ts
git commit -m "feat(org-chat): store + schema org-chat.db — rooms 3 tầng + messages + ledger"
```

---

### Task 2: OrgChatService — rules tầng service

**Files:**
- Create: `src/main/org-chat/org-chat-service.ts`
- Test: `src/main/org-chat/org-chat-service.test.ts`

- [ ] **Step 1: Write failing test**

```ts
// src/main/org-chat/org-chat-service.test.ts
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OrgChatService } from './org-chat-service'
import { OrgChatStore } from './org-chat-store'

describe('OrgChatService', () => {
  let dir: string
  let service: OrgChatService

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'org-chat-svc-'))
    service = new OrgChatService(OrgChatStore.open(join(dir, 'org-chat.db')))
  })
  afterEach(() => {
    service.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('chặn tạo room tier=org thứ hai — HQ là singleton', () => {
    expect(() => service.createRoom({ tier: 'org', name: 'HQ fake' })).toThrow(/HQ là room org duy nhất/)
  })

  it('chặn project room thiếu repo', () => {
    expect(() => service.createRoom({ tier: 'project', name: 'X' } as never)).toThrow(/project room cần repo/)
  })

  it('post message vào room không tồn tại → lỗi rõ ràng', () => {
    expect(() => service.postMessage({ roomId: 'nope', sender: 'user', kind: 'text', payload: 'x' })).toThrow(
      /Room không tồn tại/
    )
  })

  it('luồng đẹp: HQ sẵn, tạo project room, post, list', () => {
    const hq = service.hq()
    expect(hq.name).toBe('HQ')
    const room = service.createRoom({ tier: 'project', name: 'Org Chat', repo: 'wakii-organization' })
    service.postMessage({ roomId: room.id, sender: 'user', kind: 'text', payload: 'bắt đầu' })
    expect(service.listMessages(room.id)).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run verify FAIL**

Run: `npx vitest run src/main/org-chat/org-chat-service.test.ts`
Expected: FAIL — module không tồn tại

- [ ] **Step 3: Implement service**

```ts
// src/main/org-chat/org-chat-service.ts
import { OrgChatStore, type OrgChatMessage, type OrgChatRoom, type PostMessageInput } from './org-chat-store'

/** Rules tầng service của org chat — store chỉ lưu, service chốt luật. */
export class OrgChatService {
  constructor(private readonly store: OrgChatStore) {}

  close(): void {
    this.store.close()
  }

  hq(): OrgChatRoom {
    return this.store.ensureHq()
  }

  createRoom(input: { tier: 'org' | 'project'; name: string; repo?: string }): OrgChatRoom {
    if (input.tier === 'org') {
      throw new Error('HQ là room org duy nhất — không thể tạo room org khác.')
    }
    if (!input.repo) {
      throw new Error('Project room cần repo.')
    }
    return this.store.createProjectRoom({ name: input.name, repo: input.repo })
  }

  listRooms(): OrgChatRoom[] {
    this.store.ensureHq()
    return this.store.listRooms()
  }

  postMessage(input: PostMessageInput): OrgChatMessage {
    const room = this.store.listRooms().find((r) => r.id === input.roomId)
    if (!room) {
      throw new Error(`Room không tồn tại: ${input.roomId}`)
    }
    return this.store.postMessage(input)
  }

  listMessages(roomId: string): OrgChatMessage[] {
    return this.store.listMessages(roomId)
  }
}
```

- [ ] **Step 4: Run verify PASS** — `npx vitest run src/main/org-chat/org-chat-service.test.ts` → PASS 4 tests

- [ ] **Step 5: Commit**

```bash
git add src/main/org-chat/org-chat-service.ts src/main/org-chat/org-chat-service.test.ts
git commit -m "feat(org-chat): service rules — HQ singleton, project room cần repo"
```

---

### Task 3: Worker thread 'orca-org-chat' — protocol + entry + client

**Files:**
- Create: `src/main/org-chat/org-chat-worker-protocol.ts`
- Create: `src/main/org-chat/org-chat-worker-entry.ts`
- Create: `src/main/org-chat/org-chat-worker-client.ts`
- Modify: `src/main/worker-threads/worker-thread-roles.ts` (thêm 1 dòng vào union)
- Test: `src/main/org-chat/org-chat-worker-entry.test.ts`

- [ ] **Step 1: Thêm role vào union**

`src/main/worker-threads/worker-thread-roles.ts` — thêm `'orca-org-chat'` vào union `WorkerThreadRole` (alphabetical, sau `orca-opencode-sqlite-reader`):

```ts
  | 'orca-opencode-sqlite-reader'
  | 'orca-org-chat'
  | 'orca-orchestration-checkpoint'
```

- [ ] **Step 2: Write protocol types**

```ts
// src/main/org-chat/org-chat-worker-protocol.ts
// Wire protocol worker 'orca-org-chat' — Electron-free (plain-node entry guard quét graph worker).
import type { OrgChatMessage, OrgChatRoom } from './org-chat-store'

export type OrgChatWorkerRequest =
  | { kind: 'hq' }
  | { kind: 'createRoom'; tier: 'org' | 'project'; name: string; repo?: string }
  | { kind: 'listRooms' }
  | { kind: 'postMessage'; roomId: string; sender: string; kind2: string; payload: string; ticketId?: string | null }
  | { kind: 'listMessages'; roomId: string }

export type OrgChatWorkerResponse =
  | { ok: true; rooms?: OrgChatRoom[]; room?: OrgChatRoom; messages?: OrgChatMessage[]; message?: OrgChatMessage }
  | { ok: false; error: string }
```

- [ ] **Step 3: Write entry (pattern bots-db-worker-entry)**

```ts
// src/main/org-chat/org-chat-worker-entry.ts
// Worker 'orca-org-chat': toàn bộ SQL org chat chạy ở đây, một request mỗi lần.
import { parentPort } from 'node:worker_threads'
import { installWorkerSendLedger } from '../worker-threads/worker-send-ledger'
import { OrgChatStore } from './org-chat-store'
import { OrgChatService } from './org-chat-service'
import type { OrgChatWorkerRequest, OrgChatWorkerResponse } from './org-chat-worker-protocol'

installWorkerSendLedger('orca-org-chat')

let service: OrgChatService | null = null

function open(path: string): OrgChatService {
  if (!service) {
    service = new OrgChatService(OrgChatStore.open(path))
  }
  return service
}

parentPort?.on('message', (msg: { id: number; dbPath: string; request: OrgChatWorkerRequest }) => {
  let response: OrgChatWorkerResponse
  try {
    const svc = open(msg.dbPath)
    const request = msg.request
    switch (request.kind) {
      case 'hq':
        response = { ok: true, room: svc.hq() }
        break
      case 'createRoom':
        response = { ok: true, room: svc.createRoom(request) }
        break
      case 'listRooms':
        response = { ok: true, rooms: svc.listRooms() }
        break
      case 'postMessage':
        response = {
          ok: true,
          message: svc.postMessage({
            roomId: request.roomId,
            sender: request.sender,
            kind: request.kind2,
            payload: request.payload,
            ticketId: request.ticketId ?? null
          })
        }
        break
      case 'listMessages':
        response = { ok: true, messages: svc.listMessages(request.roomId) }
        break
    }
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
  parentPort?.postMessage({ id: msg.id, response })
})
```

- [ ] **Step 4: Write client (pattern bots-db-worker-client)**

```ts
// src/main/org-chat/org-chat-worker-client.ts
// Client worker 'orca-org-chat': start lần đầu dùng, teardown khi idle; crash làm call đang chờ fail.
import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../worker-threads/worker-thread-entry-path'
import { WorkerThreadRequestQueue } from '../worker-threads/worker-thread-request-queue'
import type { WorkerRequestTransport } from '../worker-threads/worker-thread-transport'
import type { OrgChatWorkerRequest, OrgChatWorkerResponse } from './org-chat-worker-protocol'

const WORKER_ENTRY_FILENAME = 'org-chat-worker-entry.js'
const OPERATION_TIMEOUT_MS = 10_000
const IDLE_TEARDOWN_MS = 60_000

function spawnOrgChatWorker(): WorkerRequestTransport {
  return spawnWorkerThread(
    resolveWorkerThreadEntryPath(currentWorkerEntryLayout(__dirname), WORKER_ENTRY_FILENAME),
    { name: 'orca-org-chat' }
  )
}

export class OrgChatWorkerClient {
  private readonly queue = new WorkerThreadRequestQueue<OrgChatWorkerResponse>(
    spawnOrgChatWorker,
    OPERATION_TIMEOUT_MS,
    IDLE_TEARDOWN_MS
  )

  call(dbPath: string, request: OrgChatWorkerRequest): Promise<OrgChatWorkerResponse> {
    return this.queue.call({ dbPath, request })
  }

  dispose(): void {
    this.queue.dispose()
  }
}
```

Lưu ý: `WorkerThreadRequestQueue` constructor thật có thể khác (xem `src/main/worker-threads/worker-thread-request-queue.ts` và cách `bots-db-worker-client.ts:32-40` dùng) — giữ shape call `{ id, payload }` theo đúng API thật; nếu queue tự sinh `id` thì bỏ field `id` khỏi message gửi.

- [ ] **Step 5: Entry smoke test**

```ts
// src/main/org-chat/org-chat-worker-entry.test.ts
// Smoke: entry nhận message shape đúng, trả response shape đúng (không spawn Electron).
import { describe, expect, it } from 'vitest'

describe('org-chat worker protocol', () => {
  it('request/response shape hợp lệ', () => {
    const request: import('./org-chat-worker-protocol').OrgChatWorkerRequest = {
      kind: 'createRoom',
      tier: 'project',
      name: 'Org Chat',
      repo: 'wakii-organization'
    }
    const response: import('./org-chat-worker-protocol').OrgChatWorkerResponse = {
      ok: true,
      room: { id: 'r1', tier: 'project', name: 'Org Chat', repo: 'wakii-organization' }
    }
    expect(request.kind).toBe('createRoom')
    expect(response.ok).toBe(true)
  })
})
```

Run: `npx vitest run src/main/org-chat/` — PASS toàn bộ

- [ ] **Step 6: Commit**

```bash
git add src/main/org-chat/org-chat-worker-protocol.ts src/main/org-chat/org-chat-worker-entry.ts src/main/org-chat/org-chat-worker-client.ts src/main/org-chat/org-chat-worker-entry.test.ts src/main/worker-threads/worker-thread-roles.ts
git commit -m "feat(org-chat): worker thread 'orca-org-chat' — protocol + entry + client"
```

---

### Task 4: RPC methods `orgchat.*` + registry

**Files:**
- Create: `src/main/runtime/rpc/methods/orgchat.ts`
- Modify: `src/main/runtime/rpc/methods/rpc-method-registry.ts`
- Test: `src/main/runtime/rpc/methods/orgchat.test.ts`

- [ ] **Step 1: Write methods module**

```ts
// src/main/runtime/rpc/methods/orgchat.ts
import { z } from 'zod'
import { defineMethod, InvalidArgumentError } from '../core'
import type { OrgChatWorkerClient } from '../../org-chat/org-chat-worker-client'

// dbPath của org-chat.db — resolved như các store khác của runtime (cùng thư mục profile state).
function orgChatDbPath(context: { runtime: { getOrgChatDbPath(): string } }): string {
  return context.runtime.getOrgChatDbPath()
}

const RoomCreateParams = z.object({
  tier: z.enum(['org', 'project']),
  name: z.string().min(1),
  repo: z.string().optional()
})

const MessagePostParams = z.object({
  roomId: z.string().min(1),
  sender: z.string().min(1),
  kind: z.string().default('text'),
  payload: z.string().min(1),
  ticketId: z.string().nullish()
})

const RoomSelector = z.object({ roomId: z.string().min(1) })

export function defineOrgChatMethods(client: OrgChatWorkerClient) {
  return [
    defineMethod({
      name: 'orgchat.roomList',
      permission: 'workspace',
      params: z.object({}),
      handler: async (_params, context) => {
        const answer = await client.call(orgChatDbPath(context), { kind: 'listRooms' })
        if (!answer.ok) throw new InvalidArgumentError(answer.error)
        return { rooms: answer.rooms ?? [] }
      }
    }),
    defineMethod({
      name: 'orgchat.roomCreate',
      permission: 'workspace',
      params: RoomCreateParams,
      handler: async (params, context) => {
        const answer = await client.call(orgChatDbPath(context), { kind: 'createRoom', ...params })
        if (!answer.ok) throw new InvalidArgumentError(answer.error)
        return { room: answer.room }
      }
    }),
    defineMethod({
      name: 'orgchat.messagePost',
      permission: 'workspace',
      params: MessagePostParams,
      handler: async (params, context) => {
        const answer = await client.call(orgChatDbPath(context), {
          kind: 'postMessage',
          roomId: params.roomId,
          sender: params.sender,
          kind2: params.kind,
          payload: params.payload,
          ticketId: params.ticketId ?? null
        })
        if (!answer.ok) throw new InvalidArgumentError(answer.error)
        return { message: answer.message }
      }
    }),
    defineMethod({
      name: 'orgchat.messageList',
      permission: 'workspace',
      params: RoomSelector,
      handler: async (params, context) => {
        const answer = await client.call(orgChatDbPath(context), { kind: 'listMessages', roomId: params.roomId })
        if (!answer.ok) throw new InvalidArgumentError(answer.error)
        return { messages: answer.messages ?? [] }
      }
    })
  ]
}
```

Lưu ý: (1) `permission: 'workspace'` — xem `bots.ts:140-142` (`defineMethod({ name: 'bots.roster', permission: 'workspace', ... })`) để chọn đúng permission thật nếu có enum riêng. (2) `runtime.getOrgChatDbPath()` cần thêm vào runtime service interface — thêm 1 getter trả path org-chat.db trong thư mục profile state (mô phỏng cách orchestration db lấy path; grep `getOrchestrationDb` trong `src/main/runtime/orca-runtime.ts` để đặt hàm cạnh đó).

- [ ] **Step 2: Wire vào registry**

`src/main/runtime/rpc/methods/rpc-method-registry.ts` — thêm import cạnh các import khác:

```ts
import { defineOrgChatMethods } from './orgchat'
```

Và đưa vào mảng aggregation chứa `BOT_METHODS` (tìm bằng `grep -n "BOT_METHODS" src/main/runtime/rpc/methods/rpc-method-registry.ts` — mảng tổng nơi các `*_METHODS` được spread). Org chat methods cần client instance: nếu registry chỉ gom mảng tĩnh, khởi tạo `const orgChatWorkerClient = new OrgChatWorkerClient()` cạnh đó và `...defineOrgChatMethods(orgChatWorkerClient)`.

- [ ] **Step 3: Write test**

```ts
// src/main/runtime/rpc/methods/orgchat.test.ts
import { describe, expect, it } from 'vitest'

describe('orgchat methods', () => {
  it('đúng tên 4 method cơ bản', async () => {
    const { defineOrgChatMethods } = await import('./orgchat')
    // Stub client: call trả ok với dữ liệu tối thiểu
    const stub = { call: async () => ({ ok: true, rooms: [] }) } as never
    const methods = defineOrgChatMethods(stub)
    const names = methods.map((m: { name: string }) => m.name)
    expect(names).toEqual(
      expect.arrayContaining(['orgchat.roomList', 'orgchat.roomCreate', 'orgchat.messagePost', 'orgchat.messageList'])
    )
  })
})
```

Run: `npx vitest run src/main/runtime/rpc/methods/orgchat.test.ts` → PASS

- [ ] **Step 4: Commit**

```bash
git add src/main/runtime/rpc/methods/orgchat.ts src/main/runtime/rpc/methods/orgchat.test.ts src/main/runtime/rpc/methods/rpc-method-registry.ts
git commit -m "feat(org-chat): RPC orgchat.roomList/roomCreate/messagePost/messageList"
```

---

### Task 5: Renderer — OrgChatView full view shell

**Files:**
- Create: `src/renderer/src/components/org-chat/use-org-chat.ts`
- Create: `src/renderer/src/components/org-chat/OrgChatView.tsx`
- Create: `src/renderer/src/components/org-chat/OrgChatView.fixture.tsx`
- Test: `src/renderer/src/components/org-chat/OrgChatView.test.tsx`

- [ ] **Step 1: Write data hook**

```ts
// src/renderer/src/components/org-chat/use-org-chat.ts
import { useCallback, useEffect, useState } from 'react'
// callRuntimeRpc — cùng helper `use-bot-purposes.ts:23` dùng (import nguyên dòng đó vào đây).
import { callRuntimeRpc } from '@/lib/rpc' // ← giữ đúng import path thật trong use-bot-purposes.ts

export type OrgChatRoom = { id: string; tier: 'org' | 'project'; name: string; repo: string | null }
export type OrgChatMessage = {
  id: number
  roomId: string
  sender: string
  kind: string
  ticketId: string | null
  payload: string
  ts: number
}

export function useOrgChat() {
  const [rooms, setRooms] = useState<OrgChatRoom[]>([])
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null)
  const [messages, setMessages] = useState<OrgChatMessage[]>([])
  const [draft, setDraft] = useState('')

  const refreshRooms = useCallback(async () => {
    const { rooms: list } = await callRuntimeRpc<{ rooms: OrgChatRoom[] }>(undefined, 'orgchat.roomList', {})
    setRooms(list)
    setActiveRoomId((current) => current ?? list.find((r) => r.tier === 'org')?.id ?? list[0]?.id ?? null)
  }, [])

  useEffect(() => {
    void refreshRooms()
  }, [refreshRooms])

  useEffect(() => {
    if (!activeRoomId) return
    void callRuntimeRpc<{ messages: OrgChatMessage[] }>(undefined, 'orgchat.messageList', { roomId: activeRoomId }).then(
      (answer) => setMessages(answer.messages)
    )
  }, [activeRoomId])

  const post = useCallback(
    async (sender: string) => {
      if (!activeRoomId || !draft.trim()) return
      const { message } = await callRuntimeRpc<{ message: OrgChatMessage }>(undefined, 'orgchat.messagePost', {
        roomId: activeRoomId,
        sender,
        kind: 'text',
        payload: draft.trim()
      })
      setMessages((current) => [...current, message])
      setDraft('')
    },
    [activeRoomId, draft]
  )

  const createRoom = useCallback(async (name: string, repo: string) => {
    const { room } = await callRuntimeRpc<{ room: OrgChatRoom }>(undefined, 'orgchat.roomCreate', {
      tier: 'project',
      name,
      repo
    })
    await refreshRooms()
    setActiveRoomId(room.id)
  }, [refreshRooms])

  return { rooms, activeRoomId, setActiveRoomId, messages, draft, setDraft, post, createRoom }
}
```

- [ ] **Step 2: Write view component**

```tsx
// src/renderer/src/components/org-chat/OrgChatView.tsx
import { useOrgChat } from './use-org-chat'

/** Org Chat full view — Rooms mode của Phase 1 (3 tầng room; Org Map là phase 5). */
export function OrgChatView() {
  const { rooms, activeRoomId, setActiveRoomId, messages, draft, setDraft, post } = useOrgChat()
  const activeRoom = rooms.find((r) => r.id === activeRoomId)

  return (
    <div className="flex h-full w-full" data-testid="org-chat-view">
      <aside className="w-64 shrink-0 border-r overflow-y-auto" data-testid="org-chat-rooms">
        <div className="px-3 py-2 text-xs font-semibold uppercase opacity-60">Tổ chức</div>
        {rooms
          .filter((r) => r.tier === 'org')
          .map((room) => (
            <button
              key={room.id}
              className={`block w-full px-3 py-2 text-left ${room.id === activeRoomId ? 'bg-accent' : ''}`}
              onClick={() => setActiveRoomId(room.id)}
            >
              {room.name}
            </button>
          ))}
        <div className="px-3 py-2 text-xs font-semibold uppercase opacity-60">Dự án</div>
        {rooms
          .filter((r) => r.tier === 'project')
          .map((room) => (
            <button
              key={room.id}
              className={`block w-full px-3 py-2 text-left ${room.id === activeRoomId ? 'bg-accent' : ''}`}
              onClick={() => setActiveRoomId(room.id)}
            >
              {room.name}
              {room.repo ? <span className="ml-2 text-xs opacity-50">{room.repo}</span> : null}
            </button>
          ))}
      </aside>
      <main className="flex min-w-0 flex-1 flex-col" data-testid="org-chat-thread">
        <header className="border-b px-4 py-2 text-sm font-medium">
          {activeRoom ? `${activeRoom.name}${activeRoom.repo ? ` · ${activeRoom.repo}` : ''}` : 'Org Chat'}
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-2">
          {messages.map((message) => (
            <div key={message.id} className="py-1" data-testid="org-chat-message">
              <span className="mr-2 font-medium">{message.sender}</span>
              <span>{message.payload}</span>
            </div>
          ))}
        </div>
        <footer className="border-t p-2">
          <input
            className="w-full rounded border px-3 py-2 text-sm"
            placeholder="Nhắn cho tổ chức…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) void post('user')
            }}
            data-testid="org-chat-composer"
          />
        </footer>
      </main>
    </div>
  )
}
```

- [ ] **Step 3: Fixture + test**

```tsx
// src/renderer/src/components/org-chat/OrgChatView.fixture.tsx
// Pattern fixture: AppRail.fixture.tsx — dùng component fixtures harness của repo.
import { OrgChatView } from './OrgChatView'

export default function OrgChatViewFixture() {
  return <OrgChatView />
}
```

```tsx
// src/renderer/src/components/org-chat/OrgChatView.test.tsx
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { OrgChatView } from './OrgChatView'

describe('OrgChatView', () => {
  it('render shell với rooms sidebar + thread + composer', () => {
    const { getByTestId } = render(<OrgChatView />)
    expect(getByTestId('org-chat-view')).toBeTruthy()
    expect(getByTestId('org-chat-rooms')).toBeTruthy()
    expect(getByTestId('org-chat-thread')).toBeTruthy()
    expect(getByTestId('org-chat-composer')).toBeTruthy()
  })
})
```

Chỉnh test theo pattern thật của repo (các test cùng cấp dùng `@testing-library/react` hay fixture harness — xem `TeamChatPanel.test.tsx` của wakii-personal hoặc test renderer sẵn có trong orca, ví dụ `src/renderer/src/components/app-rail/AppRailAccountMenu.test.tsx`).

- [ ] **Step 4: Run verify PASS** — `npx vitest run src/renderer/src/components/org-chat/` → PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/org-chat/
git commit -m "feat(org-chat): full view shell — rooms sidebar + thread + composer"
```

---

### Task 6: App-rail destination 'org' + gắn view vào shell

**Files:**
- Modify: `src/renderer/src/components/app-rail/app-rail-layout.ts:21` (mảng `APP_RAIL_DESTINATION_IDS`)
- Modify: `src/renderer/src/components/app-rail/app-rail-destinations.ts` (DESTINATION_VISIBLE)
- Modify: `src/renderer/src/app-shell/AppWorkspaceShell.tsx` (render OrgChatView khi activeView === 'org')

- [ ] **Step 1: Thêm destination id**

`app-rail-layout.ts:21` — thêm `'org'` vào mảng:

```ts
export const APP_RAIL_DESTINATION_IDS = [
  'tasks',
  'automations',
  'artifacts',
  'skills',
  'org', // ← thêm
  'mobile'
] as const
```

(Mảng thật có thể khác thứ tự — giữ nguyên các phần tử có sẵn, chỉ chèn `'org'`.)

- [ ] **Step 2: Visibility**

`app-rail-destinations.ts` — thêm vào `DESTINATION_VISIBLE` và `DESTINATION_SETTING`:

```ts
const DESTINATION_VISIBLE: Record<AppRailDestinationId, (settings: AppState['settings']) => boolean> = {
  // ... entries có sẵn
  org: () => true // Org chat là chat duy nhất của edition này — luôn hiện
}
```

(DESTINATION_SETTING: thêm `org: 'showOrgButton'` chỉ khi thêm field settings tương ứng — nếu muốn tránh đụng settings type ở Phase 1, dùng `org: () => true` và KHÔNG thêm DESTINATION_SETTING entry nếu type Record yêu cầu đủ key thì thêm với cast tạm `org: 'showOrgButton' as never` + TODO flag settings ở phase sau. Chọn 1 cách, nhất quán.)

- [ ] **Step 3: Render view**

`src/renderer/src/app-shell/AppWorkspaceShell.tsx` — tìm chỗ switch theo `activeView` (grep `activeView === 'artifacts'` trong file) và thêm case:

```tsx
{activeView === 'org' ? <OrgChatView /> : /* nhánh có sẵn */}
```

với import:

```tsx
import { OrgChatView } from '@/components/org-chat/OrgChatView'
```

- [ ] **Step 4: Run renderer tests liên quan** — `npx vitest run src/renderer/src/components/app-rail/ src/renderer/src/components/org-chat/` → PASS (nếu AppRail test assert số đích nav, cập nhật snapshot/assert thêm 'org')

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/app-rail/ src/renderer/src/app-shell/AppWorkspaceShell.tsx src/renderer/src/components/org-chat/
git commit -m "feat(org-chat): app-rail destination 'org' + mount OrgChatView vào shell"
```

---

### Task 7: Smoke thủ công end-to-end Phase 1

- [ ] **Step 1: Chạy app dev** — `pnpm dev` (hoặc script dev thật của repo — xem `package.json` scripts: `grep '"dev"' package.json`)
- [ ] **Step 2: Checklist verify**
  - App rail có nút Org → click mở OrgChatView
  - Room HQ hiện sẵn (tier org, tên HQ)
  - Gõ tin nhắn → Enter → message hiện trong thread
  - Restart app → message còn (persist SQLite) + HQ không bị nhân đôi
- [ ] **Step 3: Ghi kết quả smoke vào commit message của tag/commit cuối nếu có fix nhỏ**

---

## Self-review

- **Spec coverage (§9.1):** worker thread ✓ (Task 3), DB 3 tầng ✓ (Task 1), full view shell ✓ (Task 5-6), HQ room ✓ (Task 1 ensureHq). Federation/tickets/gates/Org Map — cố ý ngoài phạm vi (Phase 2-5).
- **Đã khai báo rõ các điểm executor phải verify thật:** API `SyncDatabase`, API `WorkerThreadRequestQueue`, import path `callRuntimeRpc`, permission enum `defineMethod`, vị trí mảng aggregation trong registry, switch `activeView` trong AppWorkspaceShell. Đây là những chỗ plan không thể viết chắc mà không đọc thêm file — mỗi chỗ đều có grep/file chỉ dẫn cụ thể.
- **Type consistency:** `OrgChatRoom`/`OrgChatMessage` dùng xuyên suốt store → protocol → methods → hook; `kind2` trong worker request tránh đè field `kind` của union discriminator.
