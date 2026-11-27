#!/usr/bin/env python3
"""orgkit — parser DUY NHẤT cho org-chat-kit (bots.yaml · agents · skills).

Mọi script trong kit gọi CLI này thay vì tự regex bots.yaml; validator import
cùng API. Frontmatter agents (`skills:`) và skills (`agents:`) là nguồn sự thật
của routing — ROUTING.md là phần GENERATED, regen bằng validate-routing.py --fix.

CLI:
  orgkit.py providers                  # name<TAB>probe
  orgkit.py bots --machine hub|env     # name<TAB>purpose<TAB>agents(csv)
  orgkit.py env <name>                 # container<TAB>host
  orgkit.py agents-dir                 # thư mục SOUL nguồn (kit packaged hoặc .claude/agents)
  orgkit.py kit-version                # <version>+<git sha>
  orgkit.py routing                    # markdown 2 ma trận agent↔skill
"""
import json
import re
import subprocess
import sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

KIT = Path(__file__).resolve().parent.parent
REPO_ROOT = KIT.parent.parent


def agents_dir() -> Path:
    d = KIT / 'agents'
    return d if d.is_dir() else REPO_ROOT / '.claude' / 'agents'


def skills_dirs() -> list[Path]:
    return [KIT / 'skills', REPO_ROOT / 'skills']


def frontmatter(path: Path) -> dict[str, list[str]]:
    text = path.read_text(encoding='utf-8')
    m = re.match(r'^---\n(.*?)\n---', text, re.S)
    if not m:
        return {}
    out: dict[str, list[str]] = {}
    current = None
    for line in m.group(1).splitlines():
        fm = re.match(r'^(\w+):\s*$', line)
        if fm:
            current = fm.group(1)
            out[current] = []
            continue
        im = re.match(r'^\s+-\s+(.+)$', line)
        if im and current:
            raw = im.group(1).strip().strip('"\'').strip()
            if raw:
                out[current].append(raw)
    return out


def bots_yaml() -> str:
    return (KIT / 'bots.yaml').read_text(encoding='utf-8')


def providers() -> list[tuple[str, str]]:
    mb = re.search(r'^providers:\n((?:  \w+:.*\n)+)', bots_yaml(), re.M)
    out = []
    if mb:
        for m in re.finditer(r'^  (\w+):\s*\{\s*probe:\s*([^,}]+)', mb.group(1), re.M):
            out.append((m.group(1), m.group(2).strip()))
    return out


def environments() -> list[dict]:
    out = []
    for m in re.finditer(
        r'^  - name: (\S+)\n    container: (\S+)(?:\n    host: (\S+))?',
        bots_yaml(), re.M,
    ):
        out.append({
            'name': m.group(1),
            'container': m.group(2).split('#')[0].strip(),
            'host': (m.group(3) or '').split('#')[0].strip(),
        })
    return out


def bots() -> list[dict]:
    text = bots_yaml()
    bot_text = text.split('\nbots:', 1)[1] if '\nbots:' in text else ''
    out: list[dict] = []
    cur, fields = None, {}

    def flush():
        if cur:
            out.append({'name': cur, **fields})

    for line in bot_text.splitlines():
        m = re.match(r'^  - name: (\S+)', line)
        if m:
            flush()
            cur, fields = m.group(1), {}
            continue
        if cur:
            fm = re.match(r'^    (\w+): (.+)$', line)
            if fm:
                key, val = fm.group(1), fm.group(2).split('#')[0].strip()
                if key == 'agent' and val.startswith('['):
                    val = [a.strip() for a in val.strip('[]').split(',') if a.strip()]
                fields[key] = val
    flush()
    return out


def bots_for(machine: str) -> list[dict]:
    want = 'every_env' if machine == 'env' else 'hub'
    return [b for b in bots() if b.get('machine') == want]


def kit_version() -> str:
    pkg = REPO_ROOT / 'package.json'
    v = '0.0.0'
    if pkg.is_file():
        try:
            v = json.loads(pkg.read_text(encoding='utf-8')).get('version', v)
        except ValueError:
            pass
    try:
        sha = subprocess.run(
            ['git', '-C', str(REPO_ROOT), 'rev-parse', '--short', 'HEAD'],
            capture_output=True, text=True, timeout=10,
        ).stdout.strip()
    except Exception:
        sha = 'nogit'
    return f'{v}+{sha or "nogit"}'


def managed_skills() -> dict[str, list[str]]:
    skills: dict[str, list[str]] = {}
    seen: set[str] = set()
    for d in skills_dirs():
        if not d.is_dir():
            continue
        for p in sorted(d.glob('*/SKILL.md')):
            if p.parent.name in seen:
                continue
            seen.add(p.parent.name)
            fm = frontmatter(p)
            if 'agents' not in fm:
                continue
            skills[p.parent.name] = [
                re.sub(r'\s*\(.*$', '', s).strip().lstrip('!').strip()
                for s in fm['agents']
            ]
            skills[p.parent.name] = [s for s in skills[p.parent.name] if s]
    return skills


def load_agents() -> dict[str, dict]:
    return {p.stem: frontmatter(p) for p in sorted(agents_dir().glob('*.md'))}


def manifest_skill_names() -> set[str]:
    for candidate in (
        KIT.parent / 'skills' / 'current-manifest.json',
        REPO_ROOT / 'resources' / 'skills' / 'current-manifest.json',
    ):
        if candidate.is_file():
            try:
                data = json.loads(candidate.read_text(encoding='utf-8'))
                return {s['name'] for s in data.get('skills', [])}
            except (OSError, ValueError, KeyError, TypeError):
                return set()
    return set()


ROUTING_BEGIN = '<!-- BEGIN GENERATED: orgkit routing — không sửa tay; regen: validate-routing.py --fix -->'
ROUTING_END = '<!-- END GENERATED -->'


def routing_markdown() -> str:
    agents = load_agents()
    lines = [
        '| Agent | Luôn nạp (`!`) | Theo trigger |',
        '| ------------------ | --- | --- |',
    ]
    for name in sorted(agents):
        raw = agents[name].get('skills', [])
        always = [s.lstrip()[1:].strip() for s in raw if s.lstrip().startswith('!')]
        trigger = [s for s in raw if not s.lstrip().startswith('!')]
        fmt = lambda lst: ' · '.join(lst) if lst else '—'
        lines.append(f'| **{name}** | {fmt(always)} | {fmt(trigger)} |')
    lines.append('')
    skills = managed_skills()
    lines += ['| Skill | Agents |', '| --- | --- |']
    for name in sorted(skills):
        lines.append(f'| {name} | {" · ".join(skills[name])} |')
    return '\n'.join(lines)


def main() -> int:
    args = sys.argv[1:]
    if args == ['providers']:
        for name, probe in providers():
            print(f'{name}\t{probe}')
        return 0
    if args[:1] == ['bots']:
        machine = args[1] if len(args) > 1 else 'hub'
        for b in bots_for(machine):
            agents_csv = ','.join(b['agent']) if isinstance(b.get('agent'), list) else b.get('agent', '')
            print(f"{b['name']}\t{b.get('purpose', '')}\t{agents_csv}")
        return 0
    if args[:1] == ['env']:
        name = args[1] if len(args) > 1 else ''
        for e in environments():
            if e['name'] == name:
                print(f"{e['container']}\t{e['host']}")
                return 0
        print(f"Không tìm environment '{name}' trong bots.yaml", file=sys.stderr)
        return 2
    if args == ['agents-dir']:
        print(agents_dir())
        return 0
    if args == ['kit-version']:
        print(kit_version())
        return 0
    if args == ['routing']:
        print(routing_markdown())
        return 0
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main())
