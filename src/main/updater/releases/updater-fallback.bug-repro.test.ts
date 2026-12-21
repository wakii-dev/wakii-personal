// BUG REPRO round 3 (bug-hunter, không commit): statusesEqual bỏ sót field —
// dedupe gate ở updater-status.ts:201 chặn 'updater:status' tới renderer dù
// state đã đổi nghĩa. Mỗi case dưới là một transition thật mà renderer không thấy.
import { describe, expect, it } from 'vitest'
import { statusesEqual } from './updater-fallback'
import type { UpdateStatus } from '../../../shared/updater/update-status-types'

describe('bug repro: statusesEqual sót field so sánh', () => {
  it('available: externallyManaged đổi (Linux) nhưng bị coi là bằng', () => {
    const left: UpdateStatus = {
      state: 'available',
      version: '1.2.3',
      changelog: null,
      externallyManaged: false
    }
    const right: UpdateStatus = { ...left, externallyManaged: true }
    expect(statusesEqual(left, right)).toBe(false) // ĐỎ: true (bị dedupe)
  })

  it('error: installBlock mới xuất hiện nhưng bị coi là bằng', () => {
    const left: UpdateStatus = {
      state: 'error',
      message: 'install failed',
      failurePhase: 'install',
      version: '1.2.3',
      retryable: true,
      retryAction: 'install',
      userInitiated: true,
      activeNudgeId: 'n1',
      recovery: undefined
    }
    const right: UpdateStatus = {
      ...left,
      installBlock: { reason: 'running-instances', instances: [{ pid: 1, kind: 'window' }] }
    }
    expect(statusesEqual(left, right)).toBe(false) // ĐỎ
  })

  it('error: messageCode/messageParams đổi (translation key mới) nhưng bị coi là bằng', () => {
    const left: UpdateStatus = { state: 'error', message: 'boom', messageCode: 'old_code' }
    const right: UpdateStatus = { state: 'error', message: 'boom', messageCode: 'new_code' }
    expect(statusesEqual(left, right)).toBe(false) // ĐỎ
  })

  it('downloaded: installing flag đổi (chuẩn bị cài xong) nhưng bị coi là bằng', () => {
    const left: UpdateStatus = { state: 'downloaded', version: '1.2.3', installing: true }
    const right: UpdateStatus = { state: 'downloaded', version: '1.2.3', installing: false }
    expect(statusesEqual(left, right)).toBe(false) // ĐỎ
  })
})
