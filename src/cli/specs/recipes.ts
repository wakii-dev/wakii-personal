import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const RECIPES_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['recipe', 'list'],
    summary: 'List bundled Recipe manifests registered in the catalog',
    usage: 'orca recipe list [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Catalog is rebuilt in this CLI process from the bundled YAML; execution runs through team-orch workers of the room charter.'
    ],
    examples: ['orca recipe list --json']
  },
  {
    path: ['recipe', 'run'],
    summary: 'Run a bundled Recipe deterministically through a group room (R2.0 runner)',
    usage:
      'orca recipe run --recipe <id> --inputs <json> --channel <room> [--from <pm>] [--run-id <id>]',
    allowedFlags: [...GLOBAL_FLAGS, 'recipe', 'inputs', 'channel', 'from', 'run-id'],
    notes: [
      'Preflight fails loud before the first step: unsupported node kinds, roles missing from the room charter.',
      'Every mutation goes through the team-chat kit bins; lifecycle lines are idempotent per run/step.',
      'Inside an agent session, omit --from: orchestration already acts as that session (a foreign --from is fenced).'
    ],
    examples: [
      'orca recipe run --recipe development.quick-fix --inputs \'{"task":"fix login"}\' --channel orca --from captain'
    ]
  },
  {
    path: ['recipe', 'charter', 'set'],
    summary: 'Map a Recipe role to worker seats for one room',
    usage: 'orca recipe charter set --channel <room> --role <role> --seats <name[,name…]>',
    allowedFlags: [...GLOBAL_FLAGS, 'channel', 'role', 'seats'],
    examples: [
      'orca recipe charter set --channel orca --role engineering.implementer --seats dev,dev2'
    ]
  },
  {
    path: ['recipe', 'charter', 'show'],
    summary: 'Show the room charter (role → seats) recorded for Recipe runs',
    usage: 'orca recipe charter show --channel <room> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'channel'],
    examples: ['orca recipe charter show --channel orca --json']
  },
  {
    path: ['recipe', 'status'],
    summary: 'Show one Recipe run and its settled steps',
    usage: 'orca recipe status --run-id <id> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id'],
    examples: ['orca recipe status --run-id run-20261209-2330-ab12 --json']
  },
  {
    path: ['recipe', 'resume'],
    summary: 'Resume an interrupted Recipe run from its last settled checkpoint',
    usage: 'orca recipe resume --run-id <id> [--force-hash]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id', 'force-hash'],
    notes: [
      'Resumes with the manifest snapshot pinned at start; a changed current recipe is refused unless --force-hash.'
    ],
    examples: ['orca recipe resume --run-id run-20261209-2330-ab12']
  }
]
