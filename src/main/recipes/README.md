# Embedded Recipe System — R0

R0 provides a versioned declarative contract and static validation only. It does not execute nodes, dispatch workers, create tickets, access external providers, or grant permissions.

## Contract

- YAML manifests are parsed with duplicate-key rejection.
- Schema version is explicit (`schemaVersion: 1`).
- Recipe and node IDs are stable lowercase slugs.
- Supported nodes: `step`, `sequence`, `parallel`, `repeat`, `watch`, `human_gate`.
- Inputs and outputs use declared types: `string`, `number`, `boolean`, `json`, `artifact_ref`.
- References use `$input.<name>` and `$node.<node-id>.<output>`.
- Unknown fields and node types are rejected (fail closed).
- Repeat is statically bounded to 1–10 iterations; tree limits are 50 nodes and depth 8.
- Recipe content is canonically serialized and SHA-256 hashed before catalog registration.

## Pilot manifests

- `recipes/development.quick-fix.yaml`
- `recipes/research.investigation.yaml`

These are contract fixtures, not runnable workflows. Agent refs and authority refs are declarative identifiers; R0 does not resolve or authorize them.

## API

```ts
import { parseRecipeYaml, validateRecipe, recipeContentHash, createRecipeCatalog } from './index'
```

## Non-goals

No interpreter, run persistence, Worker session creation, Ticket mutation, Policy Engine integration, event subscriptions, CLI command, or UI is included in R0.