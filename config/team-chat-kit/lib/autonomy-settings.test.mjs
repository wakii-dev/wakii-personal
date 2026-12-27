// Slice 1 AUTONOMY (spec mục 2): settings team.chat.autonomy.<roomId> —
// read/write qua seam host (orca.host.call storage.*) — main.mjs wired ở slice 2.
// taskSource generic từ đầu (kind/projectId/stateIds) — không field linear top-level.
import { describe, expect, it } from 'vitest'
import { autonomyKey, defaultAutonomySettings, normalizeAutonomySettings,
  readAutonomySettings, writeAutonomySettings } from './autonomy-settings.mjs'

function fakeHost(store) {
  return {
    call: async (action, { key, value } = {}) => {
      if (action === 'storage.get') {return store.has(key) ? store.get(key) : null}
      if (action === 'storage.set') { store.set(key, value); return undefined }
      if (action === 'storage.keys') {return { keys: [...store.keys()] }}
      throw new Error(`action lạ: ${  action}`)
    },
  }
}

describe('autonomy settings', () => {
  it('key per room: team.chat.autonomy.<roomId>', () => {
    expect(autonomyKey('orca')).toBe('team.chat.autonomy.orca')
  })

  it('default: enabled=false, taskSource generic, maxConcurrent=6, lastSeenIssueAt=null, stallMs=null', () => {
    const d = defaultAutonomySettings()
    expect(d).toEqual({
      enabled: false,
      taskSource: { kind: 'linear', projectId: '', stateIds: [] },
      maxConcurrent: 6,
      lastSeenIssueAt: null,
      stallMs: null,
    })
  })

  // HOI-25 slice 3 — watchdog rule (d): stallMs configurable settings.
  // null = default 45' của watchdog; số < 60000 / không phải number → null.
  it('normalize stallMs: number ≥ 60000 giữ nguyên, nhỏ hơn/rác → null', () => {
    expect(normalizeAutonomySettings({ stallMs: 10 * 60_000 }).stallMs).toBe(10 * 60_000)
    expect(normalizeAutonomySettings({ stallMs: 59000 }).stallMs).toBeNull()
    expect(normalizeAutonomySettings({ stallMs: 'x' }).stallMs).toBeNull()
    expect(normalizeAutonomySettings({ stallMs: null }).stallMs).toBeNull()
    expect(normalizeAutonomySettings({}).stallMs).toBeNull()
  })

  it('normalize: clamp maxConcurrent ngoài 1–6, kind lạ rơi về linear, stateIds phi mảng → []', () => {
    expect(normalizeAutonomySettings({ maxConcurrent: 5 }).maxConcurrent).toBe(5)
    expect(normalizeAutonomySettings({ maxConcurrent: 9 }).maxConcurrent).toBe(6)
    expect(normalizeAutonomySettings({ maxConcurrent: 0 }).maxConcurrent).toBe(1)
    expect(normalizeAutonomySettings({ maxConcurrent: 'x' }).maxConcurrent).toBe(6)
    expect(normalizeAutonomySettings({ taskSource: { kind: 'jira' } }).taskSource.kind).toBe('jira')
    expect(normalizeAutonomySettings({ taskSource: { kind: 'trello' } }).taskSource.kind).toBe('linear')
    expect(normalizeAutonomySettings({ taskSource: { stateIds: 'a,b' } }).taskSource.stateIds).toEqual([])
    expect(normalizeAutonomySettings(null).enabled).toBe(false)
    expect(normalizeAutonomySettings({ taskSource: { kind: 'github-issues', projectId: 'r', stateIds: ['s1'] } }).taskSource)
      .toEqual({ kind: 'github-issues', projectId: 'r', stateIds: ['s1'] })
  })

  it('read: slot rỗng / host fail → default enabled=false (mọi nhánh autonomy inert)', async () => {
    const host = fakeHost(new Map())
    expect(await readAutonomySettings(host, 'orca')).toEqual(defaultAutonomySettings())
    const badHost = { call: async () => { throw new Error('host chết') } }
    expect(await readAutonomySettings(badHost, 'orca').catch(() => 'throw')).toEqual(defaultAutonomySettings())
  })

  it('write→read round-trip qua storage seam, đã normalize trước khi ghi', async () => {
    const store = new Map()
    const host = fakeHost(store)
    await writeAutonomySettings(host, 'orca', { enabled: true, taskSource: { projectId: 'p1', stateIds: ['s1', 's2'] }, maxConcurrent: 9 })
    expect(store.get(autonomyKey('orca')).maxConcurrent).toBe(6)
    const back = await readAutonomySettings(host, 'orca')
    expect(back.enabled).toBe(true)
    expect(back.taskSource).toEqual({ kind: 'linear', projectId: 'p1', stateIds: ['s1', 's2'] })
  })

  it('read giá trị rác trong slot (JSON sai shape) → không crash, về default', async () => {
    const host = fakeHost(new Map([[autonomyKey('x'), { foo: 'bar' }]]))
    const s = await readAutonomySettings(host, 'x')
    expect(s.enabled).toBe(false)
    expect(s.taskSource.kind).toBe('linear')
  })

  // fix-settings-unwrap (CEO 14/11): host.call('storage.get') thật trả BỌC
  // {value: <giá trị>} (chứng minh: consumeOwnerSlot unwrap stored?.value?.value).
  // readAutonomySettings normalize raw wrapper → enabled undefined → false →
  // poll skip room IM LẶNG dù enabled=true trong slot. Phải unwrap {value}
  // trước normalize.
  it('read unwrap wrapper {value}: host trả {value:{enabled:true}} → enabled=true (không poll skip)', async () => {
    const wrappedHost = {
      call: async (action, { _key } = {}) => {
        if (action === 'storage.get') {
          const v = { enabled: true, taskSource: { kind: 'linear', projectId: 'p1', stateIds: ['Todo'] }, maxConcurrent: 2, lastSeenIssueAt: null }
          return { value: v }
        }
        throw new Error(`action lạ: ${  action}`)
      },
    }
    const s = await readAutonomySettings(wrappedHost, 'orca')
    expect(s.enabled).toBe(true)
    expect(s.taskSource.projectId).toBe('p1')
    expect(s.taskSource.stateIds).toEqual(['Todo'])
    expect(s.maxConcurrent).toBe(2)
  })

  it('read unwrap không đùa với settings có field value (không unwrap 2 lớp nhầm)', async () => {
    // settings lưu trùng key 'value' (normalize sẽ bỏ qua) — unwrap 1 lớp, không ăn mất field
    const host = fakeHost(new Map([[autonomyKey('y'), { enabled: true, value: 'giữ nguyên' }]]))
    const s = await readAutonomySettings(host, 'y')
    expect(s.enabled).toBe(true)
  })

  // Prefix-match room-key variant (quick-win CEO 14/11): key lệch sau sync DB
  // giữa prod/dev (room 'orca' vs 'orca-dev') — exact miss MỚI fallback prefix,
  // không match nhầm key không liên hệ.
  it('room variant: exact miss, store chỉ có key room "orca" → đọc room "orca-dev" mượn settings orca', async () => {
    const host = fakeHost(new Map([[autonomyKey('orca'),
      { enabled: true, taskSource: { kind: 'linear', projectId: 'p-prod', stateIds: ['Todo'] }, maxConcurrent: 2 }]]))
    const s = await readAutonomySettings(host, 'orca-dev')
    expect(s.enabled).toBe(true)
    expect(s.taskSource.projectId).toBe('p-prod')
    expect(s.maxConcurrent).toBe(2)
  })

  it('room variant chiều ngược: đọc room "orca", store chỉ có "orca-dev" → vẫn resolve', async () => {
    const host = fakeHost(new Map([[autonomyKey('orca-dev'),
      { enabled: true, taskSource: { kind: 'linear', projectId: 'p-dev', stateIds: [] }, maxConcurrent: 1 }]]))
    const s = await readAutonomySettings(host, 'orca')
    expect(s.enabled).toBe(true)
    expect(s.taskSource.projectId).toBe('p-dev')
  })

  it('exact hit thắng fallback: store có cả "orca" (tắt) + "orca-dev" (bật) → đọc "orca" trả orca', async () => {
    const host = fakeHost(new Map([
      [autonomyKey('orca'), { enabled: false, taskSource: { kind: 'linear', projectId: 'p-exact', stateIds: [] }, maxConcurrent: 1 }],
      [autonomyKey('orca-dev'), { enabled: true, taskSource: { kind: 'linear', projectId: 'p-other', stateIds: [] }, maxConcurrent: 1 }],
    ]))
    const s = await readAutonomySettings(host, 'orca')
    expect(s.enabled).toBe(false)
    expect(s.taskSource.projectId).toBe('p-exact')
  })

  it('không match nhầm: store chỉ có key không liên hệ prefix ("dev-1") → default', async () => {
    const host = fakeHost(new Map([[autonomyKey('dev-1'),
      { enabled: true, taskSource: { kind: 'linear', projectId: 'p', stateIds: [] }, maxConcurrent: 1 }]]))
    expect(await readAutonomySettings(host, 'orca')).toEqual(defaultAutonomySettings())
  })

  it('storage.keys fail (host chỉ có get) → default, không crash', async () => {
    const host = { call: async (action) => { if (action === 'storage.get') {return null;} throw new Error('keys chết') } }
    expect(await readAutonomySettings(host, 'orca')).toEqual(defaultAutonomySettings())
  })
})
