// Bot settings: how long an untouched item waits before the Items tab moves it to Stale.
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

/** P1-2 — Self-approve: bot tự claim item vừa rơi vào Needs you, không chờ owner.
 *  Bật/tắt ghi room line qua kênh team-chat (attribution owner — owner là người gạt). */
function BotSelfApproveRow({
  bot,
  update
}: {
  bot: Bot
  update: (updates: BotUpdateParams['updates']) => Promise<Bot | null>
}): React.JSX.Element {
  const t = useTranslate()
  const on = bot.selfApprove === true
  return (
    <SettingsInsetRow
      title={t('settings.bots.selfApprove', 'Self-approve items')}
      end={
        <Switch
          checked={on}
          aria-label={t('settings.bots.selfApprove', 'Self-approve items')}
          onCheckedChange={() => {
            const next = !on
            void update({ selfApprove: next }).then(() => {
              void window.api?.teamChat
                ?.send({
                  text: t('settings.bots.selfApproveLine', '{{name}}: Self-approve {{state}}', {
                    name: bot.name,
                    state: next
                      ? t('settings.bots.selfApproveOn', 'ON')
                      : t('settings.bots.selfApproveOff', 'OFF')
                  }),
                  channel: 'wakii-hq'
                })
                .catch(() => {})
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
