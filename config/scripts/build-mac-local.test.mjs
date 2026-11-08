import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { getLocalBuildIdentity } from './build-mac-local.mjs'

describe('getLocalBuildIdentity', () => {
  it('uses the package.json version verbatim — no -local suffix (ruling Wakii 08/11)', () => {
    const packageVersion = JSON.parse(readFileSync('package.json', 'utf8')).version
    const identity = getLocalBuildIdentity()
    expect(identity.version).toBe(packageVersion)
    expect(identity.commit).toMatch(/^[0-9a-f]{12}$/)
  })
})
