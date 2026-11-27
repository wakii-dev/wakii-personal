#!/usr/bin/env python3
"""Kiểm tra tính nhất quán org-chat-kit — agents · skills · bots · ROUTING.

Luật:
  1. Mọi skill có frontmatter `agents:` phải khai ít nhất 1 agent — rỗng → FAIL.
  2. Mọi agent (trừ vendored a11y-architect) phải có `skills:` không rỗng → FAIL.
  3. Skill agent khai báo phải TỒN TẠI (skills/*/ · bundle manifest · vendor/)
     — reference treo → FAIL.
  4. Khai báo hai chiều phải khớp khi đọc được cả 2 phía — lệch → FAIL.
  5. Mọi agent phải nạp constitution-check.
  6. bots.yaml: soul trỏ tới agent có thật · provider khai trong providers: ·
     machine ∈ {hub, every_env} · không trùng (name, machine).
  7. Ma trận ROUTING.md khớp generated từ frontmatter — lệch → FAIL
     (regen: validate-routing.py --fix).

Chạy: python3 config/org-chat-kit/validate-routing.py [--fix]  (exit 0 = PASS)
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / 'lib'))
import orgkit

KIT = orgkit.KIT
VENDORED_AGENTS = {'a11y-architect'}
SPECIAL_AGENT_ENTRIES = {'tất cả', 'tat ca'}
ROUTING_FILE = KIT / 'ROUTING.md'


def clean_item(raw: str) -> str:
    s = raw.strip().strip('"\'').strip().lstrip('!').strip()
    return re.sub(r'\s*\(.*$', '', s).strip()


def check_skills_agents():
    errors = []
    skills = orgkit.managed_skills()
    for name, owners in sorted(skills.items()):
        if not owners:
            errors.append(f'[1] Skill không ai dùng (dư thừa): {name}')
    return errors, skills


def check_agents(skills):
    errors = []
    agents = {}
    vendor_skills = {
        d.name for d in (KIT / 'vendor' / 'claude-bughunter' / 'skills').iterdir()
        if d.is_dir()
    }
    bundle = orgkit.manifest_skill_names()
    for p in sorted(orgkit.agents_dir().glob('*.md')):
        name = p.stem
        fm = orgkit.frontmatter(p)
        if name in VENDORED_AGENTS:
            continue
        declared_raw = fm.get('skills', [])
        declared = [clean_item(s) for s in declared_raw]
        declared = [d for d in declared if d]
        agents[name] = declared
        body = p.read_text(encoding='utf-8')
        m = re.search(r'## Skill routing\n(.*?)(?=\n## |\Z)', body, re.S)
        if m:
            referenced = set(re.findall(r'`([\w/-]+)`', m.group(1)))
            for token in sorted(referenced):
                if token.startswith('vendor/') or token in declared or token in vendor_skills:
                    continue
                errors.append(
                    f'[8] SOUL "{name}" mục Skill routing nhắc "{token}" nhưng frontmatter skills: không khai'
                )
        if not declared:
            errors.append(f'[2] Agent không khai báo skills: {name}')
        if 'constitution-check' not in declared:
            errors.append(f'[5] Agent thiếu constitution-check: {name}')
        for ref in declared:
            if ref.startswith('vendor/'):
                base = ref[len('vendor/'):]
                exists = base == 'claude-bughunter' or base in vendor_skills
            else:
                base = ref
                exists = base in skills or base in bundle
            if not exists:
                errors.append(f'[3] Reference treo: {name} → "{ref}" (không tồn tại)')
            elif not ref.startswith('vendor/') and base in skills:
                owners = skills.get(base, [])
                normalized = {o.lower() for o in owners}
                if normalized & SPECIAL_AGENT_ENTRIES or name.lower() in normalized:
                    continue
                errors.append(
                    f'[4] Lệch hai chiều: {name} khai "{base}" nhưng {base}.agents = {owners}'
                )
    return errors, agents


def check_bots(agents):
    errors = []
    provider_names = {p for p, _ in orgkit.providers()}
    env_names = {e['name'] for e in orgkit.environments()}
    seen = set()
    for b in orgkit.bots():
        pair = (b['name'], b.get('machine', 'hub'))
        if pair in seen:
            errors.append(f'[6] Bots.yaml trùng (name, machine): {b["name"]} · {pair[1]}')
        seen.add(pair)
        soul = b.get('soul', '')
        soul_agent = Path(soul).stem if soul else ''
        if soul_agent not in agents:
            errors.append(f'[6] bots.yaml soul treo: {b["name"]} → {soul} (agent "{soul_agent}" không có)')
        bot_providers = b.get('agent', [])
        if isinstance(bot_providers, list):
            for p in bot_providers:
                if p not in provider_names:
                    errors.append(f'[6] bots.yaml {b["name"]}: provider "{p}" không có trong providers:')
        machine = b.get('machine', 'hub')
        if machine not in ('hub', 'every_env'):
            errors.append(f'[6] bots.yaml {b["name"]}: machine "{machine}" không hợp lệ (hub|every_env)')
        if machine == 'every_env' and not env_names:
            errors.append(f'[6] bots.yaml {b["name"]}: every_env nhưng environments: rỗng')
    return errors


def normalize_routing_block(text: str) -> list[str]:
    """So sánh bất-xs-formatting — oxfmt/lint-staged có thể pad bảng."""
    out = []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('|'):
            cells = [re.sub(r'\s+', ' ', c.strip()) for c in line.strip('|').split('|')]
            line = '|' + '|'.join(cells) + '|'
        if line:
            out.append(line)
    return out


def check_routing_markdown():
    text = ROUTING_FILE.read_text(encoding='utf-8')
    m = re.search(
        re.escape(orgkit.ROUTING_BEGIN) + r'\n(.*?)\n' + re.escape(orgkit.ROUTING_END),
        text, re.S,
    )
    if not m:
        return [f'[7] ROUTING.md thiếu block GENERATED ({orgkit.ROUTING_BEGIN[:40]}…)']
    expected = orgkit.routing_markdown()
    if normalize_routing_block(m.group(1)) != normalize_routing_block(expected):
        return ['[7] ROUTING.md lệch frontmatter — regen: validate-routing.py --fix']
    return []


def fix_routing_markdown():
    text = ROUTING_FILE.read_text(encoding='utf-8')
    block = f"{orgkit.ROUTING_BEGIN}\n{orgkit.routing_markdown()}\n{orgkit.ROUTING_END}"
    m = re.search(
        re.escape(orgkit.ROUTING_BEGIN) + r'\n.*?\n' + re.escape(orgkit.ROUTING_END),
        text, re.S,
    )
    if m:
        text = text[:m.start()] + block + text[m.end():]
    else:
        text = text.rstrip('\n') + f'\n\n{block}\n'
    ROUTING_FILE.write_text(text, encoding='utf-8')
    print('ROUTING.md đã regen từ frontmatter.')


def main() -> int:
    if '--fix' in sys.argv[1:]:
        fix_routing_markdown()
        return 0

    errors, skills = check_skills_agents()
    agent_errors, agents = check_agents(skills)
    errors += agent_errors
    errors += check_bots(agents)
    errors += check_routing_markdown()

    bundle = len(orgkit.manifest_skill_names())
    print(
        f'Agents: {len(agents)} · Skills: {len(skills)} · '
        f'Bundle manifest: {bundle} · Bots: {len(orgkit.bots())}'
    )
    if errors:
        print(f'FAIL — {len(errors)} lỗi:')
        for e in errors:
            print(f'  {e}')
        return 1
    print('PASS — routing khớp hai chiều, bots.yaml hợp lệ, ROUTING.md = generated.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
