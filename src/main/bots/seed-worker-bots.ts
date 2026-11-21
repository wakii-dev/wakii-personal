// A bot per team-chat worker, made once the app has installed: the roster's workers (all but the
// captain) are read from the roster mirror the team-chat plugin writes. Seed exclusive: a bot that
// already holds a worker's name is left alone, and bots turned off seeds nothing.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { mascotAvatar } from '../../shared/bot-avatar'
import { BOT_TEMPLATES_CODING } from '../../shared/bots/bot-template-catalog/coding'
import type { BotController } from './bot-controller'

/** What the plugin's `roster.json` holds that a bot is seeded from; anything else in it is ignored. */
type RosterMirror = {
  members?: unknown
  teamChat?: { agents?: Record<string, { brief?: unknown; role?: unknown }> }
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
  for (const [index, worker] of workers.entries()) {
    const agent = roster.teamChat?.agents?.[worker.name]
    const brief = typeof agent?.brief === 'string' ? agent.brief.trim() : ''
    const description = brief ? await briefDescription(resolve(deps.home, brief)) : null
    if (held.has(worker.name.toLowerCase())) {
      result.skipped.push(worker.name)
      log(`[worker-bots] ${worker.name}: already exists, skipped`)
      const bot = deps.bots
        .list()
        .find((entry) => entry.name.trim().toLowerCase() === worker.name.toLowerCase())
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
