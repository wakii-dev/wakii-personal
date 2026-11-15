// CEO 15/11 (HOI-57 added-scope): paste prompt vào pane worker PHẢI có Enter
// submit ngay sau text (--enter hoặc follow-up) + delivery confirm đọc tail
// pane kiểm prompt đã tiêu thụ. Bins là bash — test tĩnh (node --test): mọi
// đường gửi text vào pane worker trong team-worker-split/team-orch phải kèm
// Enter follow-up + verify tail. Chạy: node --test tests/enter-submit-delivery-tests.mjs
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const KIT = join(import.meta.dirname, '..', 'kit', 'bin')
const split = readFileSync(join(KIT, 'team-worker-split'), 'utf8')
const orch = readFileSync(join(KIT, 'team-orch'), 'utf8')

test('bins bash hợp lệ về cú pháp (bash -n)', () => {
  for (const f of ['team-worker-split', 'team-orch']) {
    execFileSync('bash', ['-n', join(KIT, f)])
  }
})

test('team-worker-split: brief gửi kèm --enter + follow-up Enter submit ngay sau', () => {
  assert.ok(split.includes('--text "$BRIEF_TXT" --enter'), 'lần send text phải có --enter')
  const sendIdx = split.indexOf('--text "$BRIEF_TXT" --enter')
  const followIdx = split.indexOf('terminal send --terminal "$PANE" --enter')
  assert.ok(followIdx > sendIdx, 'Enter follow-up phải đứng SAU lần send text')
})

test('team-worker-split: delivery confirm đọc lại tail pane kiểm needle (3 vòng)', () => {
  assert.ok(split.includes('terminal read --terminal "$PANE" --limit 40'), 'đọc tail pane')
  assert.ok(split.includes('grep -qF'), 'grep needle prompt')
  assert.ok(split.includes('KHÔNG xác nhận trong pane'), 'cảnh báo khi text kẹt')
})

test('team-orch: brief + spec_note gửi kèm --enter đều có Enter follow-up ngay sau', () => {
  const follow = 'terminal send --terminal "$SPLIT_PANE" --enter >/dev/null 2>&1 || true'
  for (const varName of ['BRIEF', 'SPEC_NOTE']) {
    const sendIdx = orch.indexOf(`--text "$${varName}" --enter`)
    assert.ok(sendIdx >= 0, `${varName} phải được gửi qua terminal send`)
    const followIdx = orch.indexOf(follow, sendIdx)
    assert.ok(followIdx > sendIdx && followIdx - sendIdx < 600,
      `${varName}: Enter follow-up phải xuất hiện ngay sau lần gửi`)
  }
})

test('team-orch: delivery confirm verify_delivered vẫn phủ brief + spec_note', () => {
  assert.ok(orch.includes('verify_delivered() {'), 'helper verify tail tồn tại')
  assert.ok(orch.includes('verify_delivered "$SPLIT_PANE" "$(printf \'%s\' "$BRIEF"'), 'brief được verify')
  assert.ok(orch.includes('verify_delivered "$SPLIT_PANE" "$(printf \'%s\' "$SPEC_NOTE"'), 'spec_note được verify')
})
