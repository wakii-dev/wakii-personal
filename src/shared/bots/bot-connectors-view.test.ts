import { describe, expect, it } from 'vitest'
import type { GoogleAccountView } from '../google/google-connect-types'
import { botConnectorServices, formatBotConnectors, type LocalSignIns } from './bot-connectors-view'

const bot = {
  slack: null,
  slackApps: [],
  linear: null,
  linearWorkspaces: [],
  github: null,
  gitlab: null
}

describe('orca bot connectors', () => {
  it('lists a connected bot, what to approve, and its workspaces by ref', () => {
    const connected = {
      ...bot,
      slackApps: [{ teamId: 'T1', appId: 'A1' }],
      github: {},
      linearWorkspaces: [{ organizationId: 'o1', workspaceName: 'Acme' }]
    }
    const services = botConnectorServices(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botConnectorServices reads only whether each link is there.
      connected as never,
      { gh: 'missing', linear: true },
      'https://orca.example/approve'
    )
    expect(services.map((service) => [service.source, service.signedIn, service.wakes])).toEqual([
      ['github', false, true],
      ['linear', true, true],
      ['slack', true, true]
    ])
    const printed = formatBotConnectors({
      bot: 'Scout',
      services,
      workspaces: [
        {
          source: 'linear',
          ref: 'linear:o1:workspace',
          label: 'Acme',
          places: [{ ref: 'linear:o1:team:t1', label: 'ENG Engineering' }]
        }
      ]
    })
    expect(printed).toContain(
      'GitHub: `gh`, as your owner. Not signed in. Install the GitHub CLI (gh) on this computer, then run `gh auth login`.'
    )
    expect(printed).toContain('Slack: `orca slack`, as Scout. Connected.')
    expect(printed).toContain('  Ask your owner to approve: https://orca.example/approve')
    expect(printed).toContain(
      'linear:o1:workspace  linear: Acme\n  linear:o1:team:t1  ENG Engineering'
    )
  })

  it('adds a Google row with each account’s services, or the one step that is missing', () => {
    const ada: GoogleAccountView = {
      email: 'ada@acme.dev',
      status: 'connected',
      connectedAt: 1,
      services: [
        { service: 'gmail', state: 'ready' },
        { service: 'calendar', state: 'api-disabled' }
      ]
    }
    const row = (google: boolean | undefined, accounts: GoogleAccountView[]) =>
      botConnectorServices(
        { ...bot, google },
        { gh: 'signed-in', linear: true, google: accounts }
      ).find((service) => service.source === 'google')
    const on = row(true, [ada])
    expect(on).toMatchObject({ signedIn: true, wakes: false })
    const printed = formatBotConnectors({ bot: 'Scout', services: on ? [on] : [], workspaces: [] })
    expect(printed).toContain(
      'Google: `orca gmail|calendar|contacts`, as your owner. Signed in.\n  ada@acme.dev: Gmail ready, Calendar API off'
    )
    expect(printed).not.toContain('--offer google')
    // A host that reports no Google sign-ins shows no row.
    expect(
      botConnectorServices(bot, { gh: 'signed-in', linear: true }).map((s) => s.source)
    ).toEqual(['github', 'linear', 'slack'])
  })

  it('adds a GitLab row with each server’s identity, or the one step that is missing', () => {
    const row = (accounts: LocalSignIns['gitlab']) =>
      botConnectorServices(bot, { gh: 'signed-in', linear: true, gitlab: accounts }).find(
        (service) => service.source === 'gitlab'
      )
    const signedIn = row([
      { baseUrl: 'https://gitlab.example.com', userId: 1, username: 'sam', name: 'Sam' }
    ])
    expect(signedIn).toMatchObject({ signedIn: true, wakes: false })
    const printed = formatBotConnectors({
      bot: 'Scout',
      services: signedIn ? [signedIn] : [],
      workspaces: []
    })
    expect(printed).toContain(
      'GitLab: `git`, as your owner. Signed in.\n  Sam (@sam) on gitlab.example.com'
    )
    // Without a token on this computer, the row says what to do and no wakes line promises events yet.
    const signedOut = row([])
    expect(signedOut?.gap).toContain('personal access token')
    const printedOut = formatBotConnectors({
      bot: 'Scout',
      services: signedOut ? [signedOut] : [],
      workspaces: []
    })
    expect(printedOut).toContain('GitLab: `git`, as your owner. Not signed in.')
    expect(printedOut).not.toContain('Connected: Orca wakes Scout')
    // A host that reports no GitLab sign-ins shows no row.
    expect(
      botConnectorServices(bot, { gh: 'signed-in', linear: true }).map((s) => s.source)
    ).toEqual(['github', 'linear', 'slack'])
  })
})
