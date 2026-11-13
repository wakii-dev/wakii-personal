// Slice 1 AUTONOMY (spec mục 2): settings team.chat.autonomy.<roomId> —
// read/write qua seam host (orca.host.call storage.*) — main.mjs wired ở slice 2.
// taskSource generic từ đầu (kind/projectId/stateIds) — không field linear top-level.
import { describe, expect, it } from 'vitest'
import { autonomyKey, defaultAutonomySettings, normalizeAutonomySettings,
  readAutonomySettings, writeAutonomySettings } from './autonomy-settings.mjs'

function fakeHost(store) {
  return {
    call: async (action, { key, value } = {}) => {
      if (action === 'storage.get') return store.has(key) ? store.get(key) : null
      if (action === 'storage.set') { store.set(key, value); return undefined }
      throw new Error('action lạ: ' + action)
    },
  }
}

describe('autonomy settings', () => {
  it('key per room: team.chat.autonomy.<roomId>', () => {
    expect(autonomyKey('orca')).toBe('team.chat.autonomy.orca')
  })

  it('default: enabled=false, taskSource generic, maxConcurrent=1, lastSeenIssueAt=null', () => {
    const d = defaultAutonomySettings()
    expect(d).toEqual({
      enabled: false,
      taskSource: { kind: 'linear', projectId: '', stateIds: [] },
      maxConcurrent: 1,
      lastSeenIssueAt: null,
    })
  })

  it('normalize: clamp maxConcurrent ngoài 1–2, kind lạ rơi về linear, stateIds phi mảng → []', () => {
    expect(normalizeAutonomySettings({ maxConcurrent: 5 }).maxConcurrent).toBe(2)
    expect(normalizeAutonomySettings({ maxConcurrent: 0 }).maxConcurrent).toBe(1)
    expect(normalizeAutonomySettings({ maxConcurrent: 'x' }).maxConcurrent).toBe(1)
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
    expect(store.get(autonomyKey('orca')).maxConcurrent).toBe(2)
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
})
