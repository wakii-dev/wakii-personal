// BO-002B — Strict dependency policy (plan §18.3/§18.4, ADR-010): quyết định
// cho phép dispatch hay không từ DependencyResult của dependency-contract.mjs
// (BO-002A) + execution mode. Module thuần — không import gì ngoài builtin,
// không DB, không network; caller (company dispatch) nạp result đọc được.
//
// Hai mode:
// - 'company_strict' (default): fail-CLOSED — unknown hoặc shape lạ đều DENY
//   (AC: "Required dependency unknown không dispatch ở Company strict mode").
// - 'legacy': fail-open NGUYÊN TRẠNG của autonomy cron (§18.4) — allow mọi
//   result, kể cả unknown/shape lạ; reason ghi rõ đang legacy fail-open.
// Legacy KHÔNG đụng autonomy-cron-loop.mjs / autonomy-relations.mjs — policy
// này là lớp MỚI, cron legacy giữ nguyên behavior sẵn có.

// Contract (plan §18.3, mirror dependency-contract.d.mts):
// @typedef {{state:'not_required'}} DependencyNotRequired
// @typedef {{state:'known', blockers:string[], checkedAt:number}} DependencyKnown
// @typedef {{state:'unknown', reason:string, checkedAt:number}} DependencyUnknown
// @typedef {DependencyNotRequired|DependencyKnown|DependencyUnknown} DependencyResult

// Shape lạ = không khớp đúng một trong 3 variant của DependencyResult:
// thiếu state, state lạ, hoặc variant thiếu trường bắt buộc (known phải có
// blockers[], unknown phải có reason) — strict deny fail-closed, legacy allow.
function resultShapeError(result) {
  if (!result || typeof result !== 'object') {
    return 'result missing or not an object'
  }
  switch (result.state) {
    case 'not_required':
      return null
    case 'known':
      return Array.isArray(result.blockers) ? null : 'known result missing blockers array'
    case 'unknown':
      return typeof result.reason === 'string' && result.reason !== ''
        ? null
        : 'unknown result missing reason'
    default:
      return `unknown state ${String(result.state)}`
  }
}

// @param {DependencyResult} result — từ createDependencyReader() (BO-002A)
// @param {{mode?: 'company_strict'|'legacy'}} opts — mode default company_strict
// @returns {{allow: boolean, reason: string}}
export function decideDispatch(result, { mode = 'company_strict' } = {}) {
  const shapeError = resultShapeError(result)
  if (shapeError) {
    if (mode === 'legacy') {
      return {
        allow: true,
        reason: `legacy fail-open: dependency state unreadable (${shapeError})`
      }
    }
    return { allow: false, reason: `company_strict deny: ${shapeError}` }
  }
  if (mode === 'legacy') {
    // §18.4 fail-open nguyên trạng: mọi result đều cho phép, reason mô tả state.
    if (result.state === 'known') {
      const n = result.blockers.length
      return {
        allow: true,
        reason: `legacy fail-open: known, ${n} active blocker(s)${
          n > 0 ? ` (${result.blockers.join(', ')})` : ''
        }`
      }
    }
    if (result.state === 'unknown') {
      return { allow: true, reason: `legacy fail-open: unknown — ${result.reason}` }
    }
    return { allow: true, reason: 'legacy fail-open: not_required' }
  }
  // company_strict (default):
  if (result.state === 'unknown') {
    return { allow: false, reason: `company_strict deny: unknown — ${result.reason}` }
  }
  if (result.state === 'known' && result.blockers.length > 0) {
    return {
      allow: false,
      reason: `company_strict deny: active blockers (${result.blockers.join(', ')})`
    }
  }
  if (result.state === 'known') {
    return { allow: true, reason: 'company_strict allow: known, no active blockers' }
  }
  return { allow: true, reason: 'company_strict allow: not_required' }
}
