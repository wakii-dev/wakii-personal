import subprocess, sys, os, io
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
FORK = 'wakii-dev-backup-20261127'

# error file -> missing symbol/export/module tail to verify in backup copy
ERRORS = [
    ('src/shared/bots/bot-connectors-view.ts', None),
    ('src/shared/wsl-move/wsl-move-ui-dispositions.ts', None),
    ('src/shared/rpc-contract/rpc-params-catalog.generated.ts', None),
    ('src/shared/agent-launch/picker/agent-launch-picker-rows.ts', 'agentMenuRowSupportsChat'),
    ('src/shared/agent-session/conversation-context/agent-session-continuation.ts', None),
    ('src/shared/agent-session/lifecycle/agent-session-resume.ts', 'SleepingAgent'),
    ('src/shared/agent-session/requests/structured-agent-session-turn-reply.ts', 'rootAssistantProse'),
    ('src/shared/agent-session/view/live-read/structured-agent-session-live-read.ts', None),
    ('src/shared/agent-status/process/opencode-headless-command.ts', 'ENV_VAL'),
    ('src/shared/agent-status/title/terminal-title-agent-type.ts', 'isGeminiTerminalTitle'),
    ('src/shared/agent-usage/display/usage-provider-windows.ts', None),
    ('src/shared/agent-usage/rate-limits/rate-limit-state-factory.ts', None),
    ('src/shared/bots/bot-connectors-view.ts', None),
    ('src/cli/automations/automation-event-triggers-cli.ts', 'signInServer'),
    ('src/cli/automations/automations.ts', 'githubCiFinished'),
    ('src/cli/bots/bot-reply.ts', 'CONNECTOR_REPLY_HTML_PAGE_AS_FILE'),
    ('src/main/command-code/hook-service.ts', 'skipPaneGuard'),
    ('src/main/orca-profiles/cloud-auth/active-team-capabilities.ts', None),
    ('src/shared/agent-hook-listener/providers/dsh/dsh-events.ts', 'dshChildSessionIdsByPaneKey'),
    ('src/shared/agent-hook-listener/providers/claude/lifecycle/claude-roster-state.ts', 'claudeRunningNonAgentTaskPaneKeys'),
    ('src/shared/agent-hook-listener/providers/claude/claude-events.ts', None),
    ('src/shared/orchestration/fleet/orchestration-fleet-worker-projection.ts', None),
    ('src/shared/telemetry/telemetry-event-registry.ts', None),
    ('src/shared/repository/appearance/repo-mark-appearance.ts', None),
]

def backup_has(path, needle):
    r = subprocess.run(['git', 'show', f'{FORK}:{path}'], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    if r.returncode != 0:
        return False, None
    text = r.stdout
    return (needle is None or needle in text), text

restored, manual = [], []
seen = set()
for path, needle in ERRORS:
    if path in seen:
        continue
    seen.add(path)
    has, bk = backup_has(path, needle)
    if has and bk is not None:
        # restore fork version wholesale (fork owns these files' evolution)
        r = subprocess.run(['git', 'checkout', FORK, '--', path], capture_output=True, text=True)
        restored.append(path)
        print('RESTORED:', path, flush=True)
    else:
        manual.append((path, needle))
        print('MANUAL (backup lacks needle or file):', path, needle, flush=True)

print('restored:', len(restored), '| manual:', len(manual))
