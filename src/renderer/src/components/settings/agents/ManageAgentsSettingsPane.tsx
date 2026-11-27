import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type { AgentDefinition } from '../../../../../shared/agents/agent-definition-contract'
import { RecoverableRenderErrorBoundary } from '../../error-boundaries/RecoverableRenderErrorBoundary'

function parseAgentBody(markdown: string): { description: string; content: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown)
  const frontmatter = match?.[1] ?? ''
  const description = /^description:\s*"?(.*?)"?\s*$/m.exec(frontmatter)?.[1] ?? ''
  return { description, content: markdown.slice(match?.[0].length ?? 0).trim() }
}

// Agents pane (lane exec-agents-mgmt): quản lý danh mục agent definition
// (~/.claude/agents — root + subfolder group), mô hình tương tự lane Skills.
// Không đụng cơ chế bot dùng agent (roster role + brief).
export function ManageAgentsSettingsPane(): React.JSX.Element {
  const t = useTranslate()
  const [agents, setAgents] = useState<AgentDefinition[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [content, setContent] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [editDescription, setEditDescription] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editOriginal, setEditOriginal] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const reload = useCallback(() => {
    let cancelled = false
    const load = async (): Promise<void> => {
      const result = await window.api.agents.list()
      if (!cancelled && result.ok) {
        setAgents(result.agents)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => reload(), [reload])

  const duplicate = useMemo(
    () => agents.find((agent) => agent.name === name.trim()) ?? null,
    [agents, name]
  )
  const create = async (): Promise<void> => {
    setError(null)
    const result = await window.api.agents.createHomeAgent({ name, description, content })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setName('')
    setDescription('')
    setContent('')
    setCreating(false)
    reload()
  }

  // Dead-button cấm: read fail (bất kỳ lý do) phải hiện lỗi + toast, không im lặng.
  const startEdit = (agent: AgentDefinition): void => {
    window.api.agents
      .readHomeAgent({ name: agent.name })
      .then((result) => {
        if (!result.ok) {
          reportReadFailure(agent.name, result.error)
          return
        }
        const parsed = parseAgentBody(result.markdown)
        setEditDescription(parsed.description)
        setEditContent(parsed.content)
        setEditOriginal(result.markdown)
        setEditing(agent.name)
      })
      .catch((error: unknown) => {
        reportReadFailure(agent.name, error instanceof Error ? error.message : String(error))
      })
  }
  const reportReadFailure = (agentName: string, detail: string): void => {
    setError(detail)
    toast.error(
      t('settings.manageAgents.readFailed', 'Could not open “{{name}}” for editing: {{error}}', {
        name: agentName,
        error: detail
      })
    )
  }
  const saveEdit = async (): Promise<void> => {
    if (!editing) {
      return
    }
    const result = await window.api.agents.updateHomeAgent({
      name: editing,
      description: editDescription,
      content: editContent
    })
    if (result.ok) {
      setEditing(null)
      reload()
      toast.success(
        t('settings.manageAgents.savedToast', 'Agent “{{name}}” saved.', { name: editing })
      )
    } else {
      setError(result.error)
    }
  }
  const confirmDelete = async (): Promise<void> => {
    if (!deleting) {
      return
    }
    const result = await window.api.agents.deleteHomeAgent({ name: deleting })
    if (result.ok) {
      setDeleting(null)
      reload()
    } else {
      setError(result.error)
    }
  }

  // Full-text search client-side: name + description + body (list payload).
  const searchNeedle = search.trim().toLowerCase()
  const matches = (agent: AgentDefinition): boolean =>
    searchNeedle === '' ||
    agent.name.toLowerCase().includes(searchNeedle) ||
    agent.description.toLowerCase().includes(searchNeedle) ||
    agent.content.toLowerCase().includes(searchNeedle)
  const bundled = agents.filter((agent) => agent.source === 'bundled' && matches(agent))
  const home = agents.filter((agent) => agent.source !== 'bundled' && matches(agent))

  const renderRow = (agent: AgentDefinition): React.JSX.Element => {
    const isHome = agent.source !== 'bundled'
    return (
      <div
        key={agent.path}
        data-agent-name={agent.name}
        className="flex items-center justify-between gap-4 rounded-lg border border-border/60 bg-card/30 px-4 py-3"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{agent.name}</span>
            <span className="rounded border border-border/60 px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
              {isHome
                ? t('settings.manageAgents.sourceHome', 'home')
                : t('settings.manageAgents.sourceBundled', 'bundled')}
              {!isHome ? (
                <span className="text-[10px] text-muted-foreground">
                  {t('settings.manageAgents.readOnly', 'read-only')}
                </span>
              ) : null}
            </span>
            {agent.group ? (
              <span className="rounded border border-border/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {agent.group}
              </span>
            ) : null}
          </div>
          {agent.description ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{agent.description}</p>
          ) : null}
        </div>
        {isHome ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-testid={`edit-agent-${agent.name}`}
              aria-label={t('settings.manageAgents.edit', 'Edit agent')}
              onClick={() => startEdit(agent)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-testid={`delete-agent-${agent.name}`}
              aria-label={t('settings.manageAgents.delete', 'Delete agent')}
              onClick={() => setDeleting(agent.name)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <RecoverableRenderErrorBoundary boundaryId="settings.manage-agents" surface="page" compact>
      <div className="flex flex-col gap-3" data-testid="manage-agents-pane">
        <p className="text-sm text-muted-foreground">
          {t(
            'settings.manageAgents.description',
            'Agent definitions on this machine (~/.claude/agents). Bots pick a role and its brief from this catalog; bundled agents stay read-only.'
          )}
        </p>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="create-agent-toggle"
            onClick={() => setCreating(!creating)}
          >
            <Plus className="size-3.5" />
            {t('settings.manageAgents.create', 'New agent')}
          </Button>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('settings.manageAgents.searchPlaceholder', 'Search agents…')}
            data-testid="agent-search-input"
            className="h-8 w-56 text-[13px]"
          />
        </div>
        {error && !creating && editing === null ? (
          <p className="text-xs text-destructive" data-testid="agent-error-banner">
            {error}
          </p>
        ) : null}
        {creating ? (
          <div
            className="flex flex-col gap-2 rounded-lg border border-border/60 p-3"
            data-agent-create-form=""
          >
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('settings.manageAgents.namePlaceholder', 'agent-name (kebab-case)')}
              data-testid="create-agent-name"
              className="h-8 text-[13px]"
            />
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('settings.manageAgents.descriptionPlaceholder', 'Description')}
              data-testid="create-agent-description"
              className="h-8 text-[13px]"
            />
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={6}
              placeholder={t('settings.manageAgents.contentPlaceholder', 'Markdown instructions…')}
              data-testid="create-agent-content"
              className="font-mono text-xs"
            />
            {duplicate ? (
              <p className="text-xs text-status-warning-text" data-testid="agent-duplicate-warning">
                {t(
                  'settings.manageAgents.duplicateName',
                  'An agent named “{{name}}” already exists.',
                  {
                    name: duplicate.name
                  }
                )}
              </p>
            ) : null}
            {error ? (
              <p className="text-xs text-destructive" data-create-error="">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                data-testid="create-agent-submit"
                disabled={duplicate !== null || name.trim() === '' || content.trim() === ''}
                onClick={() => void create()}
              >
                {t('settings.manageAgents.createSubmit', 'Create agent')}
              </Button>
            </div>
          </div>
        ) : null}
        {bundled.length > 0 ? (
          <div className="flex flex-col gap-1" data-agent-group="bundled">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t('settings.manageAgents.groupBundled', 'Bundled')}
            </h4>
            {bundled.map(renderRow)}
          </div>
        ) : null}
        {home.length > 0 ? (
          <div className="flex flex-col gap-1" data-agent-group="home">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t('settings.manageAgents.groupHome', 'On this machine')}
            </h4>
            {home.map(renderRow)}
          </div>
        ) : null}
        {agents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-8 text-center text-sm text-muted-foreground">
            {t('settings.manageAgents.empty', 'No agent definitions on this computer yet.')}
          </div>
        ) : null}
        {deleting ? (
          <div
            className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3"
            data-agent-delete-confirm=""
          >
            <p className="text-xs">
              {t(
                'settings.manageAgents.deleteImpact',
                'Delete the definition file from ~/.claude/agents. Bots already using it keep their brief until re-seeded.'
              )}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setDeleting(null)}>
                {t('settings.manageAgents.cancel', 'Cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                data-testid="confirm-agent-delete"
                onClick={() => void confirmDelete()}
              >
                {t('settings.manageAgents.deleteConfirm', 'Delete')}
              </Button>
            </div>
          </div>
        ) : null}
        <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent data-testid="agent-editor">
            <DialogHeader>
              <DialogTitle data-edit-name="">
                {t('settings.manageAgents.editTitle', 'Edit agent — {{name}}', { name: editing })}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'settings.manageAgents.editDescription',
                  'Saved to ~/.claude/agents as a single markdown definition.'
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Input
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                placeholder={t('settings.manageAgents.descriptionPlaceholder', 'Description')}
                data-testid="edit-agent-description"
                className="h-8 text-[13px]"
              />
              <Textarea
                value={editContent}
                onChange={(event) => setEditContent(event.target.value)}
                rows={10}
                data-edit-content=""
                className="font-mono text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <pre
                  data-diff-old=""
                  className="scrollbar-sleek max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[11px] text-muted-foreground"
                >
                  {editOriginal}
                </pre>
                <pre
                  data-diff-new=""
                  className="scrollbar-sleek max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[11px]"
                >
                  {editing ? agentFrontmatterPreview(editing, editDescription, editContent) : ''}
                </pre>
              </div>
              {error ? (
                <p className="text-xs text-destructive" data-edit-error="">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>
                {t('settings.manageAgents.cancel', 'Cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                data-testid="save-agent-edit"
                onClick={() => void saveEdit()}
              >
                {t('settings.manageAgents.save', 'Save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RecoverableRenderErrorBoundary>
  )
}

function agentFrontmatterPreview(name: string, description: string, content: string): string {
  const quoted = description.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `---\nname: ${name}\ndescription: "${quoted}"\n---\n\n${content.trim()}\n`
}
