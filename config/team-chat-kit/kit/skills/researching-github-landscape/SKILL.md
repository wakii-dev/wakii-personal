---
name: researching-github-landscape
description: Use when researching GitHub top/trending repos for blog material, comparing release cadence or architecture of agentic tools, or grading whether new OSS patterns apply to the Wakii product — weekly landscape digest, "tìm hiểu repo mới", "so sánh với đối thủ", applicability review
---

# Researching GitHub Landscape

## Overview

Evidence-first research pass over GitHub (top/trending agentic tools) producing TWO dated
artifacts: a **citable digest** (blog material) and a **Wakii applicability review**
(ADOPT/DIRECTION/WATCH/N/A grading vs the product's real surface). Every number carries a
retrieval date and a link — a digest without dates is a liability, not an asset.

## Workflow

1. **Search pass** (`gh` CLI, authenticated):
   - Top by stars: `gh search repos "<topic>" --sort=stars --limit N --json fullName,stargazersCount,description`
   - Hot new: add `--created=">YYYY-MM-DD"` (30 days back) — fresh entrants matter more than incumbents
   - Release cadence of known tools: `gh api repos/<owner>/<repo>/releases?per_page=3`
2. **Digest** `<YYYY-MM-DD>-digest.md`: stars table + cadence table + 2-3 post angles
   (each angle: claim → evidence source → which existing post it extends).
3. **Applicability** `<YYYY-MM-DD>-wakii-applicability.md`: grade each pattern against
   Wakii's real surface (panel, 9-agent kit, story-* CLIs, gates B0-B5, watchdog,
   worktree-SF, mobile). Levels: ADOPT (cheap, soon) / DIRECTION (already heading, push)
   / WATCH (strategic, needs product decision) / N/A. Each row: landed-ở-đâu (repo/layer).
4. **Compare with the OLDEST applicability file** in the folder — what drifted? New entry
   beats old entry? Note it.
5. **Save + commit**: both files in `docs/superpowers/editorial/research/` (wakii-site),
   commit LOCAL `main`. **Never push** — main is human-gated.

## Gotchas (each cost a real failure)

| Trap | Rule |
|------|------|
| `grep -c` on single-line files (rss.xml) returns 1 regardless of occurrences | Count with `grep -o pattern \| wc -l` |
| Cached numbers drift (skills "13"→"14"→"20/13" within days; a release tag `v1.4.197` exists in memory but NOT on the public repo) | Re-extract EVERY number at write time; cite retrieval date inline; verify tags via `gh release list`/`gh api`, never memory |
| Target repo has issues disabled (`wakii-dev/wakii` did) | Check `gh issue list` before promising issue creation; enabling needs admin PATCH `has_issues` — flag to user, don't silently flip |
| Quoting repos' claims for posts | Public posts: paraphrase + link (license-safe); verbatim quotes only with license + attribution |
| Port/preview contamination when verifying a built site | `200 OK` ≠ your build — curl a marker unique to YOUR dist |

## Applicability grading rules

- Compare against CURRENT product surface, not aspirations — read the product's own
  docs/config first, don't grade from memory.
- ADOPT requires: cheap (CI/config-level), reversible, no product-code rewrite.
- Strategic forks (e.g., "IDE-embedded vs agent-platform via ACP") are WATCH + surfaced
  to the user as decisions — never graded ADOPT unilaterally.
- When turning a proposal into an issue on the product repo: inline the evidence in the
  issue body (digest files are local-only, unverifiable from GitHub), state retrieval
  dates, link upstream repos.

## Output contract

Two files per run, both committed in one commit:
```
docs/superpowers/editorial/research/<YYYY-MM-DD>-digest.md
docs/superpowers/editorial/research/<YYYY-MM-DD>-wakii-applicability.md
```
Digest without a retrieval date on its numbers, or applicability without a
landed-ở-đâu column, is incomplete — fix before committing.
