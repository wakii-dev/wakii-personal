// HOI-46 TASK B2 — Quality gate trước khi PR được coi là merged-ready.
// Seam mở PR → caller (monitorPrs) lấy diff PR rồi đưa vào đây. 3 check:
// (a) có test file trong diff HOẶC skipTestReason nêu lý do bỏ qua,
// (b) không file rác (__pycache__/*.pyc/.DS_Store),
// (c) diff ≤ maxChangedLines (ngưỡng lớn bất thường).
// Pure lib: KHÔNG gọi gh/network — diffText inject. Fail → caller không đánh
// merged-ready + tin ⚠️ vào room nêu mục fail.
const JUNK_PATTERNS = [
  /(^|\/)__pycache__\//,
  /\.pyc$/i,
  /(^|\/)\.DS_Store$/,
]

// Parse tên file từ unified diff (dòng `+++ b/<path>`, bỏ /dev/null).
export function parseDiffFiles(diffText) {
  const files = []
  for (const line of String(diffText || '').split('\n')) {
    const m = /^\+\+\+ b\/(.+)$/.exec(line)
    if (m && !files.includes(m[1])) {files.push(m[1])}
  }
  return files
}

export function isTestFile(path) {
  const p = String(path || '').replace(/\\/g, '/')
  return /(^|\/)(__tests__|tests?)\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p)
}

export function findJunkFiles(files) {
  return (files || []).filter((f) => JUNK_PATTERNS.some((re) => re.test(f)))
}

// Trả { pass, failures: [{ check, detail }] } — pass true chỉ khi 0 failure.
export function runQualityGate({ diffText, skipTestReason, maxChangedLines = 3000 } = {}) {
  const files = parseDiffFiles(diffText)
  const failures = []
  // (a) test file trong diff HOẶC lý do bỏ qua (từ ticket/PR body — caller inject)
  if (!files.some(isTestFile) && !String(skipTestReason || '').trim()) {
    failures.push({ check: 'test-file', detail: 'diff không có test file và không nêu lý do bỏ qua' })
  }
  // (b) file rác
  const junk = findJunkFiles(files)
  if (junk.length) {
    failures.push({ check: 'junk-files', detail: `file rác trong diff: ${  junk.join(', ')}` })
  }
  // (c) ngưỡng diff lớn bất thường (đếm dòng trong diffText — gồm cả context)
  const changedLines = String(diffText || '').split('\n').length
  if (changedLines > maxChangedLines) {
    failures.push({ check: 'diff-size', detail: `${changedLines  } dòng diff > ngưỡng ${  maxChangedLines}` })
  }
  return { pass: failures.length === 0, files, changedLines, failures }
}

// Text tin ⚠️ vào room khi gate fail — 1 dòng nêu đủ mục fail.
export function buildGateFailText(ticket, failures) {
  const items = (failures || []).map((f) => `${f.check  }: ${  f.detail}`).join(' | ')
  return `⚠️ Quality gate FAIL cho ${  (ticket && ticket.identifier) || '?'  } — không đánh merged-ready. ${  items}`
}
