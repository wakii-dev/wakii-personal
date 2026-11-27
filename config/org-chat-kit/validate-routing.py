#!/usr/bin/env python3
"""Kiểm tra tính khớp agent↔skill của org-chat-kit.

Luật:
  1. Mọi skill (skills/*/SKILL.md) phải có frontmatter `agents:` không rỗng
     — skill không ai dùng là skill dư thừa → FAIL.
  2. Mọi agent (agents/*.md, trừ vendored a11y-architect) phải có `skills:`
     không rỗng — agent không có đồ nghề → FAIL.
  3. Mọi skill agent khai báo phải TỒN TẠI (skills/*/ hoặc vendor/claude-bughunter/)
     — reference treo → FAIL.
  4. Khai báo hai chiều phải khớp: A khai skill S thì S phải liệt kê A
     (hoặc chủ sử dụng hợp lệ) — lệch hướng → FAIL.
  5. Mọi agent phải nạp constitution-check.

Chạy: python3 config/org-chat-kit/validate-routing.py   (exit 0 = PASS)
"""
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

KIT = Path(__file__).resolve().parent
REPO_ROOT = KIT.parent.parent
AGENTS_DIR = KIT / 'agents' if (KIT / 'agents').is_dir() else REPO_ROOT / '.claude' / 'agents'
SKILL_SOURCE_DIRS = [KIT / 'skills', REPO_ROOT / 'skills']
VENDOR = KIT / 'vendor' / 'claude-bughunter' / 'skills'
VENDORED_AGENTS = {'a11y-architect.md'}  # vendor nguyên bản — không khai báo
SPECIAL_AGENT_ENTRIES = {'tất cả', 'tat ca'}  # constitution-check gắn cho mọi bot


def clean_item(raw: str) -> str:
    """'"!skill (khi nào)"' → 'skill'; '"vendor/x (chú thích)"' → 'vendor/x'."""
    s = raw.strip().strip('"\'').strip()
    s = s.lstrip('!').strip()
    s = re.sub(r'\s*\(.*$', '', s).strip()
    return s


def frontmatter(path: Path) -> dict:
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
            name = clean_item(im.group(1))
            if name:
                out[current].append(name)
    return out


def manifest_skill_names() -> set[str]:
    """Tên skill trong bundle manifest — tồn tại khi kit chạy packaged."""
    import json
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


def main() -> int:
    errors: list[str] = []

    skills = {}
    seen_dirs: set[str] = set()
    for source in SKILL_SOURCE_DIRS:
        if not source.is_dir():
            continue
        for p in sorted(source.glob('*/SKILL.md')):
            if p.parent.name in seen_dirs:
                continue
            seen_dirs.add(p.parent.name)
            fm = frontmatter(p)
            if 'agents' not in fm:
                continue
            agents = fm.get('agents', [])
            skills[p.parent.name] = agents
            if not agents:
                errors.append(f'[1] Skill không ai dùng (dư thừa): {p.parent.name}')

    bundle_skills = manifest_skill_names() - set(skills)

    agents = {}
    for p in sorted(AGENTS_DIR.glob('*.md')):
        if p.name in VENDORED_AGENTS:
            continue
        fm = frontmatter(p)
        declared = fm.get('skills', [])
        agents[p.stem] = declared
        if not declared:
            errors.append(f'[2] Agent không khai báo skills: {p.stem}')
        if 'constitution-check' not in declared:
            errors.append(f'[5] Agent thiếu constitution-check: {p.stem}')

    vendor_skills = {d.name for d in VENDOR.iterdir() if d.is_dir()}

    for agent, declared in agents.items():
        for ref in declared:
            if ref.startswith('vendor/'):
                base = ref[len('vendor/'):]
                exists = base == 'claude-bughunter' or base in vendor_skills
            else:
                base = ref
                exists = base in skills or base in bundle_skills
            if not exists:
                errors.append(f'[3] Reference treo: {agent} → "{ref}" (không tồn tại)')
            elif not ref.startswith('vendor/') and base in skills:
                owners = skills.get(base, [])
                normalized = {o.lower() for o in owners}
                if (
                    normalized & SPECIAL_AGENT_ENTRIES
                    or agent.lower() in normalized
                ):
                    continue
                errors.append(
                    f'[4] Lệch hai chiều: {agent} khai "{base}" nhưng {base}.agents = {owners}'
                )

    print(
        f'Agents: {len(agents)} · Skills: {len(skills)} · '
        f'Bundle manifest: {len(bundle_skills)} · Vendor skills: {len(vendor_skills)}'
    )
    if errors:
        print(f'FAIL — {len(errors)} lỗi:')
        for e in errors:
            print(f'  {e}')
        return 1
    print('PASS — không skill dư thừa, không reference treo, hai chiều khớp.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
