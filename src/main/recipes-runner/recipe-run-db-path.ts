import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

/** Mirror NGUYÊN VẠN chain DB của team-orch (config/team-chat-kit/kit/bin/team-orch
 *  dòng 30–46) — lệch một nhánh là runner đọc khác DB với kit. Dev pane có
 *  ORCA_USER_DATA_PATH do daemon inject; production rơi vào app-data chuẩn. */
export function resolveTeamChatDbPath(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  const appData = env.ORCA_APP_DATA || env.ORCA_USER_DATA_PATH
  if (appData) {
    return join(appData, 'team-chat', 'team-chat.db')
  }
  const home = homedir()
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'orca', 'team-chat', 'team-chat.db')
  }
  if (platform === 'win32') {
    return join(
      env.APPDATA ?? join(home, 'AppData', 'Roaming'),
      'orca',
      'team-chat',
      'team-chat.db'
    )
  }
  return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'orca', 'team-chat', 'team-chat.db')
}
