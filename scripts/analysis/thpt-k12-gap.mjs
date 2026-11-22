// HOI-87 — audit gap THPT/K12: đếm enum Question/Answer của doltech k10/g12/hsa
// vs wakii legacy-map (families k10/g12/hsa). Chỉ quét object có tên chứa
// Question/Answer (loại subject/status/view-mode noise). Tái chạy được:
//   node scripts/analysis/thpt-k12-gap.mjs /Users/hoivu/Documents/doltech
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'

const dol = process.argv[2] || '../doltech'
const wakiiRoot = process.cwd()
const libs = ['k10', 'g12', 'hsa'].map((d) => join(dol, 'libs/modules/src/lib', d))

const files = []
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && files.push(p)
  }
}
libs.forEach((l) => { try { walk(l) } catch {} })

// object enum: tên chứa Question/Answer → gom value trong cùng object
const enums = new Map() // enumName -> Set(values)
for (const f of files) {
  const s = readFileSync(f, 'utf8')
  const re = /export const (\w*(?:Question|Answer)\w*Enum) = \{([^}]*)\}/g
  let m
  while ((m = re.exec(s))) {
    const name = m[1]
    const vals = [...m[2].matchAll(/'([A-Z][A-Z0-9_]+)'/g)].map((x) => x[1])
    if (!enums.has(name)) enums.set(name, new Set())
    vals.forEach((v) => enums.get(name).add(v))
  }
}

const mapSrc = readFileSync(join(wakiiRoot, 'app/shared/question/src/legacy-map.ts'), 'utf8')
const mapped = new Set(
  [...mapSrc.matchAll(/mapKey: "(?:k10|g12|hsa):[^"]+", kind: "(?:question|answer)-type", semantic: "[^"]+", value: "([A-Za-z0-9_]+)"/g)].map((m) => m[1])
)

let total = 0
const lines = ['# THPT/K12 gap audit (HOI-87)', '', '| enum doltech | values | thiếu trong legacy-map |', '|---|---|---|']
const allMissing = new Set()
for (const [name, vals] of [...enums].sort()) {
  total += vals.size
  const miss = [...vals].filter((v) => !mapped.has(v))
  miss.forEach((v) => allMissing.add(v))
  lines.push(`| ${name} | ${vals.size} | ${miss.length ? miss.join(', ') : '—' } |`)
}
lines.push('', `Tổng values: ${total} · đã map: ${total - allMissing.size} · thiếu: ${allMissing.size}`)
if (allMissing.size) lines.push('', 'Danh sách thiếu: ' + [...allMissing].join(', '))
console.log(lines.join('\n'))
