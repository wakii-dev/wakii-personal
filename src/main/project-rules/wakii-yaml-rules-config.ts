import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'

export type WakiiRulesConfig = { declaration: string }

export type WakiiTeamChatAgent = { brief: string; role: string }

export type WakiiTeamChatConfig = {
  agents: Record<string, WakiiTeamChatAgent>
  rooms: Record<string, { captain: string }>
}

export type WakiiAutonomyScope = {
  enabled: boolean
  /** CHỈ quickfix tự resolve; mỗi quickfix ≤ số file này (default 1). */
  quickfixMaxFiles: number
}

/** (tk_3e9655ac47) Autonomy scope mặc định — TẮT (B chốt: opt-in, default FALSE). */
export const DEFAULT_AUTONOMY_SCOPE: WakiiAutonomyScope = { enabled: false, quickfixMaxFiles: 1 }

export type WakiiYamlConfig = {
  rules: WakiiRulesConfig | null
  teamChat: WakiiTeamChatConfig | null
  autonomyScope: WakiiAutonomyScope
}

const wakiiRulesSchema = z.object({
  rules: z.object({
    declaration: z.string().trim().min(1)
  })
})

// Section autonomy (tk_3e9655ac47 — Core Bots): scope tự resolve gate — OPT-IN,
// vắng/sai shape → DEFAULT TẮT (enabled=false) theo Autonomy Policy v1.
const wakiiAutonomySchema = z.object({
  autonomy: z.object({
    scope: z.object({
      enabled: z.boolean().default(false),
      quickfixMaxFiles: z.number().int().positive().default(1)
    })
  })
})

// Section team-chat (custom captain config): agents (agent-def name → brief/role)
// + rooms (room → captain agent). Section vắng/sai shape → null (callers fallback).
const wakiiTeamChatSchema = z.object({
  'team-chat': z.object({
    agents: z.record(
      z.string(),
      z.object({ brief: z.string().trim().min(1), role: z.string().trim().min(1) })
    ),
    rooms: z.record(z.string(), z.object({ captain: z.string().trim().min(1) }))
  })
})

/**
 * Parse the `rules:` section of a `wakii.yaml` source.
 * Returns `{ declaration }` when a usable `rules.declaration` string is present,
 * null for missing section, wrong shape, or invalid YAML.
 */
export function parseWakiiRulesConfig(source: string): WakiiRulesConfig | null {
  let doc: unknown
  try {
    doc = parse(source)
  } catch {
    return null
  }
  const result = wakiiRulesSchema.safeParse(doc)
  return result.success ? { declaration: result.data.rules.declaration } : null
}

/**
 * Parse both config sections of a `wakii.yaml` source in one pass.
 * Each section is validated independently: `rules`/`team-chat` is null when
 * missing, wrong shape, or invalid YAML — one bad section never poisons the other.
 */
export function parseWakiiYamlConfig(source: string): WakiiYamlConfig {
  let doc: unknown
  try {
    doc = parse(source)
  } catch {
    return { rules: null, teamChat: null, autonomyScope: DEFAULT_AUTONOMY_SCOPE }
  }
  const rulesResult = wakiiRulesSchema.safeParse(doc)
  const teamChatResult = wakiiTeamChatSchema.safeParse(doc)
  const autonomyResult = wakiiAutonomySchema.safeParse(doc)
  return {
    rules: rulesResult.success ? { declaration: rulesResult.data.rules.declaration } : null,
    teamChat: teamChatResult.success ? teamChatResult.data['team-chat'] : null,
    autonomyScope: autonomyResult.success
      ? autonomyResult.data.autonomy.scope
      : DEFAULT_AUTONOMY_SCOPE
  }
}

/**
 * Read `wakii.yaml` from a repo root and extract the rules declaration path.
 * Missing file or unusable config → null (callers fall back to the sample
 * sheets in `rules/projects/`).
 */
export function readWakiiRulesConfig(repoRoot: string): WakiiRulesConfig | null {
  const configFile = path.join(repoRoot, 'wakii.yaml')
  let source: string
  try {
    source = fs.readFileSync(configFile, 'utf8')
  } catch {
    return null
  }
  return parseWakiiRulesConfig(source)
}

/**
 * Read `wakii.yaml` from a repo root and extract the `team-chat:` section.
 * Missing file or unusable section → null (callers keep the panel roster).
 */
export function readWakiiTeamChatConfig(repoRoot: string): WakiiTeamChatConfig | null {
  const configFile = path.join(repoRoot, 'wakii.yaml')
  let source: string
  try {
    source = fs.readFileSync(configFile, 'utf8')
  } catch {
    return null
  }
  return parseWakiiYamlConfig(source).teamChat
}
