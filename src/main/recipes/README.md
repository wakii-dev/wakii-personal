# Embedded Recipe System — R0

R0 provides a versioned declarative contract and static validation only. It does not execute nodes, dispatch workers, create tickets, access external providers, or grant permissions.

## Contract

- YAML manifests are parsed with duplicate-key rejection.
- Schema version is explicit (`schemaVersion: 1`).
- Recipe and node IDs are stable lowercase slugs.
- Supported nodes: `step`, `sequence`, `parallel`, `repeat`, `watch`, `human_gate`; parallel joins are `all` or `allSettled`.
- Inputs and outputs use declared types: `string`, `number`, `boolean`, `json`, `artifact_ref`.
- Step `inputTypes` can declare expected handoff types; the validator checks literals and references against them.
- Recipe-level outputs require an explicit `from: "$node.<node-id>.<output>"` binding; the producer must declare that output and its type must match.
- References use `$input.<name>` and `$node.<node-id>.<output>`; referenced node outputs must be declared.
- Forward references are rejected. References cannot cross parallel branches or escape repeat scopes; recipe-level outputs cannot bind directly to nodes inside parallel/repeat containers.
- Unknown fields, malformed ports, and unknown node types are rejected (fail closed).
- Repeat is statically bounded to 1–10 iterations; tree limits are 50 nodes and depth 8. Nested values are bounded to depth 16 and 1,000 visited values, with cyclic aliases rejected.
- Recipe content is canonically serialized and SHA-256 hashed before catalog registration.
- Catalog registration snapshots and deeply freezes recipe data so callers cannot mutate a pinned entry after registration.

## Pilot manifests

- `recipes/development.quick-fix.yaml`
- `recipes/research.investigation.yaml`

These are contract fixtures, not runnable workflows. Agent refs and authority refs are declarative identifiers; R0 does not resolve or authorize them.

## Bundled manifests (R2.0)

`bundled-recipe-manifests.generated.ts` inlines every `recipes/*.yaml` as a string map so the same load path works in app-main (electron-vite), the CLI (tsc emit — `?raw` does not survive it), and vitest. Regenerate with `pnpm generate:recipes`; drift fails the lockstep test and `pnpm verify:recipes`. `createBundledRecipeCatalog()` registers them all fail-loud; the app warms `getBundledRecipeCatalog()` once at startup.

Execution (R2.0 runner, seam-driven) lives in `src/main/recipes-runner/` behind the `orca recipe` CLI — see `docs/superpowers/plans/2026-12-09-bot-group-recipe-integration-plan.md`. This module stays contract-only.

## API

```ts
import { parseRecipeYaml, validateRecipe, recipeContentHash, createRecipeCatalog } from './index'
```

## Non-goals

No interpreter, run persistence, Worker session creation, Ticket mutation, Policy Engine integration, event subscriptions, CLI command, or UI is included in R0.
