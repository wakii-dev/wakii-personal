# Team-chat panel → viewer mỏng AgentOS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cắt hết tính năng team-chat hệ cũ khỏi app Orca, panel còn viewer mỏng (rooms/messages/gửi tin/gate card), room có captain terminal trực room, worktree tạo kèm room, gate duyệt inline qua portal session.

**Architecture:** 1 db team-chat duy nhất qua seam `ORCA_APP_DATA` (đã fix `b181046fcc3`). Panel đọc qua worker tick thu gọn (slots tail/rooms); mutation duy nhất = resolve gate qua portal api `:8080` với webview session. Worker trong room được captain wake qua orchestration dispatch (sẵn có) — panel không đụng.

**Tech Stack:** Electron main (TS) + worker thread (tick loop) + React renderer; node:sqlite (team-chat.db); FastAPI portal (agentos repo) + React FE (ui-v2).

**Spec:** `docs/superpowers/specs/2026-12-24-team-chat-panel-agentos-design.md` (argonaut)

## Global Constraints

- Mọi commit argonaut: `typecheck:node` xanh trước commit; message conventional tiếng Việt, KHÔNG trailer AI ngoài `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Xoá theo cụm — sau MỖI task build phải xanh: `npm run typecheck:node` + `npx vitest run` cho test của file đụng (pattern repo: `npm run check:changed` nếu có).
- Không đụng `config/team-chat-kit/` (kit CLI cho bots — bản copy song song, bots đang dùng).
- agentos: ruff (py312, line-length 100) + `make test` PG (`AGENTOS_TEST_PG_URL=postgresql://localhost:5432/agentos_dev`); UI copy qua `t()` (ADR-0100); AGENTOS_STATUS_SKIP cho commit không issue.
- Plan-gate: mọi edit code argonaut phải có gate approved theo worktree (`team-chat plan` từ worktree + resolve qua portal/MCP captain).
- Đường db: `$ORCA_APP_DATA/team-chat/team-chat.db` — KHÔNG dùng `app.getPath('userData')` trực tiếp cho team-chat.

---

### Task 1: Migration v24 — rooms.captain_session_id (argonaut)

**Files:**

- Modify: `src/main/team-chat/lib/team-db-schema.mjs` (sau entry `version: 23` ở ~line 580)
- Modify: `src/main/team-chat/lib/team-db.mjs` (`upsertRoom` :361, `upsertRoomFull` :541, `loadRoomsDb` :566, `roomToRow`)
- Test: thêm case vào test hiện hành của team-db (grep file `team-db*.test.*` trong `lib/`)

**Interfaces:**

- Produces: cột `rooms.captain_session_id TEXT` (nullable); `upsertRoomFull(db, {…, captainSessionId?: string|null})`; `loadRoomsDb` trả meta kèm `captainSessionId`.

- [ ] **Step 1: Thêm migration v24**

```js
// Room captain — agent điều phối trực room (terminal orca session, không tạo bot mới)
{
  version: 24,
  sql: `ALTER TABLE rooms ADD COLUMN captain_session_id TEXT;`,
}
```

- [ ] **Step 2: Nối cột qua 3 seam ghi/đọc**

Trong `roomToRow` thêm `captainSessionId: r.captainSessionId ?? null`; 2 câu `INSERT INTO rooms` thêm cột `captain_session_id` + giá trị `?`; `ON CONFLICT DO UPDATE SET captain_session_id=excluded.captain_session_id`; `loadRoomsDb` thêm `captainSessionId: r.captain_session_id ?? null` vào object trả về.

- [ ] **Step 3: Test migration + round-trip**

Test mới (theo pattern test hiện hành của team-db): `initTeamDb(tmp)` → assert `PRAGMA table_info(rooms)` chứa `captain_session_id` → `upsertRoomFull` với `captainSessionId: 'sess-1'` → `loadRoomsDb` trả đúng `captainSessionId === 'sess-1'`.

Run: `npx vitest run src/main/team-chat/lib` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/main/team-chat/lib/team-db-schema.mjs src/main/team-chat/lib/team-db.mjs
git commit -m "feat(team-chat): migration v24 rooms.captain_session_id — captain trực room"
```

### Task 2: Cắt renderer sections + search + profile + room-status (argonaut)

**Files:**

- Delete: `AutonomyPanel.tsx`, `autonomy-form.tsx`, `autonomy-countdown.ts`, `MissionControl.tsx`, `TicketsView.tsx`, `SettingsDrawer.tsx`, `settings-sections.tsx`, `settings-sections-rows.tsx`, `member-card-section.tsx`, `worker-profile.tsx`, `bot-seat-section.tsx`, `room-meta-section.tsx`, `search-filter.fixture.tsx`, `Sf4Components.test.tsx`, `bot-seat-section.test.tsx`, `captain-section-adopt.test.tsx`, `member-card-memory.test.tsx`, `member-card-section.test.tsx`, `worker-profile.test.tsx`, `settings-member-card.fixture.tsx`, `message-digest.fixture.tsx` — tất cả trong `src/renderer/src/components/right-sidebar/team-chat/`
- Modify: `TeamChatPanel.tsx` — xoá imports :7-11,:31; state `section`/`roomStatus`/`profileName`/`searchQ`/`searchFilters`/`searchRows`/`searchPendingRef` (:47-59,:69); effects :126-142,:144-152 (giữ phần `setOlder`/stick), khối autonomy countdown :157-190, `useRoomSearch` :201, scroll-effect theo section :228-237 (collapse về stick-reset), `onCreateRoom` :333-346 + CTA card :351-352 (create room chuyển về worktree flow — Task 6), `<SectionTabs>` :359-366, profile popup :367-369, `<SearchBar>` :373-380, section branches :393-396; chỉ render chat pane
- Modify: `chat-pane-widgets.tsx` — xoá `SectionTabs` :73-136, `SearchBar` :157-263, import `TeamChatSearchRow` :16
- Modify: `TeamChatPanel.fixture.tsx` — xoá import AutonomyPanel :4, fixture autonomyCatalog :142-170, stub `getRoomStatus` :66
- Modify: `TeamChatPanel.test.tsx` — xoá cases section tabs (:299-312), roomStatus badge (:329-340), settings (:468-589), CTA/roomCmd (:278-297); stubs `getRoomStatus` (:641,:692,:747)
- Modify: `TeamChatPanel.tsx` props của message-item: bỏ `mmLivePath` (đổi thành `undefined`) — mindmap live chip rơi fallback `mindmapPathOf`
- Modify: `src/preload/api/team-chat-api.ts` + `team-chat-bridge.ts` — xoá `getRoomStatus`, `getAutonomySettings`, `setAutonomySettings`, `searchReq`, `getSearchRes`, seat/linear/settings channels (bridge :20-46 trừ `pageReq/getPageRes`)

**Interfaces:**

- Produces: `TeamChatPanel` chỉ còn props `isVisible`; IPC surface renderer còn: `getTail, getRooms, getProjects, send, pageReq, getPageRes, status, pollNow, sendDraft` (tên giữ nguyên).

- [ ] **Step 1: Xoá file delete-list + trim TeamChatPanel/chat-pane-widgets/fixture/test như trên**
- [ ] **Step 2: Trim preload 2 file**

Run: `npm run typecheck:web 2>&1 | tail -3` — Expected: ✓ no type errors (27k files). Nếu lỗi import treo → xử lý từng lỗi (chỉ được là file trong delete-list đã xoá).

- [ ] **Step 3: Test còn sống**

Run: `npx vitest run src/renderer/src/components/right-sidebar/team-chat/TeamChatPanel.test.tsx` — Expected: PASS (cases chat pane).

- [ ] **Step 4: Commit**

```bash
git add -A src/renderer/src/components/right-sidebar/team-chat src/preload/api/team-chat-api.ts src/preload/api/team-chat-bridge.ts
git commit -m "refactor(ui): cắt autonomy/mission/tickets/settings/search khỏi panel team-chat — viewer mỏng (spec 2026-12-24)"
```

### Task 3: Cắt main worker tick + autonomy worker + bot-mention (argonaut)

**Files:**

- Modify: `src/main/team-chat/team-chat-worker-tick.ts` — xoá imports :21-26; call sites :241-247,:253-257,:292-297; state fields `lastRoomCmdAt/lastSnoozePushAt/lastDigestAt/lastSeatMemoryAt/lastSearchResSig` (:46-58,:69-78). Giữ: `consumeOwnerSlot`, `consumePageReq`, `publishTail`, `publishRooms`, Phase-B publishers :269-284, router :288-300 trừ 2 dòng bot-mention
- Modify: `src/main/team-chat/team-chat-worker-router.ts:9` — xoá import `isKillSwitchMessage` từ `lib/autonomy-captain.mjs`; inline helper (2 nhánh so chuỗi `"[KILL"` prefix) vào router.ts kèm comment nguồn
- Delete (cụm sections): `team-chat-worker-room-cmd.ts`, `team-chat-worker-snooze-section.ts`, `team-chat-worker-digest-section.ts`, `seat-memory-tick-section.ts`, `team-chat-worker-search-section.ts` + test cùng tên
- Delete (cụm autonomy worker): `team-chat-worker-autonomy.ts` (nếu tồn tại — grep), `team-chat-worker-cron.ts`, `team-chat-worker-cron-dispatch.ts`, `team-chat-worker-poll.ts`, `team-chat-worker-watchdog.ts` (nếu chỉ phục vụ autonomy — verify importers trước xoá), `lib/autonomy-captain.mjs`, `lib/autonomy-cron-loop.mjs`, `lib/autonomy-cron-decide.mjs`, `lib/autonomy-ceo-profile.mjs`, `lib/autonomy-handoff.mjs` + tests của chúng
- Delete (cụm bot-mention): `bot-mention-prod.ts`, `bot-mention-hold-ack.ts`, `bot-mention-handoff-host.ts`, `bot-mention-tick-section.ts`, `bot-open-items-poll-section.ts`, `ipc/team-chat-bot-mention-host.ts` + tests
- Modify: `team-chat-worker-entry.ts` — xoá `createAutonomyWorker` :84-85, `setBotMentionHandoffEmit` :14,:89-91, param `autonomyTick` của `startTeamChatTickLoop` (tick.ts:303-327 bỏ param)
- Modify: `team-chat-worker-host.ts` — xoá option `onBotMentionHandoff` + branch `bot-mention-handoff` (:30-38,:79-98,:174-177) + passthrough ở `startTeamChatBuiltinHost`
- Modify: `ipc/register-core-handlers/register-team-chat-builtin.ts` — bỏ arg 3 `createTeamChatBotMentionHost(runtime)` :27-33 + import :12
- Modify: `lib/team-db-tickets.mjs` — bỏ import/re-export từ `bot-mention-handoff-host.ts` (grep `autonomyTicketIdFromText` — inline nếu còn caller sống)

**Interfaces:**

- Produces: `runTeamChatTick(bridge, state?)` không còn param autonomyTick; `startTeamChatTickLoop` signature giảm 1 param; `runTeamChatTick` giữ export tên nguyên.

- [ ] **Step 1: Verify trước khi xoá — không còn ai import lib autonomy ngoài cụm slated**

Run: `grep -rn "autonomy-captain\|autonomy-cron\|autonomy-ceo\|autonomy-handoff\|bot-mention" src/main src/cli src/preload --include="*.ts" --include="*.mjs" -l | grep -v test | sort`
Expected: chỉ còn file slated + tick.ts + entry.ts + host.ts + router.ts + register-team-chat-builtin.ts + team-db-tickets.mjs. File nào ngoài danh sách → DỪNG, báo lại trước khi xoá.

- [ ] **Step 2: Xoá + trim theo danh sách trên**

Run: `npm run typecheck:node 2>&1 | tail -3` — Expected: ✓ no type errors.

- [ ] **Step 3: Test tick còn sống**

Run: `npx vitest run src/main/team-chat/team-chat-worker-tick.test.ts src/main/team-chat/team-chat-worker-router.test.ts 2>&1 | tail -5` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add -A src/main/team-chat src/main/ipc
git commit -m "refactor(main): cắt autonomy worker + bot-mention + tick sections hệ cũ — tick còn tail/rooms/pages (spec 2026-12-24)"
```

### Task 4: Cắt IPC handlers hệ cũ + roomCmd (argonaut)

**Files:**

- Modify: `src/main/ipc/team-chat.ts` — xoá `registerTeamChatParityHandlers` :27,:61-63; `registerTeamChatSeatHandlers` :29,:64-65; `isSeatMemoryClaimed` :33; search handlers :82-83,:213-258; autonomy settings :84-85,:259-290; linear catalog :15,:319-321; `getRoomStatus` :163-174 + `getWorkerProfile` :176-184 (renderer đã cắt); `roomCmd` :102-131 (create room chuyển worktree flow)
- Delete: `team-chat-parity-handlers.ts`, `team-chat-seat-handlers.ts`, `register-team-chat-linear-catalog.ts`, `team-chat-room-create.ts` (giờ chỉ còn dùng cho IPC — helpers `roomIdForWorktree`/`ensureRoom` Task 6 dùng lại từ team-db.mjs), `ipc/team-chat.test.ts` cases tương ứng, `seat-ipc.test.ts`, `seat-hardening.test.ts`
- Modify: `src/preload/api/team-chat-api.ts` + bridge — xoá tên còn lại: `roomCmd`, `getRoomStatus`, `getWorkerProfile`, `createRoom`, `listRoomsByWorktree`, `listRoomsByGroup`, `getLinearCatalog`, `getAppSettings`, `setAppSettings`, `captainCmd`, seat channels
- Modify: `ipc/register-core-handlers/register-team-chat-builtin.ts` — bỏ `registerTeamChatRoomCreateHandlers` (import từ `../team-chat-room-create` nếu có — grep)

**Interfaces:**

- Produces: IPC team-chat còn lại: `getTail, getRooms, getProjects, status, send, pollNow, pageReq, getPageRes, getTickets, getProviders` + room-create đã xoá.

- [ ] **Step 1: Trim + xoá theo danh sách; grep còn rót**

Run: `grep -rn "roomCmd\|seatHome\|captainCmd\|getLinearCatalog\|searchReq\|AutonomySettings" src/renderer src/preload src/main/ipc --include="*.ts" --include="*.tsx" | grep -v test` — Expected: rỗng.

- [ ] **Step 2: Typecheck + test**

Run: `npm run typecheck:node 2>&1 | tail -3 && npx vitest run src/main/ipc 2>&1 | tail -5` — Expected: ✓ + PASS.

- [ ] **Step 3: Commit**

```bash
git add -A src/main/ipc src/preload/api
git commit -m "refactor(ipc): cắt roomCmd/seats/parity/linear/search IPC — panel chỉ còn tail/rooms/pages/send/gate (spec 2026-12-24)"
```

### Task 5: Worktree → room bất biến (argonaut)

**Files:**

- Modify: `src/main/runtime/rpc/methods/workspaces/worktree.ts:115` (handler `worktree.create`) — sau khi `createWorktreeWithStartupAgent` thành công: insert room

```ts
// Spec 2026-12-24 — worktree luôn đi kèm room chat (bất biến, B chốt).
try {
  withTeamDb((db) => {
    ensureRoom(db, roomId, wtPath)
  })
} catch {
  // room lỗi không cản worktree — watchdog agentos INV worktree_stale báo thiếu
}
```

với `roomId` = basename worktree path (quy ước `epic-*` của harness khớp `open_room_for_worktree` name[:32]), import `withTeamDb` từ `../team-chat/lib/team-db.mjs` (đường đúng theo vị trí file — verify relative), `ensureRoom` cùng nguồn (đã có ở `lib/team-db.mjs:294`).

- [ ] **Step 1: Nối insert như trên; idempotent qua ensureRoom (INSERT OR IGNORE style hiện hành)**

Run: `grep -n "export function ensureRoom" src/main/team-chat/lib/team-db.mjs` — Expected: có (:294), đọc signature trước khi dùng.

- [ ] **Step 2: Test (persistence/migrations — được phép test theo AGENTS.md)**

Test theo pattern test hiện hành của rpc worktree create (grep `worktree.create` trong `src/main/runtime/rpc/**.test.ts`): gọi handler với runtime giả → assert bảng rooms có row worktree mới. Nếu harness test RPC quá nặng → test seam riêng: gọi trực tiếp đoạn insert qua helper mới `ensureRoomForWorktree(db, wtPath)` tách ra từ Step 1.

Run: `npx vitest run src/main/runtime/rpc/methods/workspaces 2>&1 | tail -5` — Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/main/runtime/rpc/methods/workspaces/worktree.ts src/main/team-chat/lib/team-db.mjs
git commit -m "feat(worktree): tạo worktree luôn mở room team-chat — bất biến spec 2026-12-24"
```

### Task 6: Gate card panel — IPC gate status + resolve qua portal session (argonaut)

**Files:**

- Create: `src/main/team-chat/team-chat-gate-bridge.ts` — 2 IPC: `teamChat:gateStatus` (đọc gates db theo id) + `teamChat:gateResolve` (POST portal)
- Modify: `src/main/ipc/team-chat.ts` — đăng ký 2 handler mới
- Modify: `src/preload/api/team-chat-api.ts` + bridge — thêm `gateStatus(gateId)`, `gateResolve(gateId, resolution)`
- Create: `src/renderer/src/components/right-sidebar/team-chat/GateCard.tsx`
- Modify: `TeamChatPanel.tsx` — render GateCard cho tin `[PLAN] (gate <id>)` pending
- Create: `src/main/team-chat/portal-session.ts` — webview login portal

**Interfaces:**

- Produces (main, dùng chung renderer):
  - `gateStatus(gateId: string): Promise<{status: 'pending'|'approved'|'rejected'|'unknown'}>`
  - `gateResolve(gateId: string, resolution: 'Duyệt'|'Từ chối'): Promise<{ok: boolean; wakeBotId?: string|null}>`
- Portal session: module giữ cookie session portal (partition persist `persist:portal`), `ensurePortalSession(parentWindow): Promise<string baseUrl>` — mở BrowserWindow `portalUrl + '/auth/login'` khi fetch `GET /auth/me` trả 401.

- [ ] **Step 1: portal-session.ts**

```ts
// Session portal cho mutation duyệt gate — cookie persist trong app partition.
// Không lưu password; login là tay qua webview.
import { BrowserWindow } from 'electron'

const PORTAL_URL = process.env.AGENTOS_PORTAL_URL || 'http://localhost:8080'
let win: BrowserWindow | null = null

async function hasSession(): Promise<boolean> {
  try {
    const res = await fetch(`${PORTAL_URL}/auth/me`, { headers: cookieHeader() })
    return res.ok
  } catch {
    return false
  }
}

function cookieHeader(): Record<string, string> {
  // cookies của partition 'persist:portal' — đọc qua session.defaultSession
  const ses = BrowserWindow.getAllWindows()[0]?.webContents?.session
  return {} // Step 1b nối: ses.cookies.get({ url: PORTAL_URL }) → Cookie header
}

export async function ensurePortalSession(): Promise<string> {
  if (await hasSession()) return PORTAL_URL
  win?.close()
  win = new BrowserWindow({ width: 420, height: 560, title: 'Đăng nhập Portal AgentOS' })
  await win.loadURL(`${PORTAL_URL}/auth/login`)
  await new Promise<void>((resolve) => {
    win!.webContents.session.on?.('changed', async () => {
      if (await hasSession()) resolve()
    })
  })
  win.close()
  win = null
  return PORTAL_URL
}

export async function portalResolveGate(gateId: string, resolution: string) {
  const base = await ensurePortalSession()
  const res = await fetch(`${base}/company/gates/${gateId}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cookieHeader() },
    body: JSON.stringify({ resolution })
  })
  return { ok: res.ok, body: res.ok ? await res.json() : null }
}
```

Step 1b: hoàn thiện `cookieHeader()` bằng `ses.cookies.get({ url: PORTAL_URL })` → map `name=value; …` (fill code thật, không để `{}`).

- [ ] **Step 2: team-chat-gate-bridge.ts**

```ts
// Gate status đọc team-chat.db; resolve relay qua portal (mutation duy nhất của panel).
import { ipcMain } from 'electron'
import { withTeamDbVal } from './lib/team-db.mjs'
import { portalResolveGate } from './portal-session'

export function registerTeamChatGateBridge(): void {
  ipcMain.removeHandler('teamChat:gateStatus')
  ipcMain.removeHandler('teamChat:gateResolve')
  ipcMain.handle('teamChat:gateStatus', (_e, gateId: string) => {
    const row = withTeamDbVal(
      (db) =>
        db
          .prepare("SELECT status FROM gates WHERE id=? AND kind='plan' LIMIT 1")
          .get(String(gateId)) as { status: string } | undefined,
      undefined
    )
    return { status: row?.status ?? 'unknown' }
  })
  ipcMain.handle('teamChat:gateResolve', async (_e, gateId: string, resolution: string) => {
    if (resolution !== 'Duyệt' && resolution !== 'Từ chối') {
      return { ok: false }
    }
    return portalResolveGate(String(gateId), resolution)
  })
}
```

Đăng ký trong `registerTeamChatHandlers` (ipc/team-chat.ts) — gọi `registerTeamChatGateBridge()` cùng chỗ các handler khác.

- [ ] **Step 3: preload 2 file — thêm `gateStatus`, `gateResolve`**

- [ ] **Step 4: GateCard.tsx + nối TeamChatPanel**

```tsx
// Gate card — duyệt plan ngay trong room; resolve qua portal (webview login lần đầu).
import { useEffect, useState } from 'react'

export function GateCard({ gateId, onResolved }: { gateId: string; onResolved: () => void }) {
  const [status, setStatus] = useState<string>('pending')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    window.api.teamChat.gateStatus(gateId).then((r) => setStatus(r.status))
  }, [gateId])
  if (status !== 'pending') return null
  const act = async (resolution: 'Duyệt' | 'Từ chối') => {
    setBusy(true)
    await window.api.teamChat.gateResolve(gateId, resolution)
    setStatus(resolution === 'Duyệt' ? 'approved' : 'rejected')
    setBusy(false)
    onResolved()
  }
  return (
    <div className="team-chat-gate-card" data-testid={`gate-card-${gateId}`}>
      <span>[PLAN] chờ duyệt — gate {gateId}</span>
      <button disabled={busy} onClick={() => act('Duyệt')}>
        Duyệt
      </button>
      <button disabled={busy} onClick={() => act('Từ chối')}>
        Từ chối
      </button>
    </div>
  )
}
```

TeamChatPanel: trong render messages, với tin `kind==='text'` khớp `/\[PLAN\] \(gate ([a-z0-9-]+)\)/` → render `<GateCard gateId={m1} onResolved={refresh} />`.

- [ ] **Step 5: Test seam (không test UI hành vi)**

Test `team-chat-gate-bridge.test.ts`: gateStatus với db giả (pattern `_mk_tc_db` kiểu test bot_detail phía agentos — sqlite tmp) trả pending; gateResolve resolution lạ → `{ok:false}`; resolve đúng → mock `portalResolveGate` (vi.seam) gọi đúng tham số.

Run: `npx vitest run src/main/team-chat/team-chat-gate-bridge.test.ts 2>&1 | tail -3` — Expected: PASS.

- [ ] **Step 6: typecheck + commit**

```bash
npm run typecheck:node && npm run typecheck:web
git add src/main/team-chat/team-chat-gate-bridge.ts src/main/team-chat/portal-session.ts src/main/ipc/team-chat.ts src/preload/api src/renderer/src/components/right-sidebar/team-chat/GateCard.tsx src/renderer/src/components/right-sidebar/team-chat/TeamChatPanel.tsx
git commit -m "feat(panel): gate card duyệt [PLAN] inline qua portal session — mutation duy nhất của panel (spec 2026-12-24)"
```

### Task 7: agentos — PATCH captain + wake theo room + set captain lúc mở room epic + INV worktree_stale

**Files:**

- Modify: `services/api/chat_rooms.py` — route `PATCH /{room_id}/captain` {sessionId}; `send_message` wake đổi sang `captain_session_id` của room, fallback ticket bot
- Modify: `services/api/harness_watch.py` — `open_room_for_worktree` thêm `captain_session_id` param (set từ bot nhận ticket); `watchdog_findings` thêm INV `worktree_stale`
- Test: `services/tests/test_orgs.py` (chat routes) + `services/tests/test_harness.py` (:280 `test_worktree_mở_room_team_chat`)

**Interfaces:**

- Produces: `PATCH /team-chat/{room_id}/captain` body `{"sessionId": "…"}` → `{"room","captainSessionId"}`; INV finding `{"kind":"worktree_stale","severity":"error","room":…}`; wake helper `_wake_room(db_path, room_id, text) -> str | None` trả session id đã wake.

- [ ] **Step 1: Test PATCH captain (failing)**

```python
def test_patch_room_captain_ghi_db(client, tmp_path, monkeypatch):
    import sqlite3
    db = tmp_path / "team-chat.db"
    con = sqlite3.connect(db)
    con.executescript(
        "CREATE TABLE rooms (id TEXT PRIMARY KEY, worktree TEXT, status TEXT,"
        " feature TEXT, repo TEXT, meta TEXT, created_at INTEGER,"
        " captain_session_id TEXT);"
        "INSERT INTO rooms (id, status) VALUES ('epic-tk_abc','open');"
    )
    con.commit(); con.close()
    from services.api import chat_rooms
    monkeypatch.setattr(chat_rooms, "_chat_db", lambda: db)
    r = client.patch("/team-chat/epic-tk_abc/captain", json={"sessionId": "sess-9"})
    assert r.status_code == 200, r.text
    con = sqlite3.connect(db)
    assert con.execute("SELECT captain_session_id FROM rooms WHERE id='epic-tk_abc'").fetchone()[0] == "sess-9"
```

Run: `make test ARGS="services/tests/test_orgs.py -k patch_room_captain -o addopts=\"\""` — Expected: FAIL (404 route chưa có).

- [ ] **Step 2: Route PATCH + validate room tồn tại + audit note**

```python
@router.patch("/{room_id}/captain")
async def set_room_captain(room_id: str, request: Request) -> dict[str, Any]:
    claims = _require_role(request, "tasks.dispatch")
    body = await request.json()
    session_id = str(body.get("sessionId") or "").strip()
    if not session_id:
        raise HTTPException(422, "sessionId bắt buộc")
    db = _chat_db()
    if not db:
        raise HTTPException(503, "team-chat.db không có")
    _sql_write(db, "UPDATE rooms SET captain_session_id=? WHERE id=? AND status='open'",
               (session_id, room_id))
    return {"room": room_id, "captainSessionId": session_id, "decidedBy": claims["sub"]}
```

(sau `room_messages`, import thêm `_sql_write` từ `bot_detail`)

- [ ] **Step 3: Sửa wake trong `send_message` — wake captain room trước, fallback ticket bot**

Đoạn hiện `if room_id.startswith("epic-tk_"):` thay bằng: query `SELECT captain_session_id FROM rooms WHERE id=?` qua `_ro_rows` → nếu có → wake session đó; không có → giữ logic ticket bot cũ. Text wake giữ `[PORTAL] …`.

- [ ] **Step 4: open_room_for_worktree set captain**

Signature `open_room_for_worktree(name, path, repo, feature, captain_session_id: str = "")` — INSERT thêm cột (migration agentos chạy riêng? KHÔNG — cột thuộc team-chat.db wakii; idempotent: nếu db chưa có cột → `ALTER TABLE rooms ADD COLUMN captain_session_id TEXT` guard bằng try/except sqlite3.OperationalError trước INSERT). Caller `harness.py:88` truyền `bot_id` ticket.

- [ ] **Step 5: INV worktree_stale trong watchdog_findings (pattern INV2 harness_watch.py:385-392)**

Worktree mở (từ `orca worktree list` qua RPC — cùng nguồn INV2 dùng để check worktree) mà không có room `status='open'` khớp basename → append `{"kind": "worktree_stale", "severity": "error", "message": f"Worktree {name} chưa có room chat", …}`.

- [ ] **Step 6: Chạy test + lint + commit**

Run: `make test ARGS="services/tests/test_orgs.py services/tests/test_harness.py -o addopts=\"\""` + `ruff check services/api/chat_rooms.py services/api/harness_watch.py`
Expected: PASS. Commit:

```bash
AGENTOS_STATUS_SKIP="spec 2026-12-24 theo hướng dẫn B" git commit -m "feat: room captain (PATCH + wake theo room) + set captain lúc mở room epic + INV worktree_stale"
```

### Task 8: agentos FE — gate card trong ChatRooms

**Files:**

- Modify: `services/ui-v2/src/lib/session.ts` — thêm `resolveGate(gateId, resolution)` (POST `/company/gates/{id}/resolve` — endpoint đã có) + type
- Modify: `services/ui-v2/src/pages/ChatRooms.tsx` — render GateCard cho tin `[PLAN] (gate <id>)` pending
- Modify: `services/ui-v2/src/i18n/en/shell.json` — keys `chat.gate.pending`, `chat.gate.approve`, `chat.gate.reject`
- Test: check FE gates

- [ ] **Step 1: session.ts helper**

```ts
export async function resolveGate(gateId: string, resolution: string): Promise<void> {
  const res = await fetch(`${API_BASE}/company/gates/${gateId}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ resolution })
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail ?? `resolve ${gateId} thất bại`)
  }
}
```

- [ ] **Step 2: ChatRooms.tsx — GateCard inline**

Trong map messages: tin khớp `/\[PLAN\] \(gate ([a-z0-9-]+)\)/` và chưa thấy tin `[GATE]` sau nó → render hàng card dưới tin:

```tsx
const gateId = m.text.match(/\[PLAN\] \(gate ([a-z0-9-]+)\)/)?.[1]
{
  gateId && (
    <div className="bbgo-chip flex gap-2" data-testid={`gate-${gateId}`}>
      <span className="bbgo-muted text-xs">{t(msgs.gatePending)}</span>
      <button className="bbgo-chip" onClick={() => act(gateId, 'Duyệt')}>
        {t(msgs.gateApprove)}
      </button>
      <button className="bbgo-chip" onClick={() => act(gateId, 'Từ chối')}>
        {t(msgs.gateReject)}
      </button>
    </div>
  )
}
```

`act` gọi `resolveGate` xong `fetchRoomMessages(active).then(setMessages)`. Cần biết gate còn pending: gọi `GET /company/gates` hiện có lọc `gateId` (helper `fetchGates` nếu chưa có trong session.ts — grep trước khi thêm).

- [ ] **Step 3: i18n keys + lint + test**

Run: `cd services/ui-v2 && npm run check:fe && npm run test 2>&1 | tail -3` — Expected: PASS.

- [ ] **Step 4: Commit**

```bash
AGENTOS_STATUS_SKIP="spec 2026-12-24 theo hướng dẫn B" git commit -m "feat: ChatRooms render gate card [PLAN] — duyệt ngay trong chat portal"
```

### Task 9: E2E tay với epic bot thật

**Files:** không có — checklist verify.

- [ ] **Step 1: Build argonaut** `npm run build:mac` — exit 0
- [ ] **Step 2: B quit Orca → thay `/Applications/Orca.app` bằng `dist/mac-arm64/Orca.app` → mở lại**
- [ ] **Step 3: Checklist**
  1. Panel thấy đúng room list (epic rooms) — không còn `general`-only
  2. Panel KHÔNG còn tabs Autonomy/Tickets/Mission/Settings, không còn SearchBar, không còn CTA tạo room
  3. Tạo worktree mới (app hoặc CLI) → room xuất hiện trong panel + portal `/team-chat`
  4. Epic bot post `[PLAN]` → gate card hiện trong panel → Duyệt → portal `gate_decisions` có row `decided_by` = user portal → bot wake (tin `[GATE]` vào room, bot post tiếp)
  5. Trả lời room từ portal → captain room nhận wake
  6. Watchdog "Cần bạn" hiện INV `worktree_stale` khi tạo worktree test thủ công không room (xoá room row trong db để mô phỏng)

## Self-review notes

- Spec coverage: cắt renderer (T2) · cắt main (T3,T4) · migration captain (T1) · worktree→room (T5) · gate card panel + portal session (T6) · PATCH captain + wake + INV (T7) · portal FE gate card (T8) · E2E (T9). Đủ theo spec §Kiến trúc/Cắt/Captain/Worktree/Gate card/Portal/Thứ tự.
- roomCmd/CreatedRoom: cắt cả panel lẫn IPC — create room chỉ còn đường worktree.create (T5) và harness epic (đã có).
- `autonomy-handoff.mjs` chết cùng cụm (toàn bộ consumer của nó thuộc cụm xoá) — T3 Step 1 verify grep là chốt chặn.
- Kit CLI không đụng (autonomy kit là bản copy song song cho bot-side, ngoài phạm vi spec).
- Type nhất quán: `captain_session_id` (db) / `captainSessionId` (payload) / `sessionId` (PATCH body) — dùng đúng từng lớp như khai báo.
