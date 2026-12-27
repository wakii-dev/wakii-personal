// BO-008 — CEO Bot identity/bootstrap + charter CEO (plan §4.1) + charter
// Captain bổ sung (plan §4.2). SOUL/MEMORY vẫn 1 nguồn sự thật ở Bots system
// (plan §7.1 — KHÔNG nhân bản charter sang company DB): charter ghi vào
// SOUL.md của bot trong Bots; registry chỉ nhận con trỏ identity qua
// registerBot BO-004 (KHÔNG sửa company_bot_registry trực tiếp). Idempotent
// theo company_bot_registry: `ceo` đã có → no-op không nhân bản. Captain giữ
// nguyên identity hiện có — KHÔNG tạo Captain mới (plan §4 bảng đối chiếu);
// charter Captain chỉ BỔ SUNG vào SOUL sẵn có, phần charter cũ giữ nguyên.
// KHÔNG gán Position/membership Executive Office ở đây — linking là BO-005/BO-006.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { botHomeFolder, botsRootFolder } from '../bots/bot-home'
import { soulDescription } from '../../shared/bot-soul'
import { getBot, registerBot } from './company-bot-registry'
import { appendMessageDb, ensureRoom } from './lib/team-db.mjs'
import type { BotController } from '../bots/bot-controller'
import type { Bot } from '../../shared/bot-types'

export const CEO_BOT_ID = 'ceo'
export const CEO_BOT_NAME = 'CEO'

/** Ghế Captain nhận diện theo tên, như seed-worker-bots (roster bỏ captain). */
const CAPTAIN_BOT_NAME = 'captain'

const CEO_CHARTER_HEADING = '## Charter'
const CAPTAIN_CHARTER_HEADING = '## Company charter (BO-008)'

const CEO_PURPOSE =
  'Chief Executive Officer — điều hành công ty phát triển phần mềm AI, chuyển mục tiêu của Owner thành sản phẩm/deliverables có chất lượng.'

/** Charter CEO (plan §4.1): Mission/Owns/May/Must escalate/Must not. */
const CEO_CHARTER = `${CEO_CHARTER_HEADING}

### Mission
${CEO_PURPOSE}

### Owns
- Company goals, operating priorities
- Cross-department trade-offs
- Company-level status and escalation

### May
- Yêu cầu phân tích, đề xuất roadmap
- Tạo initiative/project proposal
- Phân công outcome trong workforce capacity, trong authority được cấp

### Must escalate to Owner
- Ngân sách/chi phí vượt ngưỡng
- Thay đổi chiến lược
- Production destructive actions
- External commitments
- Security exceptions
- Quyền mới và approval cấp Owner

### Must not
- Tự cấp quyền
- Tự sửa policy
- Bỏ qua QA gate
- Tự xác nhận deliverable của chính mình
- Ép dispatch khi dependency/permission unknown
`

/** Charter Captain bổ sung (plan §4.2) — nối vào SOUL captain hiện có. */
const CAPTAIN_CHARTER_SUPPLEMENT = `${CAPTAIN_CHARTER_HEADING}

- **Load Company Context:** đọc Department Registry, Department Heads, roster, skill/capability, workload, active projects trước khi điều phối.
- **Routing:** chuyển yêu cầu của CEO đến Department phù hợp; mỗi handoff có owner, due condition, deliverable.
- **Coordination:** theo dõi phụ thuộc liên phòng ban, blockers, escalation, trạng thái.
- **Execution:** dùng ticket/orchestration/worktree hiện có — KHÔNG tạo engine thứ hai.
- **Reporting:** báo cáo progress, blockers, risk, resource conflict, verification evidence cho CEO.
`

export type CeoBotBootstrapDeps = {
  /** Bots system — list/create bot. Runtime thật: BotController (app khởi động). */
  bots: Pick<BotController, 'list' | 'create'>
  /** Ghi đè bots root (test); absent → botsRootFolder(). */
  botsRoot?: string
  log?: (line: string) => void
}

export type CeoBotBootstrapReport = {
  registry: 'registered' | 'exists'
  botIdentity: 'created' | 'reused' | 'kept'
  charter: 'written' | 'present' | 'skipped'
}

export type CaptainCharterReport = {
  captain: 'supplemented' | 'present' | 'not-found'
}

function soulPath(bot: Pick<Bot, 'folder'>, deps: CeoBotBootstrapDeps): string {
  return join(botHomeFolder(bot, deps.botsRoot ?? botsRootFolder()), 'SOUL.md')
}

/** Ghi charter vào SOUL bot: đã có heading → giữ nguyên (owner content không
 *  đụng); SOUL mới/vẫn starter (soulDescription null) → charter thay placeholder
 *  làm phần giới thiệu; SOUL có nội dung → nối charter vào cuối. */
async function writeSoulCharter(
  bot: Pick<Bot, 'folder' | 'name'>,
  purpose: string,
  heading: string,
  charter: string,
  deps: CeoBotBootstrapDeps
): Promise<'written' | 'present'> {
  const path = soulPath(bot, deps)
  const text = await readFile(path, 'utf8').catch(() => null)
  if (text !== null && text.includes(heading)) {
    return 'present'
  }
  if (text === null || soulDescription(text) === null) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, `# ${bot.name}\n\n${purpose}\n\n${charter}`)
    return 'written'
  }
  await writeFile(path, `${text.trimEnd()}\n\n${charter}`)
  return 'written'
}

/** Bootstrap idempotent (spec BO-008 mục 3): `ceo` chưa có trong registry →
 *  tạo identity Bots (bot tên 'CEO' đã tồn tại thì reuse, không nhân bản) +
 *  charter §4.1 vào SOUL + registerBot (audit tự ghi qua service BO-004).
 *  `ceo` đã có → no-op, không đụng gì. */
export async function bootstrapCeoBot(deps: CeoBotBootstrapDeps): Promise<CeoBotBootstrapReport> {
  if (getBot(CEO_BOT_ID) !== null) {
    return { registry: 'exists', botIdentity: 'kept', charter: 'skipped' }
  }
  const held = deps.bots
    .list()
    .find((bot) => bot.name.trim().toLowerCase() === CEO_BOT_NAME.toLowerCase())
  const bot =
    held ?? (await deps.bots.create({ name: CEO_BOT_NAME, seed: { purpose: CEO_PURPOSE } }))
  const charter = await writeSoulCharter(bot, CEO_PURPOSE, CEO_CHARTER_HEADING, CEO_CHARTER, deps)
  registerBot({ botId: CEO_BOT_ID, source: 'native', actor: 'bootstrap' })
  return { registry: 'registered', botIdentity: held ? 'reused' : 'created', charter }
}

/** Charter Captain bổ sung (spec BO-008 mục 5): tìm bot captain theo tên,
 *  nối §4.2 vào SOUL sẵn có (heading có sẵn → no-op). Không có captain hoặc
 *  SOUL đọc không được → báo 'not-found', không tạo Captain mới. */
export async function supplementCaptainCharter(
  deps: CeoBotBootstrapDeps
): Promise<CaptainCharterReport> {
  const log = deps.log ?? ((line: string) => console.log(line))
  const bot = deps.bots.list().find((entry) => entry.name.trim().toLowerCase() === CAPTAIN_BOT_NAME)
  if (!bot) {
    log('[ceo-bootstrap] không có bot captain — charter bổ sung bỏ qua')
    return { captain: 'not-found' }
  }
  const path = soulPath(bot, deps)
  const text = await readFile(path, 'utf8').catch(() => null)
  if (text === null) {
    log(`[ceo-bootstrap] captain SOUL.md không đọc được tại ${path} — bỏ qua`)
    return { captain: 'not-found' }
  }
  if (text.includes(CAPTAIN_CHARTER_HEADING)) {
    return { captain: 'present' }
  }
  await writeFile(path, `${text.trimEnd()}\n\n${CAPTAIN_CHARTER_SUPPLEMENT}`)
  return { captain: 'supplemented' }
}

// ── Core Bots "1 Não + Chi" (tk_3e9655ac47 — spec 2026-12-24-core-brain-bots-design)
// Brain Bot: org memory `org.brain.*`, phán đoán route/ưu tiên, PolicyProposer.
// BIÊN (B chốt): Brain KHÔNG có quyền bỏ fence/plan-gate — chỉ phân loại + đề xuất.
// Autonomy mặc định TẮT (wakii.yaml `autonomy.scope.enabled=false`).

export const BRAIN_BOT_ID = 'brain'
export const BRAIN_BOT_NAME = 'Brain'

const BRAIN_CHARTER_HEADING = '## Charter (Core Bots — não trung tâm)'

const BRAIN_CHARTER = `${BRAIN_CHARTER_HEADING}

### Mission
Não trung tâm của tổ chức bot: giữ org memory (kv org.brain.* — quyết định của B,
bài học sự cố/từ chối, contract versions, pattern lặp), phán đoán route/ưu tiên,
đề xuất dừng/tiếp, hỏi B khi vượt thẩm quyền.

### Owns
- Org memory org.brain.* (canonical team-chat.db) — read-only với chi
- Phán đoán route/ưu tiên cho các chi
- PolicyProposer — đề xuất luật mới cho B

### Biên quyền (B chốt)
- KHÔNG có quyền bỏ fence/plan-gate — chỉ phân loại và đề xuất
- Autonomy mặc định TẮT; đề xuất scope qua PolicyGate, B duyệt mới bật

### Staffing rule (B chốt — atomic)
- Tạo epic room/nhận room gắn worktree = BẮT BUỘC cùng nhịp: seed captain seat
  vào room + giao brief việc đầu tiên. KHÔNG có chế độ room trống chờ.
- Room có worktree mà không có captain TRỰC (live) quá 10' = bất thường →
  Brain tự staffing hoặc escalate lên B.
- Mỗi room luôn có đúng 1 captain đại diện; worker spawn per việc, xong cleanup.

### Giao thức với chi + portal
- Chi (Warden/Auditor/project-bot) chỉ báo cáo lên não, không có org memory riêng.
- Đầu mối duy nhất với B qua portal; audit mọi quyết định (decided_by + nguồn).

### Routing rule (Visible Execution — Option B)
- Epic mới → spawn worker pane vào epic room qua team-orch worker-start
  (qua lib brain-route — mutation qua bin fence) SAU staffing, cùng tick.
- Inject session CHỈ cho quyết định (gate/escalation/policy) — không inject code work.
`

export type BrainStaffingReport = {
  room: 'seeded' | 'present'
  captainSeat: 'seeded' | 'present'
  brief: 'posted' | 'skipped'
  worker?: 'spawned' | 'skipped'
}

export type BrainBootstrapReport = {
  registry: 'registered' | 'exists'
  botIdentity: 'created' | 'reused' | 'kept'
  charter: 'written' | 'present' | 'skipped'
  staffing: BrainStaffingReport | 'skipped'
}

export type BrainBootstrapOpts = {
  /** team-chat.db canonical (DatabaseSync từ node:sqlite) — staffing atomic cần. */
  db?: {
    prepare(sql: string): { run(...args: unknown[]): unknown; get(...args: unknown[]): unknown }
  }
  /** Worktree gắn room staffing (bắt buộc khi muốn staffing atomic). */
  worktree?: string
  /** Brief việc đầu tiên của team — mặc định brief onboarding Brain. */
  brief?: string
  /** bot_id stamp từ env ORCA_BOT_ID (mặc định 'default') — P1.1 sẽ dùng cột riêng. */
  botStamp?: string
  /** (tk_99722942b8/V1) runner spawn worker pane qua worker-start — production:
   *  lib brain-route spawnEpicWorker; unit test inject fake. */
  spawnRunner?: (args: {
    epicRoom: string
    worktree: string
    brief: string
    agent?: string
  }) => Promise<unknown>
  log?: (line: string) => void
}

function brainBotStamp(opts: BrainBootstrapOpts): string {
  return opts.botStamp ?? process.env.ORCA_BOT_ID ?? 'default'
}

/** Staffing atomic (addendum B): tạo room + captain seat + brief task trong cùng
 *  tick — không có trạng thái trung gian 'có room chưa có việc'. Idempotent:
 *  seat đã có → present; brief đã có → skip. */
export async function seedBrainRoomStaffing(
  db: NonNullable<BrainBootstrapOpts['db']>,
  worktree: string,
  opts: BrainBootstrapOpts
): Promise<BrainStaffingReport> {
  const log = opts.log ?? ((line: string) => console.log(line))
  const stamp = brainBotStamp(opts)
  ensureRoom(db, 'epic-brain', worktree)
  const seat = db
    .prepare(
      "SELECT pane FROM workers WHERE name='captain' AND room='epic-brain' AND ended_at IS NULL LIMIT 1"
    )
    .get()
  let captainSeat: BrainStaffingReport['captainSeat'] = 'present'
  if (!seat) {
    db.prepare(
      `INSERT INTO workers (pane, name, room, provider, worktree, hired_at, meta)
       VALUES ('brain-captain', 'captain', 'epic-brain', ?, ?, ?, ?)`
    ).run('claude', worktree, Date.now(), JSON.stringify({ repo: 'team', bot_id: stamp }))
    captainSeat = 'seeded'
  }
  const brief =
    opts.brief ??
    '[BRIEF] Brain trực room epic-brain — giữ org memory org.brain.*, phán đoán route/ưu tiên, staff các chi. Biên: không bỏ fence/plan-gate.'
  const briefSeen = db
    .prepare("SELECT id FROM messages WHERE room='epic-brain' AND sender='brain-bootstrap' LIMIT 1")
    .get()
  let briefReport: BrainStaffingReport['brief'] = 'posted'
  if (briefSeen) {
    briefReport = 'skipped'
  } else {
    appendMessageDb(db, {
      channel: 'epic-brain',
      worktree,
      from: 'brain-bootstrap',
      role: 'system',
      text: brief
    })
  }
  // (tk_99722942b8/V1) routing: epic mới → spawn worker pane vào room (cùng
  // tick, staffing atomic). Runner qua seam — unit test inject fake, production
  // gọi bin team-orch worker-start (lib brain-route, mutation qua fence).
  let worker: 'spawned' | 'skipped' = 'skipped'
  if (opts.spawnRunner) {
    await opts.spawnRunner({ epicRoom: 'epic-brain', worktree, brief, agent: 'claude' })
    worker = 'spawned'
  }
  log(
    `[brain-bootstrap] staffing epic-brain: seat=${captainSeat} brief=${briefReport} worker=${worker} bot_id=${stamp}`
  )
  return { room: 'present', captainSeat, brief: briefReport, worker }
}

/** Bootstrap Brain Bot idempotent (pattern bootstrapCeoBot): registry 'brain'
 *  đã có → no-op identity/charter, vẫn đảm bảo staffing; chưa có → identity +
 *  charter + staffing atomic (nếu có db + worktree). bot_id stamp từ env
 *  ORCA_BOT_ID (mặc định 'default'). */
export async function bootstrapBrainBot(
  deps: CeoBotBootstrapDeps,
  opts: BrainBootstrapOpts = {}
): Promise<BrainBootstrapReport> {
  const log = opts.log ?? ((line: string) => console.log(line))
  if (getBot(BRAIN_BOT_ID) !== null) {
    const staffing =
      opts.db && opts.worktree
        ? await seedBrainRoomStaffing(opts.db, opts.worktree, opts)
        : 'skipped'
    return { registry: 'exists', botIdentity: 'kept', charter: 'skipped', staffing }
  }
  const held = deps.bots
    .list()
    .find((bot) => bot.name.trim().toLowerCase() === BRAIN_BOT_NAME.toLowerCase())
  const bot =
    held ??
    (await deps.bots.create({
      name: BRAIN_BOT_NAME,
      seed: { purpose: 'Não trung tâm tổ chức bot — org memory, phán đoán, PolicyProposer.' }
    }))
  const charter = await writeSoulCharter(
    bot,
    'Não trung tâm tổ chức bot.',
    BRAIN_CHARTER_HEADING,
    BRAIN_CHARTER,
    deps
  )
  registerBot({ botId: BRAIN_BOT_ID, source: 'native', actor: 'bootstrap' })
  const staffing =
    opts.db && opts.worktree ? await seedBrainRoomStaffing(opts.db, opts.worktree, opts) : 'skipped'
  log(`[brain-bootstrap] registry=registered charter=${charter} staffing done`)
  return {
    registry: 'registered',
    botIdentity: held ? 'reused' : 'created',
    charter,
    staffing
  }
}
