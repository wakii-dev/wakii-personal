// Race/serialization unit test cho wake Captain (SF-2 · FI-89, P1-2):
// lệnh wake trùng nhau (🔔 bấm dồn) DÙNG CHUNG 1 in-flight set — check-AND-set
// trước launch, clear trong finally → race chỉ spawn 1 Captain. Live không tái
// lập được race → unit test là exit criterion (SF-2 acceptance #2).
// Chạy: node tests/wake-floating-race-tests.mjs
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const testsDir = dirname(fileURLToPath(import.meta.url))
const pluginRoot = resolve(testsDir, '..')
const { wakeRoomCaptain, floatingCaptainBrief } = await import(
  pathToFileURL(join(pluginRoot, 'lib', 'wake.mjs'))
)

let pass = 0, fail = 0
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  [PASS] ${name}`) }
  else { fail++; console.log(`  [FAIL] ${name}${detail ? ' — ' + detail : ''}`) }
}

const TEXT_MAX = 4096 // khớp schema host: agent.launchFloating params.prompt.max

function makeDeps({ wt = '', resolveDelay = 0, launchError = null, spawnError = '', registerError = null } = {}) {
  const calls = { floating: [], spawn: [], registered: [] }
  const inFlight = new Set()
  const deps = {
    inFlight,
    resolveWorktree: async () => {
      if (resolveDelay) await new Promise((r) => setTimeout(r, resolveDelay))
      return wt
    },
    launchFloating: async (params) => {
      if (launchError) throw launchError
      calls.floating.push(params)
      return { terminalId: 'term_test_' + calls.floating.length }
    },
    spawnWorktree: async (room, path) => {
      calls.spawn.push({ room, wt: path })
      return spawnError ? { error: spawnError } : {}
    },
    registerFloating: async (pane, room) => {
      if (registerError) throw registerError
      calls.registered.push({ pane, room })
    },
    log: () => {},
  }
  return { deps, calls, inFlight }
}

// 1 — room không worktree → floating, KHÔNG spawn bin, KHÔNG rơi wts[0]
{
  const { deps, calls } = makeDeps()
  const r = await wakeRoomCaptain('general', deps)
  ok('room không wt → trả {floating:true}', r && r.floating === true, JSON.stringify(r))
  ok('đúng 1 lệnh agent.launchFloating', calls.floating.length === 1, String(calls.floating.length))
  ok('không gọi team-captain-spawn', calls.spawn.length === 0, String(calls.spawn.length))
  const p = calls.floating[0] || {}
  ok('params.agent = claude', p.agent === 'claude', JSON.stringify(p.agent))
  ok("params.title = 'Captain #general'", p.title === 'Captain #general', JSON.stringify(p.title))
  ok('brief đi qua param prompt (composer-wait)', typeof p.prompt === 'string' && p.prompt.length > 0)
  ok('captain floating được đăng ký REG đúng handle + room', calls.registered.length === 1
    && calls.registered[0].pane === 'term_test_1' && calls.registered[0].room === 'general', JSON.stringify(calls.registered))
}

// 2 — race: 2 đường wake đồng thời cùng room → chỉ 1 launch
{
  const { deps, calls } = makeDeps({ resolveDelay: 25 })
  const [a, b] = await Promise.all([
    wakeRoomCaptain('general', deps),
    wakeRoomCaptain('general', deps),
  ])
  ok('race 2 đường → đúng 1 launch', calls.floating.length === 1, String(calls.floating.length))
  ok('đường thắng trả {floating:true}', a && a.floating === true)
  ok('đường thua trả null (no-op)', b === null, JSON.stringify(b))
}

// 3 — room CÓ worktree → giữ đường spawn bin, không floating
{
  const { deps, calls } = makeDeps({ wt: 'C:/repo/worktrees/feat-x' })
  const r = await wakeRoomCaptain('feat-x', deps)
  ok('room có wt → trả {wt}', r && r.wt === 'C:/repo/worktrees/feat-x', JSON.stringify(r))
  ok('spawn bin đúng room + path', calls.spawn.length === 1 && calls.spawn[0].room === 'feat-x'
    && calls.spawn[0].wt === 'C:/repo/worktrees/feat-x', JSON.stringify(calls.spawn))
  ok('không gọi launchFloating', calls.floating.length === 0, String(calls.floating.length))
  ok('room có wt không qua registerFloating (bin tự register)', calls.registered.length === 0, String(calls.registered.length))
  ok('spawn ok → không có field error', !('error' in r), JSON.stringify(r))
}

// 4 — in-flight clear trong finally: xong lần 1, lần 2 chạy lại được
{
  const { deps, calls } = makeDeps()
  await wakeRoomCaptain('general', deps)
  const r2 = await wakeRoomCaptain('general', deps)
  ok('sau khi xong, wake kế tiếp không bị chặn', r2 && r2.floating === true, JSON.stringify(r2))
  ok('2 lượt liên tiếp = 2 launch', calls.floating.length === 2, String(calls.floating.length))
  ok('inFlight rỗng sau cả 2 lượt', deps.inFlight.size === 0, String(deps.inFlight.size))
}

// 5 — launch fail → vẫn clear in-flight (finally), không kẹt room vĩnh viễn
{
  const { deps, inFlight } = makeDeps({ launchError: new Error('host down') })
  let threw = false
  try { await wakeRoomCaptain('general', deps) } catch { threw = true }
  ok('launchFloating lỗi → wakeRoomCaptain reject', threw === true)
  ok('finally vẫn clear in-flight khi lỗi', inFlight.size === 0, String(inFlight.size))
}

// 6 — brief: dưới TEXT_MAX, trỏ hợp đồng captain.md, ACK vào room
{
  const brief = floatingCaptainBrief('general')
  ok('brief < TEXT_MAX (4096)', brief.length <= TEXT_MAX, String(brief.length))
  ok('brief trỏ ~/.claude/agents/captain.md', brief.includes('captain.md'))
  ok('brief nhắc room ACK', brief.includes('#general'))
  const briefLong = floatingCaptainBrief('room-ten-dai-voi-khoang-trang-khong-anh-huong')
  ok('brief cho room khác cũng < TEXT_MAX', briefLong.length <= TEXT_MAX, String(briefLong.length))
}

// 7 — room khác song song không chặn lẫn nhau (in-flight theo room)
{
  const { deps, calls } = makeDeps({ resolveDelay: 25 })
  const [a, b] = await Promise.all([
    wakeRoomCaptain('general', deps),
    wakeRoomCaptain('room-b', deps),
  ])
  ok('2 room khác nhau → cả 2 đều launch', calls.floating.length === 2, String(calls.floating.length))
  ok('cả 2 đường đều thắng', a && a.floating === true && b && b.floating === true)
}

// 8 — spawn bin fail → trả {wt, error} để 🔔 báo thất bại thay vì "đã đánh thức"
{
  const { deps } = makeDeps({ wt: '/repo/wt/feat-y', spawnError: "TỪ CHỐI: captain provider 'x' không có" })
  const r = await wakeRoomCaptain('feat-y', deps)
  ok('spawn fail → error được trả ra', r && r.wt === '/repo/wt/feat-y' && r.error === "TỪ CHỐI: captain provider 'x' không có", JSON.stringify(r))
}

// 9 — registerFloating lỗi → captain đã launch vẫn được báo thành công (REG best-effort)
{
  const { deps, calls, inFlight } = makeDeps({ registerError: new Error('db locked') })
  const r = await wakeRoomCaptain('general', deps)
  ok('register lỗi → vẫn trả {floating:true} + terminalId', r && r.floating === true && r.terminalId === 'term_test_1', JSON.stringify(r))
  ok('register lỗi → vẫn chỉ 1 launch', calls.floating.length === 1, String(calls.floating.length))
  ok('register lỗi → in-flight vẫn clear', inFlight.size === 0, String(inFlight.size))
}

// 10 — brief AUTONOMY MODE (expect gap CEO 14/11): room autonomy-enabled →
// brief giao contract tự xử tickets, KHÔNG còn "nằm chờ lệnh CEO"; room
// thường giữ nguyên contract cũ.
{
  const briefAu = floatingCaptainBrief('orca', { autonomy: true })
  ok('brief autonomy chứa AUTONOMY MODE', briefAu.includes('AUTONOMY MODE'))
  ok('brief autonomy KHÔNG chứa "nằm chờ lệnh CEO"', !briefAu.includes('nằm chờ lệnh CEO'))
  ok('brief autonomy nêu pipeline tickets → PR', briefAu.includes('tickets') && briefAu.includes('PR'))
  ok('brief autonomy vẫn < TEXT_MAX', briefAu.length <= TEXT_MAX, String(briefAu.length))
  const briefOld = floatingCaptainBrief('general')
  ok('brief room thường giữ "nằm chờ lệnh CEO"', briefOld.includes('nằm chờ lệnh CEO'))
  ok('brief room thường KHÔNG chứa AUTONOMY MODE', !briefOld.includes('AUTONOMY MODE'))
}

// 11 — wakeRoomCaptain đọc autonomy settings qua dep readAutonomy: enabled=true
// → prompt floating chứa AUTONOMY MODE; enabled=false → contract cũ. Đọc CHỈ
// trên đường floating (room có worktree không gọi dep).
{
  const auDeps = makeDeps()
  auDeps.deps.readAutonomy = async () => ({ enabled: true })
  const r = await wakeRoomCaptain('orca', auDeps.deps)
  ok('autonomy enabled → vẫn floating', r && r.floating === true, JSON.stringify(r))
  ok('autonomy enabled → prompt có AUTONOMY MODE', (auDeps.calls.floating[0]?.prompt || '').includes('AUTONOMY MODE'))
  ok('autonomy enabled → prompt không có "nằm chờ lệnh CEO"', !(auDeps.calls.floating[0]?.prompt || '').includes('nằm chờ lệnh CEO'))

  const offDeps = makeDeps()
  offDeps.deps.readAutonomy = async () => ({ enabled: false })
  await wakeRoomCaptain('general', offDeps.deps)
  ok('autonomy off → prompt giữ contract cũ', (offDeps.calls.floating[0]?.prompt || '').includes('nằm chờ lệnh CEO'))

  const errDeps = makeDeps()
  errDeps.deps.readAutonomy = async () => { throw new Error('host chết') }
  let threw = false
  try { await wakeRoomCaptain('general', errDeps.deps) } catch { threw = true }
  ok('readAutonomy lỗi → wake không chết (fall back contract cũ)', threw === false
    && (errDeps.calls.floating[0]?.prompt || '').includes('nằm chờ lệnh CEO'))

  // wt path cũng đọc autonomy (Tier 2 — CEO duyệt 14/11): enabled → spawnWorktree
  // nhận autonomy=true (team-captain-spawn --autonomy → replace-on-stale);
  // disabled/lỗi → false (contract cũ).
  const wtDeps = makeDeps({ wt: '/repo/wt/feat-z' })
  let auCalled = 0
  wtDeps.deps.readAutonomy = async () => { auCalled++; return { enabled: true } }
  wtDeps.deps.spawnWorktree = async (room, path, autonomy) => {
    wtDeps.calls.spawn.push({ room, wt: path, autonomy })
    return {}
  }
  await wakeRoomCaptain('feat-z', wtDeps.deps)
  ok('room có worktree → VẪN đọc autonomy settings (replace-on-stale)', auCalled === 1, String(auCalled))
  ok('wt + autonomy enabled → spawnWorktree nhận autonomy=true',
    wtDeps.calls.spawn[0]?.autonomy === true, JSON.stringify(wtDeps.calls.spawn))

  const wtOff = makeDeps({ wt: '/repo/wt/feat-z2' })
  wtOff.deps.readAutonomy = async () => ({ enabled: false })
  wtOff.deps.spawnWorktree = async (room, path, autonomy) => {
    wtOff.calls.spawn.push({ room, wt: path, autonomy })
    return {}
  }
  await wakeRoomCaptain('feat-z2', wtOff.deps)
  ok('wt + autonomy off → spawnWorktree nhận autonomy=false',
    wtOff.calls.spawn[0]?.autonomy === false, JSON.stringify(wtOff.calls.spawn))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
