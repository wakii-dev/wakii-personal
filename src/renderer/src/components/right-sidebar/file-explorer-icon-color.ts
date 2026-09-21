/**
 * Seti-parity icon colors (design A): code blue, JSON yellow, folder tan.
 * Values live in main.css as `--explorer-icon-*` tokens — never inline hex here.
 */
const ICON_COLOR_BY_EXTENSION: Record<string, string> = {
  ts: 'var(--explorer-icon-code)',
  tsx: 'var(--explorer-icon-code)',
  js: 'var(--explorer-icon-code)',
  jsx: 'var(--explorer-icon-code)',
  mjs: 'var(--explorer-icon-code)',
  cjs: 'var(--explorer-icon-code)',
  json: 'var(--explorer-icon-json)',
  md: 'var(--explorer-icon-code)',
  mdx: 'var(--explorer-icon-code)'
}

const ICON_COLOR_BY_NAME: Record<string, string> = {
  makefile: 'var(--explorer-icon-code)',
  dockerfile: 'var(--explorer-icon-code)'
}

export function getFileExplorerIconColor(relativePath: string, isDirectory: boolean): string {
  if (isDirectory) {
    return 'var(--explorer-icon-folder)'
  }
  const name = relativePath.toLowerCase()
  const exact = ICON_COLOR_BY_NAME[name]
  if (exact) {
    return exact
  }
  if (name.startsWith('.env')) {
    return 'var(--explorer-icon-code)'
  }
  const lastDot = name.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === name.length - 1) {
    return ''
  }
  return ICON_COLOR_BY_EXTENSION[name.slice(lastDot + 1)] ?? ''
}
