import { RefreshCw, Pencil, Trash2, Users } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { CompanyHrMember } from '../../../../../preload/api/company-hr-api'
import type { HomeSkillProviderStatus } from '../../../../../shared/skills/create/skill-create-contract'
import { PROVIDER_NAMES, type ManagedSkill } from './SkillEditorForms'

// Row catalog tách từ ManageSkillSettingsPane (max-lines): tên + nguồn, badge
// trạng thái per provider, hành động sync/edit/delete (home) hoặc edit-disabled
// (bundled), who-uses + confirm xoá. DOM/data-* giữ nguyên cho tests.

export function SkillCatalogRow(props: {
  skill: ManagedSkill
  status: HomeSkillProviderStatus | undefined
  users: CompanyHrMember[]
  syncing: string | null
  expandedUsers: string | null
  deleting: string | null
  onToggle: (skill: ManagedSkill, enabled: boolean) => void
  onSync: (name: string) => void
  onStartEdit: (skill: ManagedSkill) => void
  onDeleteOpen: (name: string) => void
  onDeleteCancel: () => void
  onDeleteConfirm: () => void
  onExpandUsers: (name: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { skill } = props
  const status = props.status
  const isHome = skill.sourceKind !== 'bundled'
  const users = props.users
  return (
    <div
      key={skill.id}
      data-skill-name={skill.name}
      data-enabled={skill.enabled ? 'true' : 'false'}
      className="flex flex-col gap-2 rounded-lg border border-border/60 bg-card/30 px-4 py-3"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{skill.name}</span>
            <span className="rounded border border-border/60 px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
              {skill.sourceKind === 'bundled'
                ? t('settings.manageSkill.sourceBundled', 'bundled')
                : t('settings.manageSkill.sourceHome', 'home')}
            </span>
          </div>
          {skill.description ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{skill.description}</p>
          ) : null}
          {status ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1" data-provider-status="">
              {status.providers.map((provider) => (
                <Badge
                  key={provider.provider}
                  variant={
                    provider.status === 'ready'
                      ? 'secondary'
                      : provider.status === 'missing'
                        ? 'outline'
                        : 'warning'
                  }
                  data-provider={provider.provider}
                  data-provider-state={provider.status}
                >
                  {PROVIDER_NAMES[provider.provider] ?? provider.provider}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isHome ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-sync-skill={skill.name}
                data-syncing={props.syncing === skill.name ? 'true' : undefined}
                disabled={props.syncing === skill.name}
                aria-label={t('settings.manageSkill.sync', 'Sync to all providers')}
                onClick={() => props.onSync(skill.name)}
              >
                <RefreshCw
                  className={props.syncing === skill.name ? 'size-3.5 animate-spin' : 'size-3.5'}
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-edit-skill={skill.name}
                aria-label={t('settings.manageSkill.edit', 'Edit skill')}
                onClick={() => props.onStartEdit(skill)}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-delete-skill={skill.name}
                aria-label={t('settings.manageSkill.delete', 'Delete skill')}
                onClick={() => props.onDeleteOpen(skill.name)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          ) : (
            // Bundled: nút hiện rõ nhưng disabled + tooltip lý do — không ẩn im.
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    data-edit-skill={skill.name}
                    data-edit-disabled=""
                    disabled
                    aria-label={t('settings.manageSkill.edit', 'Edit skill')}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {t(
                    'settings.manageSkill.editBundledTooltip',
                    'Bundled — shipped with Wakii, cannot be edited.'
                  )}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            data-who-uses={skill.name}
            aria-label={t('settings.manageSkill.whoUses', 'See who uses this skill')}
            onClick={() =>
              props.onExpandUsers(props.expandedUsers === skill.name ? null : skill.name)
            }
          >
            <Users className="size-3.5" />
          </Button>
          <Switch
            checked={skill.enabled}
            onCheckedChange={(checked) => props.onToggle(skill, checked)}
            aria-label={skill.name}
          />
        </div>
      </div>
      {props.expandedUsers === skill.name ? (
        <div className="rounded-md border border-border/60 px-3 py-2 text-xs" data-skill-users="">
          {users.length === 0 ? (
            <span className="text-muted-foreground">
              {t('settings.manageSkill.noUsers', 'No roster member links this skill yet.')}
            </span>
          ) : (
            users.map((member) => (
              <div key={member.id} data-skill-user={member.name}>
                {member.name}
              </div>
            ))
          )}
        </div>
      ) : null}
      {props.deleting === skill.name ? (
        <div
          className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3"
          data-skill-delete-confirm=""
        >
          <p className="text-xs">
            {t(
              'settings.manageSkill.deleteImpact',
              'Delete from the canonical root and every provider placement. Roster members still linking it: {{names}}',
              {
                names:
                  users.length > 0
                    ? users.map((member) => member.name).join(', ')
                    : t('settings.manageSkill.deleteNoUsers', 'none')
              }
            )}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={props.onDeleteCancel}>
              {t('settings.manageSkill.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              data-confirm-delete=""
              onClick={props.onDeleteConfirm}
            >
              {t('settings.manageSkill.deleteConfirm', 'Delete')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
