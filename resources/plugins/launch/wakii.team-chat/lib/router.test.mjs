// HOI-29 — ACK có nghĩa: tin ACK của router nêu việc sẽ làm + ETA,
// KHÔNG echo nguyên văn tin gốc. Test mock toàn bộ seams.
import { describe, expect, it } from 'vitest'
import { createRouter } from './router.mjs'

function harness() {
  const posted = []
  const orca = { host: { call: async () => {} } }
  const router = createRouter(orca, { appendLine: async (line) => { posted.push(line) } })
  return { router, posted }
}

describe('captainAck (HOI-29)', () => {
  it('ACK nêu hành động + ETA, không chứa nội dung tin gốc', async () => {
    const { router, posted } = harness()
    const secret = 'QUYẾT CEO: chuyển toàn bộ CI sang self-hosted runner'
    await router.captainAck({ at: 1, from: 'Hoi vu', text: secret, channel: 'orca' })
    expect(posted).toHaveLength(1)
    const text = posted[0].text
    expect(text).toContain('forward')
    expect(text).toContain('pane captain')
    expect(text).toContain('≤2')
    expect(text).toContain('Hoi vu')
    expect(text).not.toContain('CI')
    expect(text).not.toContain('self-hosted')
    expect(text).not.toContain('"')
  })

  it('dedup: cùng msg.at chỉ ACK 1 lần', async () => {
    const { router, posted } = harness()
    await router.captainAck({ at: 7, from: 'x', text: 'a' })
    await router.captainAck({ at: 7, from: 'x', text: 'a' })
    expect(posted).toHaveLength(1)
  })
})
