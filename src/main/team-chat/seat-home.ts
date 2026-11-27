// Feature B SF-1 — home ghế team-chat: <appData>/team-chat/homes/<seatId>/
// (design docs/superpowers/specs/2026-11-21-design-feature-b.md mục 1.1/2.1).
// Pattern bot-home upstream: seed exclusive 1 lần (re-seed giữ SOUL owner +
// fact MEMORY cũ), seat.json generated-on-change, assert ownership chống 2 ghế
// trùng folder khi roster đổi tay.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import { BOT_MEMORY_SEED } from '../bots/bot-home'
import { starterSoul } from '../../shared/bot-soul'
import { parseBotMemoryFacts } from '../../shared/bot-memory-lines'

export type SeatKind = 'worker' | 'captain' | 'bot'

export type SeatSpec = {
  id: string
  name: string
  kind: SeatKind
  agent?: string
}

export function seatHomesRoot(): string {
  return join(process.env.ORCA_APP_DATA || getCanonicalUserDataPath(), 'team-chat', 'homes')
}

// FIX-2 P1-1 (warden): seatId user nhập (roster/Member Card) dùng RAW trong path
// homes/<seatId>/ → '../escape' thoát root. Same rule room name: chỉ [a-z0-9-].
export function normalizeSeatId(raw: string): string {
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const seatFolderOf = (seatId: string): string => join(seatHomesRoot(), normalizeSeatId(seatId))

// HOI-84 memory scoping: MEMORY mang chiều room — homes/<seatId>/<room>/MEMORY.md
// (room chuẩn hoá cùng rule seatId: chỉ [a-z0-9-]). Room rỗng/không cho → path
// legacy cấp ghế (nguyên trạng, dữ liệu cũ không mất).
export function seatMemoryPathOf(seatId: string, room?: string): string {
  const dir = normalizeSeatId(room ?? '')
  return dir
    ? join(seatFolderOf(seatId), dir, 'MEMORY.md')
    : join(seatFolderOf(seatId), 'MEMORY.md')
}

const readText = (path: string): Promise<string | null> => readFile(path, 'utf8').catch(() => null)

/** seat.json.id khác seatId → từ chối ghi home (`seat_folder_not_owned`). */
export async function assertSeatOwnsHome(folder: string, seatId: string): Promise<void> {
  const text = await readText(join(folder, 'seat.json'))
  let id: unknown
  try {
    const record: unknown = text === null ? null : JSON.parse(text)
    id = typeof record === 'object' && record !== null && 'id' in record ? record.id : undefined
  } catch {
    id = undefined
  }
  if (typeof id === 'string' && id !== seatId) {
    throw new Error('seat_folder_not_owned')
  }
}

const seatJsonText = (seat: SeatSpec): string =>
  `${JSON.stringify(
    {
      id: seat.id,
      name: seat.name,
      kind: seat.kind,
      ...(seat.agent ? { agent: seat.agent } : {})
    },
    null,
    2
  )}\n`

/** Safe to repeat: SOUL/MEMORY exclusive (ghế xoá rồi thêm lại giữ memory cũ),
 *  seat.json ghi lại mỗi lần roster Lưu đổi. seatId rỗng bỏ qua. */
export async function writeSeatHome(seat: SeatSpec): Promise<void> {
  if (!normalizeSeatId(seat.id)) {
    return
  }
  const folder = seatFolderOf(seat.id)
  await assertSeatOwnsHome(folder, seat.id)
  await mkdir(join(folder, 'memory'), { recursive: true })
  const writeExclusive = async (name: string, text: string): Promise<void> => {
    try {
      await writeFile(join(folder, name), text, { flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error
      }
    }
  }
  await writeExclusive('SOUL.md', starterSoul(seat.name))
  await writeExclusive('MEMORY.md', BOT_MEMORY_SEED)
  const seatJson = seatJsonText(seat)
  if ((await readText(join(folder, 'seat.json'))) !== seatJson) {
    await writeFile(join(folder, 'seat.json'), seatJson)
  }
}

const SOUL_HEADER = '--- SOUL của ghế (đè agent md khi xung đột) ---'
const MEMORY_HEADER = '--- MEMORY (trí nhớ tích luỹ, 40 dòng mới nhất) ---'

/** Brief spawn: agent md (nghề) → SOUL (bản sắc ghế — thắng khi đè nghề) →
 *  MEMORY (40 dòng mới nhất, token budget). Ghế chưa có home → agent-md nguyên văn.
 *  HOI-84: memory nạp theo room hiện hành (seatMemoryPathOf); room chưa có file
 *  → fallback MEMORY legacy cấp ghế — dữ liệu cũ vẫn vào brief lần đầu. */
export async function composeSeatBrief(
  seat: SeatSpec,
  agentMd: string,
  room?: string
): Promise<string> {
  if (!normalizeSeatId(seat.id)) {
    return agentMd
  }
  const folder = seatFolderOf(seat.id)
  const soul = await readText(join(folder, 'SOUL.md'))
  const memory =
    (await readText(seatMemoryPathOf(seat.id, room))) ?? (await readText(join(folder, 'MEMORY.md')))
  if (soul === null && memory === null) {
    return agentMd
  }
  const sections = [agentMd]
  if (soul !== null) {
    sections.push(`${SOUL_HEADER}\n${soul.trimEnd()}`)
  }
  if (memory !== null) {
    // 40 dòng FACT mới nhất (facts newest-first), header seed không đếm.
    const rawLines = memory.split(/\r?\n/)
    const facts = parseBotMemoryFacts(memory).slice(0, 40)
    sections.push(`${MEMORY_HEADER}\n${facts.map((fact) => rawLines[fact.line]).join('\n')}`)
  }
  return sections.join('\n\n')
}
