#!/usr/bin/env node
// team-chat-onboard — HOI-21 mục 7: onboarding team-chat + autonomy settings 1 lệnh
// (máy khác clone repo + chạy dev app là đủ). 1 lệnh:
//   pnpm run onboard:team-chat [-- --room orca --project-id <uuid> --enable --data-dir <path> --prod]
// 2 bước tự động hoá (trước đây làm tay):
//   1) Deploy plugin snapshot: `<cli> plugin dev load resources/plugins/launch/wakii.team-chat`
//      — lần đầu exit 3 in fingerprint → tự chạy lại `--approve <fp>` (fail-loud nếu
//      output không chứa fingerprint, không retry mù). Yêu cầu daemon dev app đang chạy.
//   2) Settings mẫu autonomy: merge key `team.chat.autonomy.<room>` vào
//      <userData>/plugins-data/wakii.team-chat/storage.json CHỈ khi key chưa có
//      (không đè settings người dùng); storage.json hỏng JSON → fail-loud không ghi đè.
// Idempotent: chạy 2 lần → lần 2 không đổi gì. Zero-dep (node builtins).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const AUTONOMY_KEY_PREFIX = 'team.chat.autonomy.'
const PLUGIN_DIR = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'resources',
  'plugins',
  'launch',
  'wakii.team-chat'
)

// ---- Pure functions (test zero-dep) ----

// exit 3 của `plugin dev load` in lệnh chạy lại kèm `--approve <fingerprint>`.
export function parseApproveFingerprint(output) {
  const match = /--approve[ =]([A-Za-z0-9+/=._:-]+)/.exec(output || '')
  if (!match) {
    throw new Error(
      `exit 3 nhưng output không chứa fingerprint — KHÔNG retry mù. Output:\n${output || '(rỗng)'}`
    )
  }
  return match[1]
}

export function nextPluginAttempt(exitCode, stdout) {
  if (exitCode === 0) {
    return { done: true }
  }
  if (exitCode === 3) {
    return { done: false, retryWith: ['--approve', parseApproveFingerprint(stdout)] }
  }
  throw new Error(
    `plugin dev load exit ${exitCode} — kiểm daemon dev app đang chạy (pnpm run dev) trước. Output:\n${stdout}`
  )
}

// Settings mẫu autonomy. stateIds là NAME ('Todo') — `orca linear list` output
// KHÔNG có state.id, Linear API nhận name (CEO fix 14/11, memory orca-dev-pilot).
export function buildSampleSettings({ enabled = false, projectId = '' } = {}) {
  return {
    enabled: enabled === true,
    taskSource: { kind: 'linear', projectId: String(projectId || ''), stateIds: ['Todo'] },
    maxConcurrent: 1,
    lastSeenIssueAt: null
  }
}

// storage.json hỏng JSON / không phải object → throw (KHÔNG ghi đè, fix-settings dữ người dùng).
export function readStorageStrict(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(`storage.json hỏng JSON — fail-loud, không ghi đè: ${error.message}`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('storage.json sai shape (phải là object) — fail-loud, không ghi đè')
  }
  return parsed
}

export function mergeSampleOnlyIfAbsent(storage, key, sample) {
  if (Object.hasOwn(storage, key)) {
    return { merged: false, next: storage }
  }
  return { merged: true, next: { ...storage, [key]: sample } }
}

// Ghi atomic (HOI-24): tmp cùng thư mục + rename — storage.json không bao giờ
// ở trạng thái nửa chừng nếu process chết giữa ghi (rename cùng FS = atomic).
export function writeFileAtomic(file, content) {
  const tmp = `${file}.tmp-${process.pid}`
  writeFileSync(tmp, content)
  renameSync(tmp, file)
}

// Fallback userData đa platform (HOI-24: cũ chỉ macOS) — khớp convention
// app.getPath('userData') của Electron theo platform.
export function defaultUserDataDir({
  platform = process.platform,
  env = process.env,
  home = homedir(),
  prod = false
} = {}) {
  const app = prod ? 'orca' : 'orca-dev'
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', app)
  }
  if (platform === 'win32') {
    return join(env.APPDATA || join(home, 'AppData', 'Roaming'), app)
  }
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), app)
}

// ---- Orchestration ----

export function parseArgs(argv) {
  const args = { room: 'orca', enable: false, prod: false }
  // HOI-24: flag nhận giá trị — thiếu token kế (undefined hoặc flag khác) →
  // throw fail-loud thay vì nuốt flag kế làm giá trị.
  const expectsValue = {
    '--room': 'room',
    '--project-id': 'projectId',
    '--data-dir': 'dataDir',
    '--cli': 'cli'
  }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (expectsValue[a]) {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) {
        throw new Error(`flag ${a} thiếu giá trị — dùng: ${a} <giá trị>`)
      }
      args[expectsValue[a]] = v
      i += 1
    } else if (a === '--enable') {
      args.enable = true
    } else if (a === '--prod') {
      args.prod = true
    } else {
      throw new Error(`flag lạ: ${a}`)
    }
  }
  return args
}

function resolveUserDataDir(args) {
  if (args.dataDir) {
    return resolve(args.dataDir)
  }
  if (process.env.ORCA_USER_DATA_PATH) {
    return resolve(process.env.ORCA_USER_DATA_PATH)
  }
  return defaultUserDataDir({ prod: args.prod })
}

function resolveCli(args, env) {
  if (args.cli) {
    return args.cli
  }
  for (const cli of ['orca-dev', 'orca']) {
    const probe = spawnSync(cli, ['--version'], { env, encoding: 'utf8' })
    if (!probe.error) {
      return cli
    }
  }
  throw new Error(
    'không tìm thấy CLI orca-dev/orca trong PATH — cài CLI trước (orca-dev = lệnh dev của repo)'
  )
}

function deployPlugin(userDataDir, cliArg) {
  const env = { ...process.env, ORCA_USER_DATA_PATH: userDataDir }
  const cli = resolveCli(cliArg ? { cli: cliArg } : {}, env)
  const run = (extra) =>
    spawnSync(cli, ['plugin', 'dev', 'load', PLUGIN_DIR, '--json', ...extra], {
      env,
      encoding: 'utf8'
    })
  const first = run([])
  const attempt = nextPluginAttempt(first.status, (first.stdout || '') + (first.stderr || ''))
  if (attempt.done) {
    return 'đã load sẵn (skip)'
  }
  const second = run(attempt.retryWith)
  if (second.status !== 0) {
    throw new Error(`--approve vẫn fail (exit ${second.status}):\n${second.stdout}${second.stderr}`)
  }
  return `đã load + approve ${attempt.retryWith[1]}`
}

function deploySettings(userDataDir, args) {
  const dir = join(userDataDir, 'plugins-data', 'wakii.team-chat')
  const file = join(dir, 'storage.json')
  const key = AUTONOMY_KEY_PREFIX + args.room
  mkdirSync(dir, { recursive: true })
  if (!existsSync(file)) {
    const sample = buildSampleSettings(args)
    writeFileAtomic(file, `${JSON.stringify({ [key]: sample }, null, 2)}\n`)
    return `tạo mới storage.json + key ${key}`
  }
  const storage = readStorageStrict(readFileSync(file, 'utf8'))
  const sample = buildSampleSettings(args)
  const { merged, next } = mergeSampleOnlyIfAbsent(storage, key, sample)
  if (!merged) {
    return `key ${key} đã có — skip (không đè settings người dùng)`
  }
  // Lưu ý last-writer-wins: nếu plugin worker đang chạy và cùng lúc storage.set
  // thì bản ghi sau thắng; mẫu chỉ ghi key mới nên rủi ro thấp.
  writeFileAtomic(file, `${JSON.stringify(next, null, 2)}\n`)
  return `merge key ${key} (enabled=${sample.enabled}, projectId ${sample.taskSource.projectId || '(rỗng — điền sau)'})`
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv)
  const userDataDir = resolveUserDataDir(args)
  console.log('[1/2] plugin snapshot deploy (daemon dev app phải đang chạy):')
  console.log(`  ${deployPlugin(userDataDir, args.cli)}`)
  console.log('[2/2] settings mẫu autonomy:')
  console.log(`  ${deploySettings(userDataDir, args)}`)
  console.log('Xong — restart/reload app dev để worker team-chat tick.')
}

// Chạy trực tiếp mới thực thi (import để test pure fn).
const isMain = process.argv[1] && resolve(process.argv[1]) === import.meta.filename
if (isMain) {
  try {
    main()
  } catch (error) {
    console.error(`FAIL: ${error.message}`)
    process.exit(1)
  }
}
