// Session portal cho mutation duyệt gate — cookie persist trong partition riêng
// 'persist:portal' (KHÔNG đụng session default của các window khác).
// Không lưu password; login là tay qua webview.
import { BrowserWindow, session } from 'electron'

const PORTAL_URL = process.env.AGENTOS_PORTAL_URL || 'http://localhost:8080'
const PARTITION = 'persist:portal'
let win: BrowserWindow | null = null

function portalSession(): Electron.Session {
  return session.fromPartition(PARTITION)
}

// Cookie header từ partition portal — fetch main-process không tự gửi cookie.
async function cookieHeader(): Promise<Record<string, string>> {
  try {
    const cookies = await portalSession().cookies.get({ url: PORTAL_URL })
    if (!cookies.length) {
      return {}
    }
    return { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') }
  } catch {
    return {}
  }
}

async function hasSession(): Promise<boolean> {
  try {
    const res = await fetch(`${PORTAL_URL}/auth/me`, { headers: await cookieHeader() })
    return res.ok
  } catch {
    return false
  }
}

// Parent cửa sổ chính (không phải login win) — ưu tiên focused → visible → đầu tiên.
function pickParentWindow(): BrowserWindow | null {
  const candidates = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w !== win)
  return (
    candidates.find((w) => w.isFocused()) ??
    candidates.find((w) => w.isVisible()) ??
    candidates[0] ??
    null
  )
}

// Mở webview login khi chưa có session. User đóng window mà chưa login → reject
// (caller trả {ok:false}, không treo). Window chính đóng → đóng login theo (no leak).
export async function ensurePortalSession(): Promise<string> {
  if (await hasSession()) {
    return PORTAL_URL
  }
  win?.close()
  win = new BrowserWindow({
    width: 420,
    height: 560,
    title: 'Đăng nhập Portal AgentOS',
    webPreferences: { partition: PARTITION }
  })
  const parent = pickParentWindow()
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setInterval(() => {
        void hasSession().then((ok) => {
          if (ok) {
            cleanup()
            resolve()
          }
        })
      }, 700)
      const onClosed = (): void => {
        cleanup()
        reject(new Error('portal-login-cancelled'))
      }
      const onParentClosed = (): void => {
        if (win && !win.isDestroyed()) {
          win.close()
        }
      }
      function cleanup(): void {
        clearInterval(timer)
        win?.removeListener('closed', onClosed)
        parent?.removeListener('closed', onParentClosed)
      }
      win!.on('closed', onClosed)
      parent?.once('closed', onParentClosed)
      // Portal không tới được → fail fast thay vì chờ đóng tay.
      win!.loadURL(`${PORTAL_URL}/auth/login`).catch(() => {
        cleanup()
        reject(new Error('portal-unreachable'))
      })
    })
  } finally {
    if (win && !win.isDestroyed()) {
      win.close()
    }
    win = null
  }
  return PORTAL_URL
}

export async function portalResolveGate(
  gateId: string,
  resolution: string
): Promise<{ ok: boolean; wakeBotId?: string | null }> {
  try {
    const base = await ensurePortalSession()
    const res = await fetch(`${base}/company/gates/${encodeURIComponent(gateId)}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await cookieHeader()) },
      body: JSON.stringify({ resolution })
    })
    if (!res.ok) {
      return { ok: false }
    }
    const body = (await res.json()) as { wakeBotId?: string | null } | null
    return { ok: true, wakeBotId: body?.wakeBotId ?? null }
  } catch {
    return { ok: false }
  }
}
