// HOI-59 — resolve currentPath room list theo worktree CEO select.
// Ưu tiên: workspace.readContext path (focus thật) → terminal focus theo
// handle/id/title → terminal ồn-nhất (lastOutputAt). Layer: pure — không
// import bus/cli (registry gọi, tests chạy trực tiếp).
export function resolveProjectsFocus(ctxValue, terms) {
  const norm = (p) => String(p || '').replace(/\\/g, '/')
  const nameOf = (p) => {
    const m = p.match(/\/workspaces\/([^/]+)\//)
    return m ? m[1] : p.split('/').findLast(Boolean) || ''
  }
  // Host (HOI-59) trả path worktree focus — dùng trực tiếp, không đoán qua
  // terminal (focus worktree không terminal từng rơi nhầm ồn-nhất toàn app).
  const wp = ctxValue && typeof ctxValue.path === 'string' ? norm(ctxValue.path) : ''
  if (wp && (wp.startsWith('/') || /^[a-z]:/i.test(wp))) {
    return { current: nameOf(wp), currentPath: wp }
  }
  const ft = ctxValue && Array.isArray(ctxValue.terminals) && ctxValue.terminals[0]
  const ftId = ft && (ft.id || ft)
  if (ftId && Array.isArray(terms)) {
    const t2 =
      terms.find((x) => x.handle === ftId || x.id === ftId) ||
      terms.find((x) => ft.title && x.title === ft.title)
    const w2 = t2 && norm(t2.worktreePath)
    if (w2) {
      return { current: nameOf(w2), currentPath: w2 }
    }
  }
  if (Array.isArray(terms)) {
    const withWt = terms
      .filter((t) => t.worktreePath)
      .sort((a, b) => (b.lastOutputAt || 0) - (a.lastOutputAt || 0))
    const wt = withWt[0] && norm(withWt[0].worktreePath)
    if (wt) {
      return { current: nameOf(wt), currentPath: wt }
    }
  }
  return { current: '', currentPath: '' }
}
