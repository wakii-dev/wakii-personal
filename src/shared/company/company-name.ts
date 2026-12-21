// Company display name (Wakii 23:2x) — nguồn DUY NHẤT là env ORCA_COMPANY_NAME
// define lúc build (electron.vite.config.ts); null khi env không đặt → caller
// fallback text mặc định ("Orca" / "Company pool"). KHÔNG kv, KHÔNG Settings input.
export function resolveCompanyName(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  const trimmed = raw.trim()
  return trimmed ? trimmed : null
}

declare const ORCA_COMPANY_NAME: string | null

export const companyName: string | null = resolveCompanyName(
  // oxlint-disable-next-line unicorn/no-typeof-undefined -- ORCA_COMPANY_NAME là define build-time; so === undefined sẽ ReferenceError khi define không có
  typeof ORCA_COMPANY_NAME === 'undefined' ? null : ORCA_COMPANY_NAME
)
