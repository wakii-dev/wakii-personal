// readTail byte-cap (bug 8/11 tối): nhiều room đẩy payload JSON qua ngưỡng slot
// host 256KB → storage.set bị từ chối âm thầm → panel đứng hình từ snapshot cũ.
// Tail PHẢI cắt cũ-nhất-trước để luôn nằm dưới cap.
// Cutover DB-only (10/11): bus ghi/đọc SQLite — ORCA_APP_DATA trỏ sang temp.
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let readTail
let readOlder
let appendLine
let normalizeChannel
let TAIL_MAX_JSON_BYTES

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'bus-tail-'))
  process.env.HOME = home
  process.env.ORCA_APP_DATA = join(home, 'appdata')
  ;({ readTail, readOlder, appendLine, normalizeChannel, TAIL_MAX_JSON_BYTES } = await import('./bus.mjs'))
})

afterAll(() => {
  delete process.env.ORCA_APP_DATA
  delete process.env.HOME
  rmSync(home, { recursive: true, force: true })
})

describe('readTail — cap byte JSON', () => {
  it('bus nhỏ — không cắt gì, trả đủ theo FIFO', async () => {
    for (let i = 0; i < 10; i++) {
      await appendLine({ from: 'u', role: 'system', channel: 'general', text: `tin ${i}` })
    }
    const tail = await readTail()
    expect(tail).toHaveLength(10)
    expect(JSON.parse(tail[0]).text).toBe('tin 0')
    expect(JSON.parse(tail[9]).text).toBe('tin 9')
  })

  it('tail nhiều room luôn nằm dưới cap, cắt cũ nhất trước, giữ tin mới nhất', async () => {
    // 2 room × 150 tin ~1KB mỗi tin → FIFO không cắt nhưng tổng ~300KB > cap 240KB
    for (let i = 0; i < 150; i++) {
      await appendLine({ from: 'w1', role: 'worker', channel: 'room-a', text: `msg-a-${i} ${'x'.repeat(1000)}` })
      await appendLine({ from: 'w2', role: 'worker', channel: 'room-b', text: `msg-b-${i} ${'x'.repeat(1000)}` })
    }
    const tail = await readTail()
    expect(Buffer.byteLength(JSON.stringify(tail))).toBeLessThanOrEqual(TAIL_MAX_JSON_BYTES)
    expect(tail.length).toBeGreaterThan(0)
    const texts = tail.map((l) => JSON.parse(l).text)
    expect(texts).toContain(`msg-b-149 ${'x'.repeat(1000)}`)
    expect(texts).toContain(`msg-a-149 ${'x'.repeat(1000)}`)
    expect(texts).not.toContain('tin 0') // 10 tin nhỏ cũ nhất đã bị cắt trước
    // thứ tự vẫn tăng theo at
    const ats = tail.map((l) => JSON.parse(l).at)
    expect([...ats].sort((a, b) => a - b)).toEqual(ats)
  })

  it('bỏ FIFO 300/room (CEO 10/11): room >300 tin nhỏ vẫn nằm nguyên trong tail', async () => {
    for (let i = 0; i < 350; i++) {
      await appendLine({ from: 'u', role: 'system', channel: 'no-fifo', text: `n${i}` })
    }
    const tail = await readTail()
    const noFifo = tail.map((l) => JSON.parse(l)).filter((m) => m.channel === 'no-fifo')
    expect(noFifo).toHaveLength(350)
  })
})

describe('readOlder — infinite scroll pagination', () => {
  it('trả tin CŨ HƠN beforeAt của đúng room, tối đa limit, mới nhất gần beforeAt trước, tăng at', async () => {
    for (let i = 0; i < 60; i++) {
      await appendLine({ from: 'u', role: 'system', channel: 'pag-room', text: `p${i}` })
    }
    const tail = await readTail()
    const roomMsgs = tail.map((l) => JSON.parse(l)).filter((m) => m.channel === 'pag-room')
    const mid = roomMsgs[30]
    const older = await readOlder('pag-room', mid.at, 10)
    expect(older).toHaveLength(10)
    const parsed = older.map((l) => JSON.parse(l))
    parsed.forEach((m) => expect(m.at).toBeLessThan(mid.at))
    // 10 tin mới nhất trong số tin cũ hơn mid — chính là 10 phần tử liền trước mid
    const expectOlder = roomMsgs.filter((m) => m.at < mid.at).slice(-10)
    expect(parsed.map((m) => m.text)).toEqual(expectOlder.map((m) => m.text))
    const ats = parsed.map((m) => m.at)
    expect([...ats].sort((a, b) => a - b)).toEqual(ats)
    // room khác không lọt vào
    parsed.forEach((m) => expect(m.channel).toBe('pag-room'))
  })

  it('hết tin cũ → rỗng; room lạ → rỗng', async () => {
    const tail = await readTail()
    const roomMsgs = tail.map((l) => JSON.parse(l)).filter((m) => m.channel === 'pag-room')
    const oldest = roomMsgs.find(Boolean)
    expect(await readOlder('pag-room', oldest.at, 10)).toHaveLength(0)
    expect(await readOlder('room-khong-ton-tai', Date.now(), 10)).toHaveLength(0)
  })
})

describe('normalizeChannel — channel ghi log luôn sạch', () => {
  it('strip # đầu, lowercase, ký tự lạ → -, strip - hai đầu', () => {
    expect(normalizeChannel('#ICT-RSA-Web')).toBe('ict-rsa-web')
    expect(normalizeChannel('  #Foo_Bar  ')).toBe('foo-bar')
    expect(normalizeChannel('-warden')).toBe('warden')
    expect(normalizeChannel('--x--')).toBe('x')
  })

  it('rỗng/undefined → general', () => {
    expect(normalizeChannel('')).toBe('general')
    expect(normalizeChannel(undefined)).toBe('general')
    expect(normalizeChannel('###')).toBe('general')
  })

  it('appendLine ghi channel đã normalize (tên có # và lớn không sinh tab rác)', async () => {
    await appendLine({ from: 'w', role: 'worker', channel: '#ICT-RSA-Web-RSA-Ecom', text: 'a' })
    await appendLine({ from: 'w', role: 'worker', channel: '-warden', text: 'b' })
    const tail = await readTail()
    const chans = tail.map((l) => JSON.parse(l).channel)
    expect(chans).toContain('ict-rsa-web-rsa-ecom')
    expect(chans).toContain('warden')
    expect(chans).not.toContain('#ict-rsa-web-rsa-ecom')
    expect(chans).not.toContain('-warden')
  })
})

process.on('exit', () => {
  if (home) {
  rmSync(home, { recursive: true, force: true })
}
})
