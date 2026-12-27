import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  parseWakiiRulesConfig,
  parseWakiiYamlConfig,
  readWakiiRulesConfig,
  readWakiiTeamChatConfig
} from './wakii-yaml-rules-config'

describe('parseWakiiRulesConfig', () => {
  it('parses rules.declaration from a valid wakii.yaml', () => {
    expect(
      parseWakiiRulesConfig(
        '# Wakii project config — rules\nrules:\n  declaration: rules/projects/wakii-desktop.json\n'
      )
    ).toEqual({ declaration: 'rules/projects/wakii-desktop.json' })
  })

  it('trims surrounding whitespace in declaration', () => {
    expect(parseWakiiRulesConfig('rules:\n  declaration: "  rules/projects/x.json  "\n')).toEqual({
      declaration: 'rules/projects/x.json'
    })
  })

  it('tolerates unrelated top-level sections', () => {
    expect(
      parseWakiiRulesConfig(
        'scripts:\n  setup: pnpm install\nrules:\n  declaration: rules/projects/x.json\n'
      )
    ).toEqual({ declaration: 'rules/projects/x.json' })
  })

  it('tolerates a team-chat section next to rules', () => {
    expect(
      parseWakiiRulesConfig(
        'rules:\n  declaration: rules/projects/x.json\nteam-chat:\n  agents:\n    captain-rai:\n      brief: .claude/agents/captain-rai.md\n      role: captain\n'
      )
    ).toEqual({ declaration: 'rules/projects/x.json' })
  })

  it('returns null when the rules section is absent', () => {
    expect(parseWakiiRulesConfig('scripts:\n  setup: pnpm install\n')).toBeNull()
  })

  it('returns null on empty file', () => {
    expect(parseWakiiRulesConfig('')).toBeNull()
  })

  it('returns null when declaration is missing', () => {
    expect(parseWakiiRulesConfig('rules:\n  other: value\n')).toBeNull()
  })

  it('returns null when declaration is not a string', () => {
    expect(parseWakiiRulesConfig('rules:\n  declaration: 42\n')).toBeNull()
    expect(parseWakiiRulesConfig('rules:\n  declaration:\n    - a\n')).toBeNull()
  })

  it('returns null when declaration is blank', () => {
    expect(parseWakiiRulesConfig('rules:\n  declaration: "   "\n')).toBeNull()
  })

  it('returns null on invalid YAML syntax', () => {
    expect(parseWakiiRulesConfig('rules:\n  declaration: [unclosed\n')).toBeNull()
  })

  it('returns null on non-mapping document', () => {
    expect(parseWakiiRulesConfig('- just\n- a\n- list\n')).toBeNull()
  })
})

describe('parseWakiiYamlConfig / team-chat', () => {
  const validTeamChatYaml =
    'team-chat:\n' +
    '  agents:\n' +
    '    captain-rai:\n' +
    '      brief: .claude/agents/captain-rai.md\n' +
    '      role: captain\n' +
    '  rooms:\n' +
    '    orca-rai:\n' +
    '      captain: captain-rai\n'

  it('parses a valid team-chat section', () => {
    expect(parseWakiiYamlConfig(validTeamChatYaml)).toEqual({
      rules: null,
      teamChat: {
        agents: { 'captain-rai': { brief: '.claude/agents/captain-rai.md', role: 'captain' } },
        rooms: { 'orca-rai': { captain: 'captain-rai' } }
      },
      autonomyScope: { enabled: false, quickfixMaxFiles: 1 }
    })
  })

  it('parses rules and team-chat sections independently in one document', () => {
    const cfg = parseWakiiYamlConfig(
      `${validTeamChatYaml}rules:\n  declaration: rules/projects/x.json\n`
    )
    expect(cfg.rules).toEqual({ declaration: 'rules/projects/x.json' })
    expect(cfg.teamChat?.rooms).toEqual({ 'orca-rai': { captain: 'captain-rai' } })
  })

  it('a bad rules section does not poison team-chat and vice versa', () => {
    const cfg = parseWakiiYamlConfig(`rules:\n  declaration: 42\n${validTeamChatYaml}`)
    expect(cfg.rules).toBeNull()
    expect(cfg.teamChat?.agents).toHaveProperty('captain-rai')
    const cfg2 = parseWakiiYamlConfig(
      'rules:\n  declaration: rules/projects/x.json\nteam-chat:\n  agents: nope\n'
    )
    expect(cfg2.rules).toEqual({ declaration: 'rules/projects/x.json' })
    expect(cfg2.teamChat).toBeNull()
  })

  it('returns null teamChat when the section is absent', () => {
    expect(parseWakiiYamlConfig('scripts:\n  setup: pnpm install\n')).toEqual({
      rules: null,
      teamChat: null,
      autonomyScope: { enabled: false, quickfixMaxFiles: 1 }
    })
  })

  it('returns null teamChat on empty file and invalid YAML', () => {
    expect(parseWakiiYamlConfig('')).toEqual({
      rules: null,
      teamChat: null,
      autonomyScope: { enabled: false, quickfixMaxFiles: 1 }
    })
    expect(parseWakiiYamlConfig('team-chat: [broken\n')).toEqual({
      rules: null,
      teamChat: null,
      autonomyScope: { enabled: false, quickfixMaxFiles: 1 }
    })
  })

  it('returns null teamChat on wrong schema shapes', () => {
    // agent thiếu role
    expect(
      parseWakiiYamlConfig('team-chat:\n  agents:\n    a:\n      brief: x.md\n  rooms: {}\n')
        .teamChat
    ).toBeNull()
    // agents không phải mapping
    expect(parseWakiiYamlConfig('team-chat:\n  agents: 5\n  rooms: {}\n').teamChat).toBeNull()
    // room thiếu captain
    expect(
      parseWakiiYamlConfig('team-chat:\n  agents: {}\n  rooms:\n    r1:\n      other: 1\n').teamChat
    ).toBeNull()
  })
})

describe('readWakiiTeamChatConfig', () => {
  it('reads the team-chat section from a repo root with wakii.yaml', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(
        path.join(root, 'wakii.yaml'),
        'team-chat:\n  agents:\n    captain-rai:\n      brief: .claude/agents/captain-rai.md\n      role: captain\n  rooms:\n    orca-rai:\n      captain: captain-rai\n'
      )
      expect(readWakiiTeamChatConfig(root)?.rooms).toEqual({
        'orca-rai': { captain: 'captain-rai' }
      })
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('returns null when wakii.yaml does not exist or has no team-chat section', () => {
    expect(readWakiiTeamChatConfig(path.join(os.tmpdir(), 'wakii-yaml-missing-root'))).toBeNull()
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(
        path.join(root, 'wakii.yaml'),
        'rules:\n  declaration: rules/projects/p.json\n'
      )
      expect(readWakiiTeamChatConfig(root)).toBeNull()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('returns null when the team-chat section is malformed', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(path.join(root, 'wakii.yaml'), 'team-chat: [broken\n')
      expect(readWakiiTeamChatConfig(root)).toBeNull()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('readWakiiRulesConfig', () => {
  it('reads the declaration from a repo root with wakii.yaml', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(
        path.join(root, 'wakii.yaml'),
        'rules:\n  declaration: rules/projects/p.json\n'
      )
      expect(readWakiiRulesConfig(root)).toEqual({ declaration: 'rules/projects/p.json' })
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('returns null when wakii.yaml does not exist', () => {
    expect(readWakiiRulesConfig(path.join(os.tmpdir(), 'wakii-yaml-missing-root'))).toBeNull()
  })

  it('returns null when wakii.yaml has no rules section', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(path.join(root, 'wakii.yaml'), 'scripts:\n  setup: pnpm install\n')
      expect(readWakiiRulesConfig(root)).toBeNull()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('returns null when wakii.yaml is malformed', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wakii-yaml-test-'))
    try {
      fs.writeFileSync(path.join(root, 'wakii.yaml'), 'rules: [broken\n')
      expect(readWakiiRulesConfig(root)).toBeNull()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

// (tk_3e9655ac47) Autonomy scope — opt-in, default TẮT theo Autonomy Policy v1
describe('parseWakiiYamlConfig / autonomy', () => {
  it('mặc định TẮT khi section vắng', () => {
    const cfg = parseWakiiYamlConfig('rules:\n  declaration: rules/x.md\n')
    expect(cfg.autonomyScope).toEqual({ enabled: false, quickfixMaxFiles: 1 })
  })

  it('bật đúng shape khi khai báo', () => {
    const cfg = parseWakiiYamlConfig(
      'autonomy:\n  scope:\n    enabled: true\n    quickfixMaxFiles: 2\n'
    )
    expect(cfg.autonomyScope).toEqual({ enabled: true, quickfixMaxFiles: 2 })
  })

  it('sai shape → default TẮT (không poison section khác)', () => {
    const cfg = parseWakiiYamlConfig(
      'autonomy:\n  scope:\n    enabled: "yes-please"\nrules:\n  declaration: rules/x.md\n'
    )
    expect(cfg.autonomyScope).toEqual({ enabled: false, quickfixMaxFiles: 1 })
    expect(cfg.rules?.declaration).toBe('rules/x.md')
  })
})
