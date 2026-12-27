// The group room's needs-you strip: every member's asks and needs-you items in one line. A
// binary-safe needs-you item takes inline Approve/Reject (owner status RPC, refusal surfaces —
// no blind retry); complex questions and asks stay click-through to the item.
import React, { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import type { Bot } from '../../../../shared/bot-types'
import { useBotGroupItems } from './use-bot-group-items'
import { openBotItem } from './items/bot-item-open'
import { setBotItemsStatus } from './items/bot-item-bulk-writes'

export function BotGroupNeedsYouStrip({ members }: { members: readonly Bot[] }): React.JSX.Element {
  const t = useTranslate()
  const now = useNow(60_000)
  const items = useBotGroupItems(members, { botIds: null, needsYou: true }, now)
  const total = items.list.groups.needs_you.length + items.needs.length
  const [busyUid, setBusyUid] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  // Item 41 #1 — inline approve (done) / reject (canceled) cho item binary-safe.
  // Refusal (item đổi giữa chừng / close guard chặn) → surface lý do + không retry mù;
  // host publish items changed → read của strip tự refresh qua push có sẵn.
  const decide = async (
    item: (typeof items.list.groups.needs_you)[number],
    to: 'done' | 'canceled'
  ): Promise<void> => {
    setBusyUid(item.uid)
    setRefusal(null)
    try {
      await setBotItemsStatus(items.botOf(item), [item.uid], to)
    } catch {
      setRefusal(
        t('bots.groups.needsYouStripRefusal', 'Item đã đổi — mở lại item để xem trạng thái mới.')
      )
    } finally {
      setBusyUid(null)
    }
  }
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
          {items.list.groups.needs_you.map((item) => {
            // Risk #1 — chỉ item binary-safe (đúng 2 lựa chọn) mới có nút inline; câu hỏi
            // phức tạp giữ click-open.
            const binarySafe = item.question?.decisions?.length === 2
            const busy = busyUid === item.uid
            return (
              <span key={item.uid} className="flex items-center gap-0.5">
                <button
                  type="button"
                  className="rounded px-1 py-0.5 text-left text-[11px] text-foreground underline-offset-2 hover:bg-muted hover:underline"
                  title={item.title}
                  onClick={() => openBotItem(items.botOf(item), item.uid, item.owner.botId)}
                >
                  {t('bots.groups.needsYouStripOpen', 'Open item #{{number}}', {
                    number: item.number
                  })}
                </button>
                {binarySafe ? (
                  <>
                    <button
                      type="button"
                      data-testid="needs-you-approve"
                      aria-label={t(
                        'bots.groups.needsYouStripApprove',
                        'Approve item #{{number}}',
                        {
                          number: item.number
                        }
                      )}
                      disabled={busy}
                      className="flex-none rounded px-1 py-0.5 text-[11px] text-status-success hover:bg-accent disabled:opacity-50"
                      onClick={() => void decide(item, 'done')}
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      data-testid="needs-you-reject"
                      aria-label={t('bots.groups.needsYouStripReject', 'Reject item #{{number}}', {
                        number: item.number
                      })}
                      disabled={busy}
                      className="flex-none rounded px-1 py-0.5 text-[11px] text-destructive hover:bg-accent disabled:opacity-50"
                      onClick={() => void decide(item, 'canceled')}
                    >
                      ✕
                    </button>
                  </>
                ) : null}
              </span>
            )
          })}
          {refusal ? (
            <span className="text-destructive" data-testid="needs-you-refusal">
              {refusal}
            </span>
          ) : null}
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
