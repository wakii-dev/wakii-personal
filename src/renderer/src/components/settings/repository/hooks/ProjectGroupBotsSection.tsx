import { useCallback, useEffect, useState } from 'react'
import { UserPlus, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { rosterMemberAvatar } from '@/components/bots/roster-member-avatar'
import type { CompanyHrMember } from '../../../../../../preload/api/company-hr-api'
import { companyName } from '../../../../../../shared/company/company-name'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'

// Bots section trong Group Settings (Wakii 23:0x, task_6c260a0b5c65) — mô hình
// HR tập trung: group chỉ SEARCH và MỜI bot từ pool global (groupId null),
// gỡ = recall về pool. KHÔNG có đường tạo bot mới ở đây (hire/upsert cấm).

function reloadMembers(setMembers: (members: CompanyHrMember[]) => void): void {
  const hr = window.api?.companyHr
  if (!hr) {
    return
  }
  void hr.rosterList().then((result) => {
    if (result.ok) {
      setMembers(result.members)
    }
  })
}

export function ProjectGroupBotsSection({ group }: { group: ProjectGroup }): React.JSX.Element {
  const t = useTranslate()
  const [members, setMembers] = useState<CompanyHrMember[]>([])
  const [query, setQuery] = useState('')
  const bots = useBots()
  useEffect(() => {
    reloadMembers(setMembers)
  }, [group.id])
  const refresh = useCallback(() => reloadMembers(setMembers), [])
  const memberBots = members.filter((member) => member.groupId === group.id)
  const needle = query.trim().toLowerCase()
  const poolBots = members.filter(
    (member) =>
      member.groupId === null && (needle === '' || member.name.toLowerCase().includes(needle))
  )
  const invite = (id: string): void => {
    void window.api?.companyHr.rosterAssign({ id, groupId: group.id }).then(refresh)
  }
  const recall = (id: string): void => {
    void window.api?.companyHr.rosterAssign({ id, groupId: null }).then(refresh)
  }
  return (
    <div className="mt-6 space-y-3 border-t border-border/60 pt-5" data-group-bots-section="">
      <h3 className="text-sm font-semibold">{t('settings.groupBots.title', 'Bots')}</h3>
      <div className="flex flex-col gap-1" data-group-bot-members="">
        {memberBots.map((member) => (
          <div
            key={member.id}
            data-group-bot={member.id}
            className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <CarriedBotAvatar
                name={member.name}
                avatar={rosterMemberAvatar(member.name, bots)}
                className="size-5"
              />
              <span className="truncate text-[13px] font-medium">{member.name}</span>
              <Badge variant="secondary" data-member-role={member.role}>
                {member.role}
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-remove-member={member.id}
              aria-label={t('settings.groupBots.remove', 'Remove from group')}
              onClick={() => recall(member.id)}
            >
              <Undo2 className="size-3.5" />
            </Button>
          </div>
        ))}
        {memberBots.length === 0 ? (
          <div
            className="rounded-md border border-dashed border-border/60 px-2 py-3 text-center text-[12px] text-muted-foreground"
            data-group-bots-empty=""
          >
            {t(
              'settings.groupBots.empty',
              'No bots in this group yet — invite from the pool below.'
            )}
          </div>
        ) : null}
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={
          companyName
            ? t('settings.groupBots.searchPlaceholderCustom', 'Search {{name}} pool…', {
                name: companyName
              })
            : t('settings.groupBots.searchPlaceholder', 'Search company pool…')
        }
        data-bot-search=""
        className="h-7 text-[12px]"
      />
      <div className="flex flex-col gap-1" data-bot-pool="">
        {poolBots.map((member) => (
          <div
            key={member.id}
            data-pool-bot={member.id}
            className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <CarriedBotAvatar
                name={member.name}
                avatar={rosterMemberAvatar(member.name, bots)}
                className="size-5"
              />
              <span className="truncate text-[13px]">{member.name}</span>
              <Badge variant="secondary" data-member-role={member.role}>
                {member.role}
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-invite-member={member.id}
              aria-label={t('settings.groupBots.invite', 'Invite to group')}
              onClick={() => invite(member.id)}
            >
              <UserPlus className="size-3.5" />
            </Button>
          </div>
        ))}
        {poolBots.length === 0 ? (
          <div className="px-2 py-2 text-center text-[12px] text-muted-foreground">
            {companyName
              ? t('settings.groupBots.poolEmptyCustom', 'No bots in the {{name}} pool match.', {
                  name: companyName
                })
              : t('settings.groupBots.poolEmpty', 'No bots in the company pool match.')}
          </div>
        ) : null}
      </div>
    </div>
  )
}
