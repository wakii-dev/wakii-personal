// Acceptance tests RED cho Feature B SF-1 (seat home + spawn brief) — design đã duyệt
// docs/superpowers/specs/2026-11-21-design-feature-b.md mục 1.1/1.2/2.1.
// RED đúng nghĩa: module ./seat-home CHƯA tồn tại (Cannot find module) — không mock che impl.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import) — không đụng app-data thật.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { starterSoul } from '../../shared/bot-soul'
import { BOT_MEMORY_SEED } from '../bots/bot-home'
import { addBotMemoryFact, botMemoryDate } from '../../shared/bot-memory-lines'
import { seatHomesRoot, writeSeatHome, composeSeatBrief } from './seat-home'

import type { SeatSpec } from './seat-home'

type Seat = SeatSpec

const WARDEN: Seat = {
  id: 'seat-warden',
  name: 'warden',
  kind: 'worker',
  agent: '.claude/agents/warden.md'
}

function seatFolder(seatId: string): string {
  return join(seatHomesRoot(), seatId)
}

function readHome(seatId: string, file: string): string {
  return readFileSync(join(seatFolder(seatId), file), 'utf8')
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('SF-1 seat home (worker có trí nhớ)', () => {
  it('tạo home đúng <userData>/team-chat/homes/<seatId>/ với SOUL.md starter + MEMORY.md seed + seat.json', async () => {
    await writeSeatHome(WARDEN)
    const folder = seatFolder('seat-warden')
    expect(folder).toBe(join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes', 'seat-warden'))
    expect(readHome('seat-warden', 'SOUL.md')).toBe(starterSoul('warden'))
    expect(readHome('seat-warden', 'MEMORY.md')).toBe(BOT_MEMORY_SEED)
    const seatJson = JSON.parse(readHome('seat-warden', 'seat.json')) as Record<string, unknown>
    expect(seatJson).toMatchObject({
      id: 'seat-warden',
      name: 'warden',
      kind: 'worker',
      agent: '.claude/agents/warden.md'
    })
  })

  it('re-seed (spawn lại ghế) không mất SOUL owner sửa và fact MEMORY cũ', async () => {
    await writeSeatHome({ id: 'seat-reseed', name: 'mason', kind: 'worker' })
    writeFileSync(join(seatFolder('seat-reseed'), 'SOUL.md'), 'bản sắc ghế do owner sửa', 'utf8')
    const seeded = readHome('seat-reseed', 'MEMORY.md')
    writeFileSync(
      join(seatFolder('seat-reseed'), 'MEMORY.md'),
      `${seeded}\n- 2026-11-20 bài học cũ giữ nguyên\n`,
      'utf8'
    )
    await writeSeatHome({ id: 'seat-reseed', name: 'mason', kind: 'worker' })
    expect(readHome('seat-reseed', 'SOUL.md')).toBe('bản sắc ghế do owner sửa')
    expect(readHome('seat-reseed', 'MEMORY.md')).toContain('- 2026-11-20 bài học cũ giữ nguyên')
  })

  it('seat.json.id khác seatId → từ chối ghi home (seat_folder_not_owned)', async () => {
    await writeSeatHome({ id: 'seat-owned', name: 'smith', kind: 'worker' })
    // Roster đổi tay khiến folder mang nhãn ghế khác — ghi phải bị chặn, không đè home.
    writeFileSync(
      join(seatFolder('seat-owned'), 'seat.json'),
      JSON.stringify({ id: 'seat-other', name: 'scout' }),
      'utf8'
    )
    await expect(
      writeSeatHome({ id: 'seat-owned', name: 'smith', kind: 'worker' })
    ).rejects.toThrow('seat_folder_not_owned')
    expect(readHome('seat-owned', 'seat.json')).toContain('seat-other')
  })

  it('seatId rỗng → bỏ qua, không tạo home nào', async () => {
    const root = seatHomesRoot()
    mkdirSync(root, { recursive: true })
    const before = readdirSync(root).sort()
    await writeSeatHome({ id: '', name: 'ghost', kind: 'worker' })
    expect(readdirSync(root).sort()).toEqual(before)
  })

  it('rename member cùng seatId → home giữ nguyên đường dẫn + memory, seat.json cập nhật name', async () => {
    await writeSeatHome({ id: 'seat-rename', name: 'forge', kind: 'worker' })
    const seeded = readHome('seat-rename', 'MEMORY.md')
    writeFileSync(
      join(seatFolder('seat-rename'), 'MEMORY.md'),
      `${seeded}\n- 2026-11-21 trí nhớ sống qua rename\n`,
      'utf8'
    )
    await writeSeatHome({ id: 'seat-rename', name: 'forge-đổi-tên', kind: 'worker' })
    expect(existsSync(seatFolder('seat-rename'))).toBe(true)
    expect(readHome('seat-rename', 'MEMORY.md')).toContain('trí nhớ sống qua rename')
    const seatJson = JSON.parse(readHome('seat-rename', 'seat.json')) as Record<string, unknown>
    expect(seatJson.name).toBe('forge-đổi-tên')
    expect(seatJson.id).toBe('seat-rename')
  })
})

describe('SF-1 compose brief khi spawn', () => {
  it('brief ghép agent-md → SOUL → MEMORY, SOUL thắng khi xung đột (ghi chú trong brief)', async () => {
    await writeSeatHome(WARDEN)
    writeFileSync(
      join(seatFolder('seat-warden'), 'SOUL.md'),
      'trong room này anh là warden gắt quá trình',
      'utf8'
    )
    const seeded = readHome('seat-warden', 'MEMORY.md')
    writeFileSync(
      join(seatFolder('seat-warden'), 'MEMORY.md'),
      `${seeded}\n- ${botMemoryDate(new Date())} QA gate chặn mọi PR thiếu RED log\n`,
      'utf8'
    )
    const brief = await composeSeatBrief(WARDEN, 'NỘI-QUY-NỀN-AGENT-MD')
    expect(brief).toContain('NỘI-QUY-NỀN-AGENT-MD')
    expect(brief).toContain('trong room này anh là warden gắt quá trình')
    expect(brief).toContain('QA gate chặn mọi PR thiếu RED log')
    // Thứ tự ưu tiên khi xung đột: agent md → SOUL → MEMORY.
    const agentIdx = brief.indexOf('NỘI-QUY-NỀN-AGENT-MD')
    const soulIdx = brief.indexOf('--- SOUL của ghế (đè agent md khi xung đột) ---')
    const memIdx = brief.indexOf('--- MEMORY (trí nhớ tích luỹ, 40 dòng mới nhất) ---')
    expect(agentIdx).toBeGreaterThanOrEqual(0)
    expect(soulIdx).toBeGreaterThan(agentIdx)
    expect(memIdx).toBeGreaterThan(soulIdx)
  })

  it('MEMORY trong brief nạp đúng 40 dòng mới nhất, phần cũ nằm đĩa', async () => {
    await writeSeatHome({ id: 'seat-cap40', name: 'mason', kind: 'worker' })
    let text = readHome('seat-cap40', 'MEMORY.md')
    for (let i = 1; i <= 50; i += 1) {
      text = addBotMemoryFact(text, `fact-${String(i).padStart(2, '0')}`, '2026-11-20')
    }
    writeFileSync(join(seatFolder('seat-cap40'), 'MEMORY.md'), text, 'utf8')
    const brief = await composeSeatBrief(
      { id: 'seat-cap40', name: 'mason', kind: 'worker' },
      'AGENT-MD'
    )
    expect(brief).toContain('fact-50') // mới nhất
    expect(brief).toContain('fact-11') // dòng thứ 40 mới nhất
    expect(brief).not.toContain('fact-10') // cũ nhất bị cắt khỏi brief
    expect(brief).not.toContain('fact-01')
    // Đĩa giữ đủ 50 dòng cho Member Card xem.
    expect(readHome('seat-cap40', 'MEMORY.md')).toContain('fact-01')
  })

  it('seat chưa có SOUL → brief chỉ có agent-md', async () => {
    const brief = await composeSeatBrief(
      { id: 'seat-trang', name: 'scout', kind: 'worker' },
      'CHỈ-AGENT-MD'
    )
    expect(brief).toContain('CHỈ-AGENT-MD')
    expect(brief).not.toContain('--- SOUL của ghế')
    expect(brief).not.toContain('--- MEMORY')
    expect(brief.trim()).toBe('CHỈ-AGENT-MD')
  })
})
