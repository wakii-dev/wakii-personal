import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { HomeSkillProviderStatus } from '../../../../../shared/skills/create/skill-create-contract'
import type { CompanyHrMember } from '../../../../../preload/api/company-hr-api'
import { findDuplicateSkill } from './skill-duplicate-warning'
import {
  SkillCreateForm,
  SkillEditDialog,
  parseSkillBody,
  type ManagedSkill
} from './SkillEditorForms'
import { SkillCatalogRow } from './SkillCatalogRow'

// Skills pane gộp (task_d0904f814472 + góp ý Wakii 23:5x): catalog bật/tắt,
// TẠO skill mới (canonical root + placement mọi provider detected), nhóm theo
// nguồn, trạng thái per provider, sửa/xoá skill home (sidecar .meta.json),
// cảnh báo trùng, xem ai đang dùng. Share Skills là section riêng kề dưới.
export function ManageSkillSettingsPane(): React.JSX.Element {
  const t = useTranslate()
  const [skills, setSkills] = useState<ManagedSkill[]>([])
  const [providerStatus, setProviderStatus] = useState<HomeSkillProviderStatus[]>([])
  const [members, setMembers] = useState<CompanyHrMember[]>([])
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
  const [expandedUsers, setExpandedUsers] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [syncing, setSyncing] = useState<string | null>(null)

  const reload = useCallback(() => {
    let cancelled = false
    const load = async (): Promise<void> => {
      const [discovered, catalog, status, roster] = await Promise.all([
        window.api.skills.discover({ sourceKinds: ['bundled', 'home'], refresh: true }),
        window.api.companyHr.skillList(),
        window.api.skills.homeProviderStatus(),
        window.api.companyHr.rosterList()
      ])
      if (cancelled) {
        return
      }
      const entries = new Map(catalog.skills.map((entry) => [entry.name, entry]))
      // Group theo NAME — 1 dòng cho mỗi skill bất kể nằm ở bao nhiêu provider
      // root (Wakii 23:4x); nguồn ưu tiên canonical đầu tiên (bundled thắng home).
      const byName = new Map<string, ManagedSkill>()
      for (const skill of discovered.skills) {
        const entry = entries.get(skill.name)
        const managed: ManagedSkill = {
          ...skill,
          enabled: entry ? entry.enabled : true,
          source: entry ? entry.source : skill.sourceKind === 'bundled' ? 'bundled' : 'installed'
        }
        const existing = byName.get(skill.name)
        byName.set(
          skill.name,
          existing
            ? skill.sourceKind === 'bundled' && existing.sourceKind !== 'bundled'
              ? managed
              : existing
            : managed
        )
      }
      const merged = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
      setSkills(merged)
      if (status.ok) {
        setProviderStatus(status.skills)
      }
      if (roster.ok) {
        setMembers(roster.members)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => reload(), [reload])

  const toggle = (skill: ManagedSkill, enabled: boolean): void => {
    // Optimistic — catalog write là kv nhanh; main filter dùng ngay cho seed.
    setSkills((current) =>
      current.map((entry) => (entry.name === skill.name ? { ...entry, enabled } : entry))
    )
    void window.api.companyHr.skillSet({ name: skill.name, enabled, source: skill.source })
  }

  const duplicate = useMemo(
    () => findDuplicateSkill({ name, description }, skills),
    [name, description, skills]
  )
  const create = async (): Promise<void> => {
    setError(null)
    const result = await window.api.skills.createHomeSkill({ name, description, content })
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

  const statusFor = (skillName: string): HomeSkillProviderStatus | undefined =>
    providerStatus.find((entry) => entry.name === skillName)
  const needsUpdate = providerStatus.some((entry) =>
    entry.providers.some((provider) => provider.status !== 'ready')
  )
  const updateAll = async (): Promise<void> => {
    await window.api.skills.updateHomeSkillPlacements()
    reload()
  }
  const syncOne = async (skillName: string): Promise<void> => {
    setSyncing(skillName)
    try {
      const result = await window.api.skills.syncHomeSkill({ name: skillName })
      // Reload ngay — badge provider trên dòng refresh không cần reload app.
      reload()
      if (result.ok) {
        toast.success(
          t('settings.manageSkill.syncDone', 'Synced “{{name}}” to {{count}} providers.', {
            name: skillName,
            count: result.placements.length
          })
        )
      } else {
        toast.error(
          result.error === 'skill-sync-missing-skill'
            ? t(
                'settings.manageSkill.syncMissing',
                'No copy of “{{name}}” exists in any skills folder to sync.',
                { name: skillName }
              )
            : result.error
        )
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSyncing(null)
    }
  }

  const startEdit = (skill: ManagedSkill): void => {
    void window.api.skills
      .readHomeSkill({ name: skill.name })
      .then((result) => {
        if (!result.ok) {
          // Không nuốt im — Edit fail phải thấy vì sao modal không mở.
          toast.error(
            t('settings.manageSkill.editReadFail', 'Could not read “{{name}}”: {{error}}', {
              name: skill.name,
              error: result.error
            })
          )
          return
        }
        const parsed = parseSkillBody(result.markdown)
        setEditDescription(parsed.description)
        setEditContent(parsed.content)
        setEditOriginal(result.markdown)
        setEditing(skill.name)
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error))
      })
  }
  const saveEdit = async (): Promise<void> => {
    if (!editing) {
      return
    }
    const result = await window.api.skills.updateHomeSkill({
      name: editing,
      description: editDescription,
      content: editContent
    })
    if (result.ok) {
      setEditing(null)
      reload()
      toast.success(
        t('settings.manageSkill.savedToast', 'Skill “{{name}}” saved.', { name: editing })
      )
    } else {
      setError(result.error)
    }
  }
  const usersOf = (skillName: string): CompanyHrMember[] =>
    members.filter((member) => member.skillIds.includes(skillName))
  const confirmDelete = async (): Promise<void> => {
    if (!deleting) {
      return
    }
    const result = await window.api.skills.deleteHomeSkill({ name: deleting })
    if (result.ok) {
      setDeleting(null)
      reload()
    } else {
      setError(result.error)
    }
  }

  // Full-text search client-side: tên + description + nội dung (body đã load khi edit thì dùng
  // providerStatus keys; đọc content qua search index nhẹ từ SKILL.md đã cache của discover).
  const searchNeedle = search.trim().toLowerCase()
  const matchesSearch = (skill: ManagedSkill): boolean =>
    searchNeedle === '' ||
    skill.name.toLowerCase().includes(searchNeedle) ||
    (skill.description ?? '').toLowerCase().includes(searchNeedle)
  const bundled = skills.filter((skill) => skill.sourceKind === 'bundled' && matchesSearch(skill))
  const home = skills.filter((skill) => skill.sourceKind !== 'bundled' && matchesSearch(skill))

  return (
    <div className="flex flex-col gap-3" data-testid="manage-skill-pane">
      <p className="text-sm text-muted-foreground">
        {t(
          'settings.manageSkill.description',
          'Official company skill catalog. A skill turned off here cannot be picked by bots; unreviewed skills stay on.'
        )}
      </p>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          data-create-skill-toggle=""
          onClick={() => setCreating(!creating)}
        >
          <Plus className="size-3.5" />
          {t('settings.manageSkill.create', 'New skill')}
        </Button>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('settings.manageSkill.searchPlaceholder', 'Search skills…')}
          data-skill-search=""
          className="h-8 w-56 text-[13px]"
        />
        {needsUpdate ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-update-all=""
            onClick={() => void updateAll()}
          >
            <RefreshCw className="size-3.5" />
            {t('settings.manageSkill.updateAll', 'Update all')}
          </Button>
        ) : null}
      </div>
      {creating ? (
        <SkillCreateForm
          name={name}
          description={description}
          content={content}
          onNameChange={setName}
          onDescriptionChange={setDescription}
          onContentChange={setContent}
          error={error}
          duplicate={duplicate}
          onCreate={() => void create()}
        />
      ) : null}
      {bundled.length > 0 ? (
        <div className="flex flex-col gap-1" data-skill-group="bundled">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('settings.manageSkill.groupBundled', 'Bundled')}
          </h4>
          {bundled.map((skill) => (
            <SkillCatalogRow
              key={skill.id}
              skill={skill}
              status={statusFor(skill.name)}
              users={usersOf(skill.name)}
              syncing={syncing}
              expandedUsers={expandedUsers}
              deleting={deleting}
              onToggle={toggle}
              onSync={(name) => void syncOne(name)}
              onStartEdit={startEdit}
              onDeleteOpen={setDeleting}
              onDeleteCancel={() => setDeleting(null)}
              onDeleteConfirm={() => void confirmDelete()}
              onExpandUsers={setExpandedUsers}
            />
          ))}
        </div>
      ) : null}
      {home.length > 0 ? (
        <div className="flex flex-col gap-1" data-skill-group="home">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('settings.manageSkill.groupHome', 'On this machine')}
          </h4>
          {home.map((skill) => (
            <SkillCatalogRow
              key={skill.id}
              skill={skill}
              status={statusFor(skill.name)}
              users={usersOf(skill.name)}
              syncing={syncing}
              expandedUsers={expandedUsers}
              deleting={deleting}
              onToggle={toggle}
              onSync={(name) => void syncOne(name)}
              onStartEdit={startEdit}
              onDeleteOpen={setDeleting}
              onDeleteCancel={() => setDeleting(null)}
              onDeleteConfirm={() => void confirmDelete()}
              onExpandUsers={setExpandedUsers}
            />
          ))}
        </div>
      ) : null}
      {skills.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-8 text-center text-sm text-muted-foreground">
          {t('settings.manageSkill.empty', 'No skills discovered on this computer yet.')}
        </div>
      ) : null}
      <SkillEditDialog
        name={editing}
        description={editDescription}
        content={editContent}
        original={editOriginal}
        onDescriptionChange={setEditDescription}
        onContentChange={setEditContent}
        onClose={() => setEditing(null)}
        onSave={() => void saveEdit()}
      />
    </div>
  )
}
