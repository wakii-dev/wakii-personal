// A bot per team-chat worker, made once the app has installed: the roster's workers (all but the
// captain) are read from the roster mirror the team-chat plugin writes. Seed exclusive: a bot that
// already holds a worker's name is never re-created — its skill links and SOUL's `Does:` line are
// kept fresh from the mirror instead (owner-written SOUL sections are never touched), and bots
// turned off seeds nothing.
import { existsSync } from 'node:fs'
import { lstat, mkdir, readFile, readlink, rm, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { botHomeFolder } from './bot-home'
import { mascotAvatar } from '../../shared/bot-avatar'
import { BOT_TEMPLATES_CODING } from '../../shared/bots/bot-template-catalog/coding'
import type { BotController } from './bot-controller'
import type { Bot } from '../../shared/bot-types'

/** What the plugin's `roster.json` holds that a bot is seeded from; anything else in it is ignored. */
type RosterMirror = {
  members?: unknown
  teamChat?: { agents?: Record<string, { brief?: unknown; role?: unknown; skills?: unknown }> }
}

export type WorkerBotSeedDeps = {
  bots: Pick<BotController, 'enabled' | 'list' | 'create'>
  /** The team-chat plugin's roster mirror, `<chat dir>/roster.json`. */
  rosterPath: string
  /** The folder a brief's relative path (`.claude/agents/<name>.md`) starts from. */
  home: string
  /** One line per worker. */
  log?: (line: string) => void
  /** Opens the bot's Chat session (create-or-get); a failure warns and never fails the seed. */
  ensureChat?: (botId: string) => Promise<void>
  /** Company skill catalog (Manage Skill) allow-check; absent = every role skill links. */
  skillCatalogAllows?: (skill: string) => boolean
}

export type WorkerBotSeedResult = {
  /** The workers made a bot this run, in roster order. */
  created: string[]
  /** The workers whose name a bot held already. */
  skipped: string[]
}

/** The most a seeded SOUL.md line holds (the bot-create seed's own limits), whole characters only. */
const PURPOSE_MAX = 200
const DOES_MAX = 500

async function readRosterMirror(path: string): Promise<RosterMirror | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'))
    return typeof parsed === 'object' && parsed !== null ? (parsed as RosterMirror) : null
  } catch {
    return null
  }
}

/** The roster's workers: its members named, once each, without the captain. */
function rosterWorkers(roster: RosterMirror): { name: string; title: string }[] {
  const seen = new Set<string>()
  const workers: { name: string; title: string }[] = []
  for (const entry of Array.isArray(roster.members) ? roster.members : []) {
    const name = typeof entry?.nm === 'string' ? entry.nm.trim() : ''
    const key = name.toLowerCase()
    if (!key || key === 'captain' || seen.has(key)) {
      continue
    }
    seen.add(key)
    workers.push({ name, title: typeof entry?.ti === 'string' ? entry.ti : '' })
  }
  return workers
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

function clipped(text: string, max: number): string {
  return Array.from(oneLine(text)).slice(0, max).join('')
}

/** A brief's first description: the one its front matter declares, else its first paragraph that is
 *  not a heading. Null when the brief is missing or unreadable. */
async function briefDescription(path: string): Promise<string | null> {
  const text = await readFile(path, 'utf8')
    .then((read) => read.replace(/\r\n/g, '\n'))
    .catch(() => null)
  if (text === null) {
    return null
  }
  const front = /^---\n([\s\S]*?)\n---/.exec(text)
  // shortcut: a folded (`>` or `|`) description reads as its marker; handle it once a brief uses one
  const declared = front && /^description:[ \t]*(.+)$/m.exec(front[1])
  const line = declared ? declared[1].trim().replace(/^['"]|['"]$/g, '') : ''
  if (line && !/^[>|]$/.test(line)) {
    return line
  }
  const body = front ? text.slice(front[0].length) : text
  const paragraph = body
    .split(/\n\s*\n/)
    .map(oneLine)
    .find((piece) => piece !== '' && !piece.startsWith('#'))
  return paragraph ?? null
}

/** A link-name-safe skill name (a mirror value is config, but a link lands in the filesystem). */
const SKILL_NAME = /^[a-zA-Z0-9][a-zA-Z0-9-]*$/

/** The role's skills: the mirror's comma-separated `skills` value, name-safe entries only. */
function roleSkills(agent: { skills?: unknown } | undefined): string[] {
  const raw = typeof agent?.skills === 'string' ? agent.skills : ''
  const out: string[] = []
  for (const piece of raw.split(',')) {
    const name = piece.trim()
    if (name && SKILL_NAME.test(name) && !out.includes(name)) {
      out.push(name)
    }
  }
  return out
}

/**
 * Skill links in the bot's home `.claude/skills` — a bot's Chat runs with its home as the
 * workspace, so Claude loads them as its own skills. A link is created or re-pointed when its
 * target moved; anything else already there (owner-added skills, no longer listed ones) is left
 * alone — this folder stays the owner's beyond the role's own links.
 */
async function syncBotSkills(
  bot: Pick<Bot, 'folder'>,
  skills: readonly string[],
  claudeSkillsRoot: string,
  name: string,
  log: (line: string) => void
): Promise<void> {
  if (!skills.length) {
    return
  }
  const dir = join(botHomeFolder(bot), '.claude', 'skills')
  await mkdir(dir, { recursive: true })
  for (const skill of skills) {
    const target = join(claudeSkillsRoot, skill)
    if (!existsSync(join(target, 'SKILL.md'))) {
      log(`[worker-bots] ${name}: skill '${skill}' has no SKILL.md at ${target}, skipped`)
      continue
    }
    const link = join(dir, skill)
    const existing = await lstat(link).catch(() => null)
    if (existing) {
      if (!existing.isSymbolicLink()) {
        // Dir/file thật của owner trùng tên role skill — chỉ thay link, không
        // bao giờ xoá nội dung thật.
        log(
          `[worker-bots] ${name}: skill '${skill}' already exists as a real ${existing.isDirectory() ? 'directory' : 'file'} at ${link}, skipped`
        )
        continue
      }
      const current = await readlink(link).catch(() => '')
      if (current === target) {
        continue
      }
      await rm(link, { recursive: true, force: true })
    }
    await symlink(target, link, 'dir')
  }
}

/**
 * Keeps the seeded `Does:` line under `## How I work` current with the brief. Only that one line
 * is ever written; a SOUL the owner restructured (no such line, no section) is left alone.
 */
async function syncSoulDoes(
  bot: Pick<Bot, 'folder'>,
  expectedDoes: string,
  brief: string,
  log: (line: string) => void
): Promise<void> {
  const path = join(botHomeFolder(bot), 'SOUL.md')
  const text = await readFile(path, 'utf8').catch(() => null)
  if (text === null) {
    return
  }
  const expected = `- Does: ${expectedDoes}`
  const briefDoes = new RegExp(
    `^- Does: Agent brief ${brief.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    'm'
  )
  const line = briefDoes.exec(text)
  if (line && line[0] === expected) {
    return
  }
  let next: string
  if (line) {
    next = text.slice(0, line.index) + expected + text.slice(line.index + line[0].length)
  } else if (/^## How I work$/m.test(text)) {
    // The section exists but the line was removed (owner edit): add it back as its first bullet.
    next = text.replace(/^## How I work$/m, `## How I work\n\n${expected}`)
  } else {
    log(`[worker-bots] SOUL.md has no How-I-work Does line to refresh — left alone`)
    return
  }
  await writeFile(path, next)
  log(`[worker-bots] SOUL.md Does line refreshed from brief ${brief}`)
}

/** Makes the bots the roster's workers lack; a bot that exists already is never touched. */
export async function ensureWorkerBots(deps: WorkerBotSeedDeps): Promise<WorkerBotSeedResult> {
  const result: WorkerBotSeedResult = { created: [], skipped: [] }
  const log = deps.log ?? ((line: string) => console.log(line))
  if (!deps.bots.enabled()) {
    return result
  }
  const roster = await readRosterMirror(deps.rosterPath)
  if (!roster) {
    log(`[worker-bots] roster mirror missing or unreadable at ${deps.rosterPath}, nothing seeded`)
    return result
  }
  // By lower-cased name, as the bot-create rule refuses a name in any case.
  const held = new Set(deps.bots.list().map((bot) => bot.name.trim().toLowerCase()))
  // A Chat the @mention hand-off can reach: a worker bot without one is opened here, create-or-get.
  const openChat = async (botId: string, name: string): Promise<void> => {
    if (!deps.ensureChat) {
      return
    }
    try {
      await deps.ensureChat(botId)
    } catch (error) {
      log(
        `[worker-bots] ${name}: could not open chat — ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
  const workers = rosterWorkers(roster)
  // Role skills deploy to `<claude home>/skills` (kit install); the mirror sits in its chat/ folder.
  const claudeSkillsRoot = join(dirname(dirname(deps.rosterPath)), 'skills')
  for (const [index, worker] of workers.entries()) {
    const agent = roster.teamChat?.agents?.[worker.name]
    const brief = typeof agent?.brief === 'string' ? agent.brief.trim() : ''
    const description = brief ? await briefDescription(resolve(deps.home, brief)) : null
    const skills = roleSkills(agent)
    // Company skill catalog (Manage Skill) duyệt bật/tắt — inject qua deps để
    // seed không đụng team-db (test env guard). Skill bị tắt không link vào
    // bot; blocked chỉ log, không chết seed. Chưa duyệt = cho phép.
    const allowedSkills = skills.filter((skill) =>
      deps.skillCatalogAllows ? deps.skillCatalogAllows(skill) : true
    )
    const blockedSkills = skills.filter((skill) => !allowedSkills.includes(skill))
    if (blockedSkills.length) {
      log(
        `[worker-bots] ${worker.name}: skills blocked by company skill catalog — ${blockedSkills.join(', ')}`
      )
    }
    if (held.has(worker.name.toLowerCase())) {
      result.skipped.push(worker.name)
      // Not re-created, but the role link stays live: skills + the SOUL Does line re-sync from
      // the mirror. A failure here never keeps the other workers from seeding.
      const bot = deps.bots
        .list()
        .find((entry) => entry.name.trim().toLowerCase() === worker.name.toLowerCase())
      if (bot) {
        try {
          await syncBotSkills(bot, allowedSkills, claudeSkillsRoot, worker.name, log)
          if (brief && description) {
            await syncSoulDoes(
              bot,
              clipped(`Agent brief ${brief}: ${description}`, DOES_MAX),
              brief,
              log
            )
          }
        } catch (error) {
          log(
            `[worker-bots] ${worker.name}: could not re-sync — ${error instanceof Error ? error.message : String(error)}`
          )
        }
      }
      if (bot && !bot.chatSessionId) {
        await openChat(bot.id, worker.name)
      }
      continue
    }
    try {
      const bot = await deps.bots.create({
        name: worker.name,
        // A coding template's mascot, one per worker in roster order.
        avatar: mascotAvatar(BOT_TEMPLATES_CODING[index % BOT_TEMPLATES_CODING.length].mascot),
        seed: {
          purpose: clipped(
            (typeof agent?.role === 'string' && agent.role) || worker.title || 'Team-chat worker',
            PURPOSE_MAX
          ),
          ...(description
            ? { does: clipped(`Agent brief ${brief}: ${description}`, DOES_MAX) }
            : {})
        }
      })
      held.add(worker.name.toLowerCase())
      result.created.push(worker.name)
      log(`[worker-bots] ${worker.name}: seeded bot ${bot.id}`)
      try {
        await syncBotSkills(bot, allowedSkills, claudeSkillsRoot, worker.name, log)
      } catch (error) {
        log(
          `[worker-bots] ${worker.name}: could not link skills — ${error instanceof Error ? error.message : String(error)}`
        )
      }
      await openChat(bot.id, worker.name)
    } catch (error) {
      // One worker's failure (a name another instance took meanwhile) keeps the others seeding.
      log(
        `[worker-bots] ${worker.name}: could not seed — ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
  return result
}
