import { useEffect, useState } from 'react'
import { Plus, Undo2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { toast } from 'sonner'
import { useBots } from '@/lib/bot-catalog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { CarriedBotAvatar } from './BotAvatar'
import { rosterMemberAvatar } from './roster-member-avatar'
import type { CompanyHrMember } from '../../../../preload/api/company-hr-api'
import { companyName } from '../../../../shared/company/company-name'

// Kho bots của group (Wakii 16:13, task_33da03e5dc3f slice 5b) — bảng member
// company roster theo selectedGroupId (null = pool công ty). Tuyển / thu về
// pool ngay trong khung; điều động sang phòng khác làm ở group kia (assign
// khi tuyển vào group đang mở). Bots view độc lập đã revert (24/11): panel
// giữ nguyên dạng prop, không còn mount — mount lại khi cần.
export function CompanyRosterPanel({
  selectedGroupId = null
}: {
  selectedGroupId?: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const bots = useBots()
  const [members, setMembers] = useState<CompanyHrMember[]>([])
  const [hireName, setHireName] = useState('')
  const [hireRole, setHireRole] = useState('')

  useEffect(() => {
    let cancelled = false
    void window.api.companyHr.rosterList().then((result) => {
      if (cancelled) {
        return
      }
      if (result.ok) {
        setMembers(result.members)
      } else {
        toast.error(result.error)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const inView = members.filter((member) => (member.groupId ?? null) === selectedGroupId)

  const hire = (): void => {
    const name = hireName.trim()
    if (!name) {
      return
    }
    void window.api.companyHr
      .rosterUpsert({
        id: `roster-${name.toLowerCase()}-${Date.now().toString(36)}`,
        name,
        role: hireRole.trim() || 'worker',
        skillIds: [],
        groupId: selectedGroupId
      })
      .then((result) => {
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        void window.api.companyHr.rosterList().then((list) => {
          if (list.ok) {
            setMembers(list.members)
            setHireName('')
            setHireRole('')
          } else {
            toast.error(list.error)
          }
        })
      })
  }

  const recall = (id: string): void => {
    void window.api.companyHr.rosterAssign({ id, groupId: null }).then(() =>
      window.api.companyHr.rosterList().then((result) => {
        if (result.ok) {
          setMembers(result.members)
        } else {
          toast.error(result.error)
        }
      })
    )
  }

  return (
    <div className="flex flex-col gap-2 border-t border-worktree-sidebar-border px-3 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-worktree-sidebar-foreground/50">
        {selectedGroupId
          ? t('companyRoster.groupKho', 'Bots of this department')
          : companyName
            ? t('companyRoster.poolCustom', '{{name}} pool', { name: companyName })
            : t('companyRoster.poolKho', 'Company pool')}
      </div>
      <div className="flex flex-col gap-1" data-testid="company-roster-members">
        {inView.map((member) => (
          <div
            key={member.id}
            data-roster-member={member.id}
            className="flex items-center justify-between gap-2 rounded-md bg-worktree-sidebar-foreground/5 px-2 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <CarriedBotAvatar
                name={member.name}
                avatar={rosterMemberAvatar(member.name, bots)}
                className="size-5"
              />
              <span className="truncate text-[13px] font-medium text-worktree-sidebar-foreground">
                {member.name}
              </span>
              <Badge variant="secondary" data-member-role={member.role}>
                {member.role}
              </Badge>
            </div>
            {member.groupId ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-recall-member={member.id}
                aria-label={t('companyRoster.recall', 'Recall to pool')}
                onClick={() => recall(member.id)}
              >
                <Undo2 className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ))}
        {inView.length === 0 ? (
          <div className="rounded-md border border-dashed border-worktree-sidebar-border/60 px-2 py-3 text-center text-[12px] text-worktree-sidebar-foreground/45">
            {t('companyRoster.empty', 'No bots here yet — hire one below.')}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          value={hireName}
          onChange={(event) => setHireName(event.target.value)}
          placeholder={t('companyRoster.hireName', 'Name')}
          data-hire-name=""
          className="h-7 text-[12px]"
        />
        <Input
          value={hireRole}
          onChange={(event) => setHireRole(event.target.value)}
          placeholder={t('companyRoster.hireRole', 'Role')}
          data-hire-role=""
          className="h-7 w-24 text-[12px]"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          data-hire-submit=""
          aria-label={t('companyRoster.hire', 'Hire')}
          onClick={hire}
        >
          <Plus className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}
