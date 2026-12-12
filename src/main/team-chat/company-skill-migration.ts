// BO-010A — backfill roster skillIds → company_bot_skills (plan §14.3 bước 3,
// migration 3 bước). Convention BO-007: idempotent (claim đã có →
// skippedExisting), dryRun, unresolved reporting, roster KV GIỮ NGUYÊN (đọc,
// KHÔNG ghi lại kv — fence spec điểm 4: không đụng CompanyRosterMember /
// company-roster.ts). Resolve botId tái dùng resolveBotId của
// company-roster-migration (regex roster-import → getBot → bots.list
// fallback). skillExistsInAnyProviderRoot là private ở company-skill-catalog.ts
// (fence: KHÔNG đụng file đó) → copy cục bộ, home qua WAKII_CLAUDE_HOME khi có
// (test env trỏ tmp trống → provider root rỗng → ghost-skill unresolved
// deterministic). KHÔNG tự registerBot (khác BO-007 roster — skill claim
// không tự đăng ký bot; grant throw missing → unresolved 'conflict'). Member
// trùng tên KHÔNG loại trừ (BO-007 loại vì org theo tên — claim resolve theo
// botId, 2 member 2 bot = 2 claim hợp lệ).
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { SKILL_INSTALL_PROVIDERS } from '../../shared/skills/installation/skill-install-providers'
import { resolveSkillProviderDestinations } from '../skills/providers/skill-provider-destinations'
import { listRosterMembers } from './company-roster'
import { SKILL_NAME, listSkillCatalog } from './company-skill-catalog'
import { grantBotSkill, getBotSkill } from './company-bot-skill'
import { resolveBotId } from './company-roster-migration'
import type { BotController } from '../bots/bot-controller'
import type {
  SkillMigrationReport,
  SkillMigrationUnresolved
} from '../../shared/company/company-bot-skill-types'

type Deps = {
  bots?: Pick<BotController, 'enabled' | 'list'>
  actor?: string
  dryRun?: boolean
}

function makeDeps(d: Deps = {}) {
  return {
    bots: d.bots,
    actor: d.actor ?? 'skill-migration',
    dryRun: d.dryRun ?? false,
  }
}

function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** Copy private skillExistsInAnyProviderRoot của company-skill-catalog.ts
 *  (fence: không sửa file đó). Home qua WAKII_CLAUDE_HOME khi có (test env
 *  trỏ tmp trống) — khác bản gốc dùng homedir() trần để test deterministic.
 *  KHÔNG fail-open theo canonical root như skillCatalogAllows: backfill phải
 *  BIẾT skill có thật hay không để báo unresolved (test ghost-skill). */
function skillExistsInAnyProviderRoot(name: string): boolean {
  const home = process.env.WAKII_CLAUDE_HOME || homedir()
  const destinations = resolveSkillProviderDestinations({
    scope: 'global',
    homeDirectory: home,
    detectedProviders: SKILL_INSTALL_PROVIDERS.map((provider) => provider.id),
  })
  return destinations.some((destination) =>
    existsSync(join(destination.rootPath, name, 'SKILL.md'))
  )
}

/** Chạy backfill roster skillIds → BotSkill. Options:
 *  - dryRun: true = báo cáo "sẽ làm gì", KHÔNG mutation
 *  - bots: {enabled, list} cho resolve botId fallback (Bots.list)
 *  - actor: ghi audit (mặc định 'skill-migration')
 *  Trả SkillMigrationReport. */
export function migrateRosterSkillsToBotSkills(options: Deps = {}): SkillMigrationReport {
  const dep = makeDeps(options)
  const members = listRosterMembers()

  const report: SkillMigrationReport = {
    dryRun: dep.dryRun,
    totalMembers: members.length,
    skillClaims: 0,
    skippedExisting: 0,
    unresolved: [],
  }

  const catalogNames = new Set(listSkillCatalog().map((entry) => entry.name))

  for (const member of members) {
    const botId = resolveBotId(member, dep.bots)
    if (!botId) {
      const unresolved: SkillMigrationUnresolved = {
        kind: 'identity',
        origin: member.id,
        reason: `member.id không khớp /^roster-import-(.+)$/ hoặc botId không có trong registry/Bots.list()`,
      }
      report.unresolved.push(unresolved)
      continue
    }

    for (const skillId of member.skillIds) {
      const origin = `${member.id}:${skillId}`
      if (!SKILL_NAME.test(skillId)) {
        report.unresolved.push({
          kind: 'skill',
          origin,
          reason: `skillId không khớp SKILL_NAME: ${skillId}`,
        })
        continue
      }
      if (!catalogNames.has(skillId) && !skillExistsInAnyProviderRoot(skillId)) {
        report.unresolved.push({
          kind: 'skill',
          origin,
          reason: `skill "${skillId}" không có trong catalog và mọi provider root`,
        })
        continue
      }
      if (getBotSkill(botId, skillId) !== null) {
        report.skippedExisting++
        continue
      }
      if (dep.dryRun) {
        report.skillClaims++
        continue
      }
      try {
        grantBotSkill({
          botId,
          skillId,
          source: 'legacy-roster',
          confidence: 'unverified',
          evidenceRef: `legacy-roster:${member.id}`,
          actor: dep.actor,
        })
        report.skillClaims++
      } catch (e) {
        report.unresolved.push({
          kind: 'conflict',
          origin,
          reason: `grantBotSkill "${botId}:${skillId}" fail: ${errMessage(e)}`,
        })
      }
    }
  }

  // dedupe unresolved by kind+origin (như BO-007)
  const seenUnresolved = new Set<string>()
  report.unresolved = report.unresolved.filter((u) => {
    const k = `${u.kind}:${u.origin}`
    if (seenUnresolved.has(k)) {
      return false
    }
    seenUnresolved.add(k)
    return true
  })

  return report
}
