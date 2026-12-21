// HOI-59 SF-3 — team-chat IPC + builtin backend (tick + autonomy loop), gate
// ORCA_TEAM_CHAT_BUILTIN !== '0' (default ON, opt-out ='0' — bug 2.3.22);
// worker unref'd, never keeps the app alive; kv
// claim keys shared with the plugin host prevent double-spawn during the
// transition window (plugin tick tự gate các consumer khi builtin ON).
// Extracted from register-core-handlers.ts to stay under the max-lines lint.
import { app } from 'electron'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { registerTeamChatHandlers, broadcastTeamChatTailChanged } from '../team-chat'
import { startTeamChatBuiltinHost } from '../../team-chat/team-chat-worker-host'
import { ensureFirstRunKitInstalled } from '../../team-chat/team-chat-kit-first-run'
import { createTeamChatBotMentionHost } from '../team-chat-bot-mention-host'
import { runtimeBotGroups } from '../../bots/bot-group-runtime'
import { tailTicketTimelineIntoRooms } from '../../bots/bot-group-ticket-timeline'

export function registerTeamChatBuiltin(
  getUserDataPath: () => string,
  // Feature C SF-2 — runtime cho hand-off @bot (undefined = handoff no-op).
  runtime?: OrcaRuntimeService
): void {
  // Audit fresh-machine fix #1 — kit first-run deploy từ bundle trước mọi path
  // cần kit (captain spawn / hook SessionStart). Fire-and-forget, không chặn.
  ensureFirstRunKitInstalled({ appPath: app.getAppPath() })
  registerTeamChatHandlers({
    userDataPath: getUserDataPath(),
    // Seeding ghế room-group — bots controller qua runtime (như company-hr).
    getBots: runtime ? () => runtime.bots : undefined
  })
  startTeamChatBuiltinHost(
    getUserDataPath(),
    () => {
      broadcastTeamChatTailChanged()
      // The tick's tail-changed is the timeline's only driver: mirror ticket events and the cron's
      // alerts into the same-named bot group room. No pass of its own ever runs.
      if (runtime) {
        tailTicketTimelineIntoRooms(runtimeBotGroups(runtime))
      }
    },
    runtime ? createTeamChatBotMentionHost(runtime) : undefined
  )
}
