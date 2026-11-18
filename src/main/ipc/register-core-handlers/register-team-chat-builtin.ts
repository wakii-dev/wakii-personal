// HOI-59 SF-3 — team-chat IPC + builtin backend (tick + autonomy loop), gate
// ORCA_TEAM_CHAT_BUILTIN=1; worker unref'd, never keeps the app alive; kv
// claim keys shared with the plugin host prevent double-spawn during the
// transition window (plugin tick tự gate các consumer khi builtin=1).
// Extracted from register-core-handlers.ts to stay under the max-lines lint.
import { registerTeamChatHandlers, broadcastTeamChatTailChanged } from '../team-chat'
import { startTeamChatBuiltinHost } from '../../team-chat/team-chat-worker-host'

export function registerTeamChatBuiltin(getUserDataPath: () => string): void {
  registerTeamChatHandlers({ userDataPath: getUserDataPath() })
  startTeamChatBuiltinHost(getUserDataPath(), () => broadcastTeamChatTailChanged())
}
