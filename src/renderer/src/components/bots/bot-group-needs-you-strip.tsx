// The group room's read-only needs-you strip: every member's asks and needs-you items in one line.
// Opening an item only — nothing here answers, approves or skips; the Items panel acts on items.
import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import type { Bot } from '../../../../shared/bot-types'
import { useBotGroupItems } from './use-bot-group-items'
import { openBotItem } from './items/bot-item-open'

export function BotGroupNeedsYouStrip({ members }: { members: readonly Bot[] }): React.JSX.Element {
  const t = useTranslate()
  const now = useNow(60_000)
  const items = useBotGroupItems(members, { chatIds: null, botIds: null, needsYou: true }, now)
  const total = items.list.groups.needs_you.length + items.needs.length
  return (
    <>
      {items.readers}
      {items.ready && total > 0 ? (
        <div
          data-testid="bot-group-needs-you-strip"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5 text-[11px] leading-4"
        >
          <span className="font-medium text-foreground">
            {t('bots.groups.needsYouStrip', 'NEEDS YOU')}
          </span>
          <span className="text-muted-foreground">{total}</span>
          {items.list.groups.needs_you.map((item) => (
            <button
              key={item.uid}
              type="button"
              className="rounded px-1 py-0.5 text-left text-[11px] text-foreground underline-offset-2 hover:bg-muted hover:underline"
              title={item.title}
              onClick={() => openBotItem(items.botOf(item), item.uid, item.owner.botId)}
            >
              {t('bots.groups.needsYouStripOpen', 'Open item #{{number}}', {
                number: item.number
              })}
            </button>
          ))}
          {items.needs.map((need) => {
            const bot = items.needBot(need)
            const label =
              need.kind === 'side-chat' && need.title !== ''
                ? `${bot.name}: ${need.title}`
                : `${bot.name} — ${t('bots.groups.needsYouStripAsk', 'waiting on you')}`
            return (
              <span key={need.key} className="text-muted-foreground">
                {label}
              </span>
            )
          })}
        </div>
      ) : null}
    </>
  )
}
