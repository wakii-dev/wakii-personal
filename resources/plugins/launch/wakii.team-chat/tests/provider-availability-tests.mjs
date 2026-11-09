// provider-availability (CEO 9/11): check CLI cài thật — ENOENT/lỗi → false.
// Chạy: node --test tests/provider-availability-tests.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkProviderAvailability, probeCliInstalled } from '../lib/provider-availability.mjs'

test('probeCliInstalled: CLI không tồn tại (ENOENT) → false', async () => {
  assert.equal(await probeCliInstalled('khong-ton-tai-cli-xyz-911'), false)
})

test('probeCliInstalled: CLI có trên PATH → true', async () => {
  assert.equal(await probeCliInstalled(process.execPath), true) // node luôn có
})

test('probeCliInstalled: builtin shell command qua sh -c vẫn resolve', async () => {
  // 'command -v' chạy qua sh — path builtin check đúng nghĩa command -v
  assert.equal(await probeCliInstalled('sh'), true)
})

test('checkProviderAvailability: map tên → cli trả {name: bool}', async () => {
  const out = await checkProviderAvailability({
    ghost: 'khong-ton-tai-cli-xyz-911',
    real: process.execPath,
  })
  assert.deepEqual(out, { ghost: false, real: true })
})
