import { describe, expect, it } from 'vitest'
import { resolveTeamChatDbPath } from './recipe-run-db-path'

describe('resolveTeamChatDbPath', () => {
  it('env override: ORCA_APP_DATA thắng ORCA_USER_DATA_PATH (đúng thứ tự team-orch)', () => {
    expect(
      resolveTeamChatDbPath({ ORCA_APP_DATA: '/a', ORCA_USER_DATA_PATH: '/b' }, 'darwin')
    ).toBe('/a/team-chat/team-chat.db')
    expect(resolveTeamChatDbPath({ ORCA_USER_DATA_PATH: '/b' }, 'darwin')).toBe(
      '/b/team-chat/team-chat.db'
    )
  })

  it('mặc định theo platform, khớp chain kit', () => {
    expect(resolveTeamChatDbPath({}, 'darwin')).toContain(
      'Library/Application Support/orca/team-chat/team-chat.db'
    )
    expect(resolveTeamChatDbPath({ APPDATA: 'C:\\Roaming' }, 'win32')).toContain(
      'orca/team-chat/team-chat.db'
    )
    expect(resolveTeamChatDbPath({ XDG_CONFIG_HOME: '/xdg' }, 'linux')).toBe(
      '/xdg/orca/team-chat/team-chat.db'
    )
    expect(resolveTeamChatDbPath({}, 'linux')).toContain('.config/orca/team-chat/team-chat.db')
  })
})
