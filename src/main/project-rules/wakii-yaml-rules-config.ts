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

export type WakiiYamlConfig = {
  rules: WakiiRulesConfig | null
  teamChat: WakiiTeamChatConfig | null
}

const wakiiRulesSchema = z.object({
  rules: z.object({
    declaration: z.string().trim().min(1)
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
    return { rules: null, teamChat: null }
  }
  const rulesResult = wakiiRulesSchema.safeParse(doc)
  const teamChatResult = wakiiTeamChatSchema.safeParse(doc)
  return {
    rules: rulesResult.success ? { declaration: rulesResult.data.rules.declaration } : null,
    teamChat: teamChatResult.success ? teamChatResult.data['team-chat'] : null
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
