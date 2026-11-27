import { useEffect, useState } from 'react'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import type { Bot } from '../../../../shared/bot-types'
import type { CompanyHrMember } from '../../../../preload/api/company-hr-api'

const ROSTER_EMPTY_RETRIES = 10
const ROSTER_RETRY_MS = 2000

/** The company roster kv (company.roster.member.*) — the Bots sidebar list's source of truth.
 *  One read on mount, like CompanyRosterPanel; plus a re-read on every bots-changed notice, so
 *  a roster that fills after mount (fresh-install seed chain, later hires) shows up without a
 *  remount — roster hires and bot writes always land together.
 *  null = the roster source is unreachable (no bridge, IPC failed): the caller falls back to the
 *  plain bot registry instead of blanking the sidebar. */
export function useRosterMembers(): CompanyHrMember[] | null {
  const [members, setMembers] = useState<CompanyHrMember[] | null>(null)
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let attempts = 0
    const read = window.api?.companyHr?.rosterList
    if (!read) {
      return
    }
    const pull = (counted: boolean) => {
      // Chỉ pull định kỳ mới đốt budget retry; pull theo bots-changed event thì không.
      if (counted) {
        attempts += 1
      }
      read()
        .then((result) => {
          if (cancelled) {
            return
          }
          if (!result.ok) {
            setMembers(null)
            return
          }
          setMembers(result.members)
          if (result.members.length === 0 && attempts < ROSTER_EMPTY_RETRIES) {
            if (timer) {
              clearTimeout(timer)
            }
            timer = setTimeout(() => pull(true), ROSTER_RETRY_MS)
          }
        })
        .catch(() => {
          if (!cancelled) {
            setMembers(null)
          }
        })
    }
    pull(true)
    const unsubscribeBots = onBotsChanged(() => {
      pull(false)
    })
    return () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
      }
      unsubscribeBots()
    }
  }, [])
  return members
}

/** Bots the roster holds, matched by trimmed lower-case name — the same key the roster import
 *  (importExistingBotsIntoRoster) matches on. An unreachable roster (null) keeps every bot; an
 *  empty roster lists none: the kv is the source of truth. */
export function botsInRoster(
  bots: readonly Bot[],
  members: readonly CompanyHrMember[] | null
): Bot[] {
  if (members === null) {
    return [...bots]
  }
  const names = new Set(members.map((member) => member.name.trim().toLowerCase()))
  return bots.filter((bot) => names.has(bot.name.trim().toLowerCase()))
}
