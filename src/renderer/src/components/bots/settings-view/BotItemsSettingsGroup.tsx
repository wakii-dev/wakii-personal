// Bot settings: how long an untouched item waits before the Items tab moves it to Stale.
import { useEffect, useRef } from 'react'
import { Hourglass } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot, BotItemsStale } from '../../../../../shared/bot-types'
import { BOT_ITEM_DEFAULT_STALE_DAYS } from '../../../../../shared/bots/bot-items'
import type { BotUpdateParams } from '../../../../../shared/rpc-contract/bots-params'
import { Switch } from '@/components/ui/switch'
import { SettingsInsetGroup, SettingsInsetRow } from './BotSettingsRows'

const CHOICES: readonly BotItemsStale[] = [3, 5, 7, 14, 'never']

// No default-channel getter exists in the renderer yet (main process owns it), so the
// announce line pins the team-chat default; TODO: read from settings when a getter lands.
const SELF_APPROVE_ANNOUNCE_CHANNEL = 'wakii-hq'

export function BotItemsSettingsGroup({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingsInsetGroup title={t('bots.settingsView.items', 'Items')}>
      <BotSelfApproveRow bot={bot} update={update} />
      <BotItemsStaleRow bot={bot} update={update} />
    </SettingsInsetGroup>
  )
}

/** P1-2 — Self-approve (item 21): bot tự claim item vừa rơi vào Needs you, không chờ
 *  owner; OFF: mọi việc chờ bạn duyệt. Bật/tắt ghi room line qua kênh team-chat
 *  (attribution owner — owner là người gạt); gạt liên tục coalesce thành dòng cuối. */
function BotSelfApproveRow({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const on = bot.selfApprove === true
  const coalesce = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (coalesce.current !== null) {
        clearTimeout(coalesce.current)
      }
    },
    []
  )
  const announce = (next: boolean): void => {
    // Coalesce: gạt liên tục → chỉ dòng cuối cùng vào room (spec item 21 P1-3).
    if (coalesce.current !== null) {
      clearTimeout(coalesce.current)
    }
    coalesce.current = setTimeout(() => {
      coalesce.current = null
      void window.api?.teamChat
        ?.send({
          text: t(
            'settings.bots.selfApproveLine',
            '{{name}} bật/tắt chế độ tự nhận việc: {{state}}',
            {
              name: bot.name,
              state: next
                ? t('settings.bots.selfApproveOn', 'BẬT')
                : t('settings.bots.selfApproveOff', 'TẮT')
            }
          ),
          channel: SELF_APPROVE_ANNOUNCE_CHANNEL
        })
        .catch(() => {})
    }, 1500)
  }
  return (
    <SettingsInsetRow
      title={t('settings.bots.selfApprove', 'Bot tự nhận việc (selfApprove)')}
      end={
        <Switch
          checked={on}
          aria-label={t('settings.bots.selfApprove', 'Bot tự nhận việc (selfApprove)')}
          onCheckedChange={() => {
            const next = !on
            // A failed toggle (update resolves null) must not post a room line.
            void update({ selfApprove: next }).then((updated) => {
              if (updated) {
                announce(next)
              }
            })
          }}
        />
      }
    />
  )
}

function BotItemsStaleRow({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const value = bot.itemsStale ?? BOT_ITEM_DEFAULT_STALE_DAYS
  const title = t('bots.settingsView.itemsStale.title', 'Mark items stale after')
  const label = (choice: BotItemsStale): string =>
    choice === 'never'
      ? t('bots.settingsView.itemsStale.never', 'Never')
      : t('bots.settingsView.itemsStale.days', '{{days}} days', { days: choice })
  return (
    <SettingsInsetRow
      icon={<Hourglass />}
      title={title}
      detail={t(
        'bots.settingsView.itemsStale.detail',
        'No activity for this long. Planned items get 3 times as long.'
      )}
      end={
        <Select
          value={String(value)}
          onValueChange={(next) => {
            const choice = CHOICES.find((entry) => String(entry) === next)
            if (choice !== undefined) {
              void update({ itemsStale: choice })
            }
          }}
        >
          <SelectTrigger size="sm" aria-label={title} className="w-[104px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CHOICES.map((choice) => (
              <SelectItem key={choice} value={String(choice)}>
                {label(choice)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  )
}
