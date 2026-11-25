import { describe, expect, it } from 'vitest'
import { structuredAgentSessionStatusBlock } from '../agent-session/view/structured-agent-session-status-block'
import {
  connectorOfferBody,
  connectorOfferOf,
  connectorOfferReply,
  signInOfferReply
} from './bot-connector-offer'

describe('a Connect card in a bot chat', () => {
  const body = connectorOfferBody({ botId: 'b1', source: 'slack' }, 'Scout')

  it('survives the wire and draws as a card, its line for older clients', () => {
    const parsed: typeof body = JSON.parse(JSON.stringify(body))
    expect(connectorOfferOf(parsed)).toEqual({ botId: 'b1', source: 'slack' })
    expect(structuredAgentSessionStatusBlock(body)).toMatchObject({
      text: "Scout asks to connect Slack. Connect it from Add connector on Scout's page in Orca on your computer.",
      connectorOffer: { botId: 'b1', source: 'slack' }
    })
  })

  it('names the workspace it adds, and drops an offer this build cannot read', () => {
    expect(
      connectorOfferBody({ botId: 'b1', source: 'linear', workspace: 'Acme' }, 'Scout').text
    ).toContain('Linear (Acme)')
    const gmail = {
      kind: 'status' as const,
      text: 'x',
      connectorOffer: { botId: 'b1', source: 'gmail' }
    }
    expect(connectorOfferOf(gmail)).toBeNull()
  })
})

describe('a Sign in card for a host signed out of Orca', () => {
  const inSlack = {
    slack: { appId: 'A1', teamId: 'T1' },
    linear: null,
    github: null,
    jira: null,
    gitlab: null
  }

  it('is offered for a connector the bot has, and for webhooks', () => {
    expect(signInOfferReply(inSlack, 'slack', true)?.offered).toBe(true)
    expect(signInOfferReply(inSlack, 'webhook', true)?.offered).toBe(true)
    expect(connectorOfferBody({ botId: 'b1', source: 'webhook', signIn: true }, 'Scout').text).toBe(
      'Webhooks need Orca sign-in. Sign in to Orca on your computer, then tell Scout.'
    )
  })

  it('leaves a missing connector to its Connect card, and signed in offers no Sign in', () => {
    expect(signInOfferReply(inSlack, 'linear', true)).toBeNull()
    expect(signInOfferReply(inSlack, 'slack', false)).toBeNull()
    expect(signInOfferReply(inSlack, 'webhook', false)?.offered).toBe(false)
  })
})

describe('a GitLab Connect card', () => {
  const unlinked = {
    slack: null,
    slackApps: [],
    linear: null,
    linearWorkspaces: [],
    github: null,
    gitlab: null
  }

  it('names the server and its card without a sign-in line', () => {
    const body = connectorOfferBody({ botId: 'b1', source: 'gitlab' }, 'Scout')
    expect(body.text).toBe(
      "Scout asks to connect GitLab. Connect it from Add connector on Scout's page in Orca on your computer."
    )
    expect(connectorOfferReply(unlinked, 'gitlab', undefined).offered).toBe(true)
  })

  it('answers already connected only once the bot is on a server', () => {
    const on = {
      ...unlinked,
      gitlab: { baseUrl: 'https://gitlab.example.com', userId: 1, username: 'sam' }
    }
    expect(connectorOfferReply(on, 'gitlab', undefined)).toMatchObject({
      offered: true,
      addAccess: true
    })
  })
})

describe('an offer for a connector the bot already has', () => {
  const linked = {
    slack: { appId: 'A1', teamId: 'T1' },
    linear: { workspaceId: 'w1', workspaceName: 'Acme' },
    github: {},
    jira: { siteId: 's1', siteUrl: 'https://acme.atlassian.net' },
    gitlab: { baseUrl: 'https://gitlab.example.com', userId: 1, username: 'sam' }
  }

  it('shows the card that adds access, for each account connector, without asking which first', () => {
    for (const source of ['github', 'slack', 'linear', 'jira', 'gitlab'] as const) {
      expect(connectorOfferReply(linked, source, undefined)).toMatchObject({
        offered: true,
        addAccess: true
      })
    }
    // GitHub's install page picks the org itself, so a named one still gets that card.
    expect(connectorOfferReply(linked, 'github', 'stablyai')).toMatchObject({ addAccess: true })
    expect(connectorOfferReply(linked, 'jira', undefined).message).toContain('another Jira site')
    // GitLab's add-access card adds another server.
    expect(connectorOfferReply(linked, 'gitlab', undefined).message).toContain(
      'another GitLab server'
    )
  })

  it('adds a named workspace through its own card, and none for a Linear one it is in', () => {
    expect(connectorOfferReply(linked, 'slack', 'Globex')).toEqual(
      expect.not.objectContaining({ addAccess: true })
    )
    expect(connectorOfferReply(linked, 'linear', 'Acme').offered).toBe(false)
  })
})

describe('a Connect card for Jira', () => {
  const unlinked = {
    slack: null,
    slackApps: [],
    linear: null,
    linearWorkspaces: [],
    github: null,
    jira: null
  }

  it('names Jira and its site, and survives the wire', () => {
    expect(connectorOfferBody({ botId: 'b1', source: 'jira' }, 'Scout').text).toBe(
      "Scout asks to connect Jira. Connect it from Add connector on Scout's page in Orca on your computer."
    )
    const body = connectorOfferBody(
      { botId: 'b1', source: 'jira', workspace: 'https://acme.atlassian.net' },
      'Scout'
    )
    expect(body.text).toContain('Jira (https://acme.atlassian.net)')
    const parsed: typeof body = JSON.parse(JSON.stringify(body))
    expect(connectorOfferOf(parsed)?.source).toBe('jira')
  })

  it('offers the Connect card while the bot has no Jira site', () => {
    expect(connectorOfferReply(unlinked, 'jira', undefined).offered).toBe(true)
  })
})
