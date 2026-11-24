// @vitest-environment happy-dom

// Company name build-time (Wakii 23:2x) — label render theo env: mock module
// companyName 'Acme' (trường hợp env ĐẶT lúc build); trường hợp env không đặt
// (null → fallback 'Company pool') nằm ở CompanyRosterPanel.test.tsx.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../shared/company/company-name', () => ({ companyName: 'Acme' }))

const rosterList = vi.fn<() => Promise<{ ok: true; members: unknown[] }>>(() =>
  Promise.resolve({ ok: true, members: [] })
)

beforeEach(() => {
  Object.assign(window, {
    api: {
      companyHr: { rosterList, rosterAssign: vi.fn(), rosterUpsert: vi.fn(), hireBots: vi.fn() }
    }
  })
})

import { CompanyRosterPanel } from './CompanyRosterPanel'

let root: Root | null = null
let container: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = null
  container = null
})

function renderPanel() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root?.render(<CompanyRosterPanel selectedGroupId={null} />)
  })
  return act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('CompanyRosterPanel — label pool theo company name build-time', () => {
  it('env đặt: label pool dùng tên custom thay "Company pool"', async () => {
    await renderPanel()
    const text = container?.textContent ?? ''
    expect(text).toContain('Acme pool')
    expect(text).not.toContain('Company pool')
  })
})
