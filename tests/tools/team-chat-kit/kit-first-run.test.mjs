// kit-first-run (audit fresh-machine fix #1): trigger install/skip theo sidecar
// + installedKitIntact. Pure fn test với deps.intact inject; ca "install chạy"
// qua CLI child thật với WAKII_CLAUDE_HOME/HOME tmp (không đụng home thật).
import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

import { resolveFirstRunKitAction } from '../../../config/team-chat-kit/lib/kit-first-run.mjs'

const kitPkgDir = join(import.meta.dirname, '..', '..', '..', 'config', 'team-chat-kit')
const kitRoot = join(kitPkgDir, 'kit')

const tmpDir = () => mkdtempSync(join(tmpdir(), 'kit-first-run-'))

describe('resolveFirstRunKitAction', () => {
  it('(a) sidecar vắng → install', () => {
    const claude = tmpDir()
    expect(resolveFirstRunKitAction(claude, kitRoot)).toMatchObject({ mode: 'install' })
    rmSync(claude, { recursive: true, force: true })
  })

  it('(a2) sidecar malformed → install', () => {
    const claude = tmpDir()
    mkdirSync(join(claude, 'bin'), { recursive: true })
    writeFileSync(join(claude, 'bin', '.kit-provides.json'), '{không phải json')
    expect(resolveFirstRunKitAction(claude, kitRoot)).toMatchObject({ mode: 'install' })
    rmSync(claude, { recursive: true, force: true })
  })

  it('(b) intact → skip', () => {
    const claude = tmpDir()
    mkdirSync(join(claude, 'bin'), { recursive: true })
    writeFileSync(
      join(claude, 'bin', '.kit-provides.json'),
      JSON.stringify({ kitHash: 'x', srcKitRoot: kitRoot })
    )
    expect(resolveFirstRunKitAction(claude, kitRoot, { intact: () => true })).toMatchObject({
      mode: 'skip'
    })
    rmSync(claude, { recursive: true, force: true })
  })

  it('(c) hash lệch (bản cài lệch bytes) → install lại', () => {
    const claude = tmpDir()
    mkdirSync(join(claude, 'bin'), { recursive: true })
    writeFileSync(
      join(claude, 'bin', '.kit-provides.json'),
      JSON.stringify({ kitHash: 'deadbeefdeadbeef', srcKitRoot: '/đã-chết' })
    )
    expect(resolveFirstRunKitAction(claude, kitRoot, { intact: () => false })).toMatchObject({
      mode: 'install'
    })
    rmSync(claude, { recursive: true, force: true })
  })

  it('intact check lỗi → install (reinstall lành)', () => {
    const claude = tmpDir()
    mkdirSync(join(claude, 'bin'), { recursive: true })
    writeFileSync(join(claude, 'bin', '.kit-provides.json'), JSON.stringify({ kitHash: 'x' }))
    expect(
      resolveFirstRunKitAction(claude, kitRoot, {
        intact: () => {
          throw new Error('kit tree mất')
        }
      })
    ).toMatchObject({ mode: 'install' })
    rmSync(claude, { recursive: true, force: true })
  })
})

describe('CLI child — install chạy thật rồi skip idempotent', () => {
  const cliPath = join(kitPkgDir, 'lib', 'kit-first-run.mjs')
  const childEnv = (base, claude) => ({
    env: { ...process.env, HOME: base, USERPROFILE: base, WAKII_CLAUDE_HOME: claude },
    timeout: 120_000
  })

  it('(a) sidecar vắng → install ghi 3 dirs + sidecar + marker', () => {
    const base = tmpDir()
    const claude = join(base, '.claude')
    execFileSync(process.execPath, [cliPath, kitRoot], childEnv(base, claude))
    const sidecar = JSON.parse(readFileSync(join(claude, 'bin', '.kit-provides.json'), 'utf8'))
    expect(sidecar.kitHash).toBeTruthy()
    expect(existsSync(join(claude, 'bin', 'team-chat'))).toBe(true)
    expect(existsSync(join(claude, 'agents', 'captain.md'))).toBe(true)
    expect(readFileSync(join(claude, '.story-team-kit-version'), 'utf8')).toContain(sidecar.kitHash)
    rmSync(base, { recursive: true, force: true })
  })

  it('(c-e2e) tamper bin → lần sau reinstall lành', () => {
    const base = tmpDir()
    const claude = join(base, '.claude')
    execFileSync(process.execPath, [cliPath, kitRoot], childEnv(base, claude))
    // Canary: file kit copy đúng bytes, tamper 1 bin → intact=false → lần sau install lại.
    writeFileSync(
      join(claude, 'bin', 'team-chat'),
      `${readFileSync(join(claude, 'bin', 'team-chat'))}\n# tamper`
    )
    execFileSync(process.execPath, [cliPath, kitRoot], childEnv(base, claude))
    expect(readFileSync(join(claude, 'bin', 'team-chat'), 'utf8')).not.toContain('# tamper')
    rmSync(base, { recursive: true, force: true })
  })
})
