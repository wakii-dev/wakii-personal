// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import '../__fixtures__/settings-persistence-test-fixture'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { AgentDefinition } from '../../../../../shared/agents/agent-definition-contract'
import { ManageAgentsSettingsPane } from './ManageAgentsSettingsPane'

import { toast } from 'sonner'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const agents: AgentDefinition[] = [
  {
    name: 'be-dev',
    description: 'Backend dev agent',
    group: null,
    source: 'bundled',
    path: '/home/.claude/agents/be-dev.md',
    content: 'Writes backend code.'
  },
  {
    name: 'worker-x',
    description: 'Does chores',
    group: null,
    source: 'home',
    path: '/home/.claude/agents/worker-x.md',
    content: '# worker-x\nPolishes fences.'
  },
  {
    name: 'ba-analyst',
    description: 'Analyst',
    group: 'ba',
    source: 'home',
    path: '/home/.claude/agents/ba/ba-analyst.md',
    content: 'Business analysis.'
  }
]

const calls = { create: 0, update: 0, del: 0 }
let listed = agents
let readFailMode: 'ok' | 'error' | 'reject' = 'ok'

beforeEach(() => {
  readFailMode = 'ok'
  // happy-dom không có preload → window.api có thể chưa tồn tại.
  if (!window.api) {
    Object.defineProperty(window, 'api', { configurable: true, value: {} })
  }
  Object.defineProperty(window.api, 'agents', {
    configurable: true,
    value: {
      list: vi.fn(async () => ({ ok: true as const, agents: listed })),
      createHomeAgent: vi.fn(async (input: { name: string }) => {
        calls.create += 1
        return { ok: true as const, path: `/home/.claude/agents/${input.name}.md` }
      }),
      readHomeAgent: vi.fn(async (input: { name: string }) => {
        if (readFailMode === 'error') {
          return { ok: false as const, error: 'agent-read-missing-agent' }
        }
        if (readFailMode === 'reject') {
          throw new Error('IPC read exploded')
        }
        return {
          ok: true as const,
          markdown: `---\nname: ${input.name}\ndescription: "Does chores"\n---\n\nPolishes fences.\n`
        }
      }),
      updateHomeAgent: vi.fn(async () => {
        calls.update += 1
        return { ok: true as const, previous: 30 }
      }),
      deleteHomeAgent: vi.fn(async () => {
        calls.del += 1
        return { ok: true as const }
      })
    }
  })
})

function mount(): void {
  render(
    <TooltipProvider>
      <ManageAgentsSettingsPane />
    </TooltipProvider>
  )
}

it('lists bundled and home agents grouped, with group badge for subfolder agents', async () => {
  mount()
  await waitFor(() => expect(screen.getByTestId('manage-agents-pane')).toBeTruthy())
  expect(screen.getByText('be-dev')).toBeTruthy()
  expect(screen.getByText('worker-x')).toBeTruthy()
  expect(screen.getByText('ba-analyst')).toBeTruthy()
  expect(screen.getByText('ba')).toBeTruthy()
  expect(screen.getByText('bundled')).toBeTruthy()
  expect(screen.getByText('read-only')).toBeTruthy()
})

it('searches full-text across description and body content', async () => {
  mount()
  await waitFor(() => expect(screen.getByText('worker-x')).toBeTruthy())
  fireEvent.change(screen.getByTestId('agent-search-input'), { target: { value: 'fences' } })
  await waitFor(() => expect(screen.queryByText('be-dev')).toBeNull())
  expect(screen.getByText('worker-x')).toBeTruthy()
})

it('warns on duplicate name and creates a home agent', async () => {
  mount()
  await waitFor(() => expect(screen.getByText('be-dev')).toBeTruthy())
  fireEvent.click(screen.getByTestId('create-agent-toggle'))
  fireEvent.change(screen.getByTestId('create-agent-name'), { target: { value: 'be-dev' } })
  await waitFor(() => expect(screen.getByTestId('agent-duplicate-warning')).toBeTruthy())
  fireEvent.change(screen.getByTestId('create-agent-name'), { target: { value: 'new-agent' } })
  fireEvent.change(screen.getByTestId('create-agent-description'), { target: { value: 'Desc' } })
  fireEvent.change(screen.getByTestId('create-agent-content'), { target: { value: 'Body text.' } })
  fireEvent.click(screen.getByTestId('create-agent-submit'))
  await waitFor(() => expect(calls.create).toBe(1))
})

it('edits a home agent through the modal diff editor', async () => {
  mount()
  await waitFor(() => expect(screen.getByTestId('edit-agent-worker-x')).toBeTruthy())
  fireEvent.click(screen.getByTestId('edit-agent-worker-x'))
  await waitFor(() => expect(screen.getByTestId('agent-editor')).toBeTruthy())
  fireEvent.change(screen.getByTestId('edit-agent-description'), {
    target: { value: 'Updated desc' }
  })
  fireEvent.click(screen.getByTestId('save-agent-edit'))
  await waitFor(() => expect(calls.update).toBe(1))
})

it('deletes a home agent after confirm and hides actions on bundled rows', async () => {
  mount()
  await waitFor(() => expect(screen.getByTestId('delete-agent-worker-x')).toBeTruthy())
  expect(screen.queryByTestId('delete-agent-be-dev')).toBeNull()
  expect(screen.queryByTestId('edit-agent-be-dev')).toBeNull()
  fireEvent.click(screen.getByTestId('delete-agent-worker-x'))
  fireEvent.click(screen.getByTestId('confirm-agent-delete'))
  await waitFor(() => expect(calls.del).toBe(1))
})

it('read failure opens no modal, shows toast + visible error instead of a dead button', async () => {
  readFailMode = 'error'
  mount()
  await waitFor(() => expect(screen.getByTestId('edit-agent-worker-x')).toBeTruthy())
  fireEvent.click(screen.getByTestId('edit-agent-worker-x'))
  await waitFor(() => expect(toast.error).toHaveBeenCalled())
  expect(screen.queryByTestId('agent-editor')).toBeNull()
  expect(screen.getByTestId('agent-error-banner')).toBeTruthy()
})

it('read rejection is caught and reported, never silent', async () => {
  readFailMode = 'reject'
  mount()
  await waitFor(() => expect(screen.getByTestId('edit-agent-worker-x')).toBeTruthy())
  fireEvent.click(screen.getByTestId('edit-agent-worker-x'))
  await waitFor(() => expect(toast.error).toHaveBeenCalled())
  expect(screen.queryByTestId('agent-editor')).toBeNull()
})
