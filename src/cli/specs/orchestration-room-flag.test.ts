import { describe, expect, it } from 'vitest'

import { COMMAND_SPECS } from '../specs'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'

/** Item 7 — meta-test cho warden P1: `--room` phải parse được trên cả 3 lệnh
 *  check/inbox/send (đỏ trên code cũ: Unknown flag throw). */
describe('orchestration --room flag parses (item 7)', () => {
  const paths = COMMAND_SPECS.map((spec) => spec.path)

  it.each([
    ['check', []],
    ['inbox', []],
    ['send', ['--subject', 'x']]
  ])('orchestration %s accepts --room', (sub, extra) => {
    const parsed = parseArgs(
      ['orchestration', sub, '--room', 'wakii-hq', ...extra],
      paths,
      COMMAND_SPECS
    )
    expect(parsed.flags.get('room')).toBe('wakii-hq')
    expect(() => validateCommandAndFlags(COMMAND_SPECS, parsed)).not.toThrow()
  })
})
