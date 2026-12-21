// How an app signs in is the host's record of it, whichever list the row came from.
import { toast } from 'sonner'
import type { Bot } from '../../../../../shared/bot-types'
import { COMPOSIO_PAGES } from '../../../../../shared/composio/composio-apps'
import { botToolErrorMessage } from '../bot-tools-client'
import {
  addComposioTool,
  connectComposioApp,
  openComposioPage,
  readComposioApp
} from '../composio/composio-client'
import type { ComposioActions, ComposioPick } from './BotAppComposio'
import type { BotAppsStep } from './BotAppsCatalog'

/** The Add flow's composio side: connect, sign in, and the actions the catalog rows call. */
export function makeComposioAddFlow({
  bot,
  hasComposioKey,
  setStep,
  manage
}: {
  bot: Bot
  hasComposioKey: boolean
  setStep: (step: BotAppsStep | null) => void
  manage: () => void
}): {
  connectComposio: (app: ComposioPick, attempt: number) => void
  startComposio: (app: ComposioPick, keyOk: boolean) => void
  composioActions: ComposioActions
} {
  const connectComposio = (app: ComposioPick, attempt: number): void => {
    setStep({ kind: 'composio-wait', app, attempt, error: null })
    void connectComposioApp(bot, app.slug).catch((error: unknown) =>
      setStep({ kind: 'composio-wait', app, attempt, error: botToolErrorMessage(error) })
    )
  }
  const addComposio = async (app: ComposioPick, keyOk: boolean): Promise<void> => {
    if (!keyOk) {
      setStep({ kind: 'composio-account', app })
      return
    }
    const signIn = app.signIn ?? (await readComposioApp(bot, app.slug)).signIn
    if (signIn === 'own') {
      openComposioPage(COMPOSIO_PAGES.authConfigs)
    } else if (signIn === 'none') {
      await addComposioTool(bot)
      manage()
    } else {
      connectComposio(app, 1)
    }
  }
  const startComposio = (app: ComposioPick, keyOk: boolean): void => {
    void addComposio(app, keyOk).catch((error: unknown) => toast.error(botToolErrorMessage(error)))
  }
  const composioActions: ComposioActions = {
    add: (app) => startComposio(app, hasComposioKey),
    resume: (app) => setStep({ kind: 'composio-wait', app, attempt: 0, error: null }),
    manage
  }
  return { connectComposio, startComposio, composioActions }
}
