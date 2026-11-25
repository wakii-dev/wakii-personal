import { describe, expect, it } from 'vitest'
import type { GoogleAccountView } from '../google/google-connect-types'
import { botConnectorServices, formatBotConnectors, type LocalSignIns } from './bot-connectors-view'

const bot = {
  slack: null,
  slackApps: [],
  linear: null,
  linearWorkspaces: [],
  jira: null,
  github: null,
  gitlab: null
}

describe('orca bot connectors', () => {
  it('lists a connected bot, what to approve, and its workspaces by ref', () => {
    const connected = {
      ...bot,
      slackApps: [{ teamId: 'T1', appId: 'A1' }],
      github: {},
      linearWorkspaces: [{ organizationId: 'o1', workspaceName: 'Acme' }],
      jira: { siteId: 's1', siteUrl: 'https://acme.atlassian.net' }
    }
    const services = botConnectorServices(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botConnectorServices reads only whether each link is there.
      connected as never,
      { gh: 'missing', linear: true, jira: true },
      'https://orca.example/approve'
    )
    expect(services.map((service) => [service.source, service.signedIn, service.wakes])).toEqual([
      ['github', false, true],
      ['linear', true, true],
      ['jira', true, false],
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
        { gh: 'signed-in', linear: true, jira: false, google: accounts }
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
      botConnectorServices(bot, { gh: 'signed-in', linear: true, jira: false }).map((s) => s.source)
    ).toEqual(['github', 'linear', 'jira', 'slack'])
  })

  it('adds a Jira row: the site signed in here, and no wake line until the cloud delivers Jira events', () => {
    const services = (jira: boolean) =>
      botConnectorServices(
        { ...bot, jira: jira ? { siteId: 's1', siteUrl: 'https://acme.atlassian.net' } : null },
        { gh: 'signed-in', linear: true, jira }
      )
    expect(services(true).find((service) => service.source === 'jira')).toMatchObject({
      tool: 'orca jira',
      signedIn: true
    })
    const printed = formatBotConnectors({
      bot: 'Scout',
      services: services(true),
      workspaces: []
    })
    expect(printed).toContain('Jira: `orca jira`, as your owner. Signed in.')
    expect(printed).not.toContain('--offer jira')
    const signedOut = formatBotConnectors({
      bot: 'Scout',
      services: services(false),
      workspaces: []
    })
    expect(signedOut).toContain(
      'Jira: `orca jira`, as your owner. Not signed in. Connect Jira to your bot, or add a Jira site in Settings › Integrations.'
    )
  })

  it('adds a GitLab row with each server’s identity, or the one step that is missing', () => {
    const row = (accounts: LocalSignIns['gitlab']) =>
      botConnectorServices(bot, {
        gh: 'signed-in',
        linear: true,
        jira: false,
        gitlab: accounts
      }).find((service) => service.source === 'gitlab')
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
      botConnectorServices(bot, { gh: 'signed-in', linear: true, jira: false }).map((s) => s.source)
    ).toEqual(['github', 'linear', 'jira', 'slack'])
  })
})
