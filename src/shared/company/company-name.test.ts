// Company name build-time (Wakii 23:2x) — resolver env 2 giá trị: đặt / không đặt.
// Vitest không chạy qua electron.vite define → companyName export resolve null
// (typeof guard), không nổ ReferenceError khi build chưa inject.
import { describe, expect, it } from 'vitest'
import { companyName, resolveCompanyName } from './company-name'

describe('resolveCompanyName — env ORCA_COMPANY_NAME lúc build', () => {
  it('env đặt: trả tên đã trim', () => {
    expect(resolveCompanyName('Acme Corp')).toBe('Acme Corp')
    expect(resolveCompanyName('  Acme  ')).toBe('Acme')
  })

  it('env không đặt / rỗng / whitespace: null → caller fallback mặc định', () => {
    expect(resolveCompanyName(undefined)).toBeNull()
    expect(resolveCompanyName(null)).toBeNull()
    expect(resolveCompanyName('')).toBeNull()
    expect(resolveCompanyName('   ')).toBeNull()
    expect(resolveCompanyName(42)).toBeNull()
  })

  it('export companyName khi test không define: null, không nổ', () => {
    expect(companyName).toBeNull()
  })
})
