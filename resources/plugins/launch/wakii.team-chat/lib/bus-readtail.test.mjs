// readTail byte-cap (bug 8/11 tối): FIFO 300/room × nhiều room đẩy payload
// JSON qua ngưỡng slot host 256KB → storage.set bị từ chối âm thầm → panel
// đứng hình từ snapshot cũ. Tail PHẢI cắt cũ-nhất-trước để luôn nằm dưới cap.
// Một bus duy nhất (chatLog là const module-level): test nhỏ chạy trước,
// test cap nạp thêm tin sau.
import { describe, expect, it, beforeAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let home
let readTail
let appendLine
let normalizeChannel
let TAIL_MAX_JSON_BYTES

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'bus-tail-'))
  process.env.HOME = home
  ;({ readTail, appendLine, normalizeChannel, TAIL_MAX_JSON_BYTES } = await import('./bus.mjs'))
})

describe('readTail — cap byte JSON', () => {
  it('bus nhỏ — không cắt gì, trả đủ theo FIFO', async () => {
    for (let i = 0; i < 10; i++) {
      await appendLine({ from: 'u', role: 'system', channel: 'general', text: 'tin ' + i })
    }
    const tail = await readTail()
    expect(tail).toHaveLength(10)
    expect(JSON.parse(tail[0]).text).toBe('tin 0')
    expect(JSON.parse(tail[9]).text).toBe('tin 9')
  })

  it('tail nhiều room luôn nằm dưới cap, cắt cũ nhất trước, giữ tin mới nhất', async () => {
    // 2 room × 150 tin ~1KB mỗi tin → FIFO không cắt nhưng tổng ~300KB > cap 240KB
    for (let i = 0; i < 150; i++) {
      await appendLine({ from: 'w1', role: 'worker', channel: 'room-a', text: 'msg-a-' + i + ' ' + 'x'.repeat(1000) })
      await appendLine({ from: 'w2', role: 'worker', channel: 'room-b', text: 'msg-b-' + i + ' ' + 'x'.repeat(1000) })
    }
    const tail = await readTail()
    expect(Buffer.byteLength(JSON.stringify(tail))).toBeLessThanOrEqual(TAIL_MAX_JSON_BYTES)
    expect(tail.length).toBeGreaterThan(0)
    const texts = tail.map((l) => JSON.parse(l).text)
    expect(texts).toContain('msg-b-149 ' + 'x'.repeat(1000))
    expect(texts).toContain('msg-a-149 ' + 'x'.repeat(1000))
    expect(texts).not.toContain('tin 0') // 10 tin nhỏ cũ nhất đã bị cắt trước
    // thứ tự vẫn tăng theo at
    const ats = tail.map((l) => JSON.parse(l).at)
    expect([...ats].sort((a, b) => a - b)).toEqual(ats)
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
  if (home) rmSync(home, { recursive: true, force: true })
})
