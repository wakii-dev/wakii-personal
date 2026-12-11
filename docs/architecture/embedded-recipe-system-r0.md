# Embedded Recipe System — Architecture & R0 Design

> **Status:** R0 contract and static-validation layer  
> **Architecture decision:** A — Embedded Recipe System  
> **Implementation branch:** `features/embedded-recipe-r0`  
> **Scope:** Declarative Recipe manifests, validation, content identity, and in-process catalog registration.

## 1. Executive summary

Wakii's Embedded Recipe System introduces a versioned, declarative format for describing repeatable multi-step work. A Recipe records declared inputs, the nodes that make up a workflow, the outputs exposed by the workflow, and references to agents or authorities expected to participate.

R0 implements the **definition layer**, not a workflow engine. It can parse a YAML manifest, validate its static structure and references, calculate a deterministic content hash, and register an immutable snapshot in an in-process catalog.

A valid Recipe is a well-formed workflow description—not an instruction that Wakii is already able or authorized to execute.

### R0 capability boundary

| Capability                                            | R0 status       |
| ----------------------------------------------------- | --------------- |
| Parse YAML Recipe manifests                           | Implemented     |
| Reject duplicate YAML keys                            | Implemented     |
| Validate Recipe v1 structure and node types           | Implemented     |
| Validate declared ports, references, and static types | Implemented     |
| Enforce static scope and complexity limits            | Implemented     |
| Calculate canonical SHA-256 content hash              | Implemented     |
| Register and retrieve immutable catalog snapshots     | Implemented     |
| Execute nodes or interpret a workflow                 | Not implemented |
| Dispatch agents or create Worker sessions             | Not implemented |
| Persist Recipe runs or resume them                    | Not implemented |
| Mutate Tickets or external systems                    | Not implemented |
| Enforce Policy Engine permissions                     | Not implemented |
| Subscribe to events or run watch nodes                | Not implemented |
| Provide CLI or UI                                     | Not implemented |

## 2. Goals and non-goals

### 2.1 Goals

R0 establishes a stable foundation that later runtime work can build on without having to reinterpret arbitrary YAML at execution time.

1. **Explicit contract:** Every Recipe declares its schema version, identity, purpose, inputs, outputs, and nodes.
2. **Fail-closed validation:** Unknown node types, unsupported fields, malformed ports, invalid references, and unsupported structures are rejected.
3. **Predictable data flow:** References must resolve to declared inputs or outputs, and forward references are rejected.
4. **Bounded definitions:** Static limits prevent unreasonably large or deeply nested manifests from entering the catalog.
5. **Reproducible identity:** The same normalized Recipe content produces the same SHA-256 hash.
6. **Stable registration:** Catalog consumers receive a detached, deeply frozen snapshot rather than a mutable reference to caller-owned data.
7. **Separation of concerns:** Describing an agent, authority, event, or source does not grant access to it.

### 2.2 Non-goals

R0 does not interpret or execute a Recipe; resolve `agentRef`, `authorityRef`, or `sourceRef`; authorize a user, agent, or action; create or mutate Tickets; invoke tools, external APIs, shell commands, or repositories; schedule, retry, resume, or persist workflow runs; guarantee that declared outputs will be produced; or provide a visual workflow editor.

These capabilities are intentionally deferred rather than implied by the manifest format.

## 3. Architectural placement

The R0 module is embedded in the Wakii application under:

```text
src/main/recipes/
├── README.md
├── index.ts
├── recipe-contract.ts
├── recipe-contract.test.ts
├── recipe-catalog.ts
├── recipe-v1.schema.json
└── recipes/
    ├── development.quick-fix.yaml
    └── research.investigation.yaml
```

### 3.1 Module responsibilities

| Module                    | Responsibility                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `recipe-contract.ts`      | Recipe v1 types, YAML parsing, static validation, canonical serialization, and content hashing               |
| `recipe-v1.schema.json`   | JSON Schema representation of the versioned manifest structure                                               |
| `recipe-catalog.ts`       | Validated registration, hash verification, immutable snapshots, lookup, listing, and catalog-wide validation |
| `index.ts`                | Public exports for the Recipe module                                                                         |
| `recipes/*.yaml`          | Pilot manifests used as examples and contract fixtures                                                       |
| `recipe-contract.test.ts` | Contract, parser, schema, hash, and catalog tests                                                            |

### 3.2 Conceptual data flow

```mermaid
flowchart TD
    A[YAML Recipe manifest] --> B[Parse YAML]
    B --> C{Parse successful?}
    C -- No --> X[Reject manifest]
    C -- Yes --> D[Validate Recipe contract]
    D --> E{No validation issues?}
    E -- No --> X
    E -- Yes --> F[Canonicalize content]
    F --> G[Calculate SHA-256]
    G --> H[Register in Recipe catalog]
    H --> I[Detached immutable snapshot]
    I --> J[Lookup / list / inspect]
```

The diagram ends at catalog registration. There is no execution path from the R0 catalog to an agent, Worker, Ticket, or external provider.

## 4. Recipe v1 contract

A Recipe v1 definition has the following top-level shape:

```yaml
schemaVersion: 1
id: example-recipe
name: Example Recipe
description: A short explanation of the workflow.
inputs: {}
outputs: {}
steps: []
```

### 4.1 Root fields

| Field           | Required | Meaning                                              |
| --------------- | -------: | ---------------------------------------------------- |
| `schemaVersion` |      Yes | Contract version; R0 accepts exactly `1`             |
| `id`            |      Yes | Stable lowercase slug identifying the Recipe         |
| `name`          |      Yes | Human-readable name                                  |
| `description`   |      Yes | Non-empty purpose description                        |
| `inputs`        |       No | Named input port declarations                        |
| `outputs`       |       No | Named Recipe output declarations and source bindings |
| `steps`         |      Yes | Non-empty list of Recipe nodes                       |

Recipe and port identifiers use lowercase slug syntax, begin with a letter, and contain lowercase letters, digits, or hyphens. IDs are intended to remain stable once other manifests or stored records refer to them.

### 4.2 Port types

R0 supports five declared value types:

| Type           | Intended use                                                           |
| -------------- | ---------------------------------------------------------------------- |
| `string`       | Text values                                                            |
| `number`       | Numeric values                                                         |
| `boolean`      | True/false values                                                      |
| `json`         | Structured JSON-compatible data                                        |
| `artifact_ref` | A reference to an artifact produced or consumed by a later integration |

A port may also declare `required` (whether the value is required by the contract) and `description` (a short explanation). The R0 validator checks the shape and type declarations. It does not retrieve an artifact or prove that an `artifact_ref` points to a real object.

### 4.3 Node types

R0 recognizes six node types. Their fields describe intended workflow structure; they do not cause execution.

| Node         | Purpose                                         | Key fields                                                       |
| ------------ | ----------------------------------------------- | ---------------------------------------------------------------- |
| `step`       | Declares an agent-oriented work step            | `agentRef`, optional `prompt`, `inputs`, `inputTypes`, `outputs` |
| `sequence`   | Groups child nodes in declared order            | `steps`                                                          |
| `parallel`   | Declares independent branches and a join policy | `branches`, `joinPolicy`                                         |
| `repeat`     | Declares a bounded repeated section             | `steps`, `maxIterations`, `stopCondition`, `onMaxIterations`     |
| `watch`      | Describes an event/source observation point     | `sourceRef`, `event`, optional `outputs`, `timeoutSeconds`       |
| `human_gate` | Declares a human review or approval point       | `authorityRef`, `prompt`                                         |

#### Step

A `step` must have a non-empty `agentRef`. It may include a prompt, an input mapping, expected input types, and declared output ports. `agentRef` is an identifier only. R0 does not resolve it, dispatch an agent, or grant that agent permissions.

#### Sequence

A `sequence` contains a non-empty `steps` array. The array order is part of the Recipe definition and is preserved when hashing.

#### Parallel

A `parallel` node contains non-empty `branches` and a `joinPolicy` of `all` or `allSettled`. These values are part of the static contract. R0 does not start branches or implement their synchronization behavior.

#### Repeat

A `repeat` node contains child `steps`, a non-empty `stopCondition`, a maximum iteration count, and a maximum-iteration policy of `pause` or `abort`. The maximum iteration count is statically constrained to 1–10. R0 validates the declaration; it does not run the loop or pause/abort a live run.

#### Watch

A `watch` node declares a `sourceRef` and an `event`. An optional `timeoutSeconds` must be a positive integer. The source and event are not resolved and no event subscription is created in R0.

#### Human gate

A `human_gate` node declares an `authorityRef` and a non-empty prompt. The reference identifies the intended authority conceptually; it is not an authorization decision and does not prove that a person has approved anything.

## 5. Data references and static type checking

R0 supports two reference forms:

| Reference                  | Meaning                              |
| -------------------------- | ------------------------------------ |
| `$input.<name>`            | A declared Recipe input              |
| `$node.<node-id>.<output>` | A declared output of an earlier node |

Example:

```yaml
inputs:
  question:
    type: string
    required: true

steps:
  - type: step
    id: investigate
    agentRef: research.scout
    inputs:
      question: '$input.question'
    inputTypes:
      question: string
    outputs:
      findings:
        type: artifact_ref
        required: true
```

### 5.1 Reference rules

- Every `$input` reference must name a declared Recipe input.
- Every `$node` reference must name a node that declares the requested output.
- A node cannot reference a later node (forward references are rejected).
- References must remain within the permitted parallel and repeat scopes.
- A reference from one parallel branch cannot reach into a sibling branch.
- References cannot escape a repeat scope.
- Recipe-level outputs cannot bind directly to nodes nested inside parallel or repeat containers.
- References are also inspected when nested inside arrays or objects.

### 5.2 Input type declarations

A step may use `inputTypes` to state the expected type for each mapped input. The validator compares the expected type with the declared type of a referenced Recipe input, the declared type of a referenced node output, or the inferred type of a literal value.

Literal strings, numbers, and booleans are inferred as their corresponding scalar types. Objects, arrays, and null are treated as `json`.

This is static validation only. It does not validate semantic correctness, prompt quality, external artifact availability, or runtime payloads.

### 5.3 Recipe-level output bindings

Recipe outputs expose selected node outputs through explicit `from` bindings:

```yaml
outputs:
  report:
    type: artifact_ref
    from: '$node.investigate.findings'
    required: true
```

The producer node must exist, declare the referenced output, and declare a compatible type. A Recipe output is therefore not an arbitrary label: it is statically connected to a declared producer port.

## 6. Validation model

Validation is fail-closed: a manifest with unsupported or ambiguous structure should not be registered.

### 6.1 Root and identifier validation

- The root value must be a plain object.
- The schema version must be supported.
- Required metadata must be present and non-empty.
- Root fields must belong to the supported contract.
- Recipe, node, and port identifiers must follow the slug rules.
- Node IDs must be unique within a Recipe.

### 6.2 Node validation

- Node type must be registered.
- Each node type has an explicit allowed-field list.
- Unknown fields are rejected.
- Required fields and container arrays are checked.
- Port maps and port declarations are checked.
- Repeat bounds, stop conditions, and policies are checked.
- Parallel join policies are checked against the supported values.
- Watch timeout values are checked.

### 6.3 Reference and scope validation

- Input references must resolve to declared Recipe inputs.
- Node references must resolve to declared output ports.
- Forward references are rejected.
- Referenced and expected types must match where an expected type is declared.
- Parallel branch boundaries are enforced.
- Repeat scope boundaries and stop-condition references are checked.
- Root output bindings are checked against producer ports and types.

### 6.4 Structural safety limits

The current R0 limits are:

| Limit                         | Value |
| ----------------------------- | ----: |
| Maximum number of nodes       |    50 |
| Maximum tree depth            |     8 |
| Maximum repeat iterations     |    10 |
| Maximum nested value depth    |    16 |
| Maximum visited nested values | 1,000 |

The validator also rejects reused or cyclic node objects and cyclic nested values. These limits are guardrails for static manifest processing; they are not runtime resource budgets.

### 6.5 YAML parsing

YAML parsing uses `parseDocument` from the `yaml` package. Duplicate keys are treated as parsing errors rather than silently allowing one value to override another.

The parser and validator have different responsibilities:

1. Parsing converts YAML text into a data structure and reports syntax/duplicate-key problems.
2. Contract validation checks whether that data structure conforms to Recipe v1.

A successful parse does not imply a valid Recipe.

## 7. Canonical content identity

R0 calculates a SHA-256 hash from a canonical JSON representation of the Recipe content.

Canonicalization currently sorts object keys, omits object properties whose value is `undefined`, preserves array order, and serializes scalar values deterministically. This makes object key ordering irrelevant to the content hash while preserving meaningful list order.

### 7.1 What the hash means

The hash identifies the canonicalized Recipe definition. It can be used by later systems to detect content changes, pin a particular definition, or associate a run with an exact Recipe revision.

The hash is **not** a digital signature, proof of authorship, proof that a Recipe is safe to execute, proof that its references are authorized, or a substitute for access control. Any future trust or approval model must be designed separately.

## 8. Recipe catalog

The in-process catalog is responsible for holding validated Recipe entries.

An entry contains:

| Field         | Meaning                                              |
| ------------- | ---------------------------------------------------- |
| `recipe`      | Recipe definition                                    |
| `contentHash` | Expected canonical SHA-256 hash                      |
| `source`      | Registration origin: `bundled`, `project`, or `user` |

### 8.1 Registration sequence

When an entry is registered, the catalog:

1. validates the Recipe definition;
2. calculates the actual canonical content hash;
3. rejects a hash mismatch;
4. rejects a duplicate Recipe ID;
5. creates a detached JSON snapshot;
6. deeply freezes the snapshot and catalog entry;
7. stores the entry by Recipe ID.

This prevents a caller from mutating its original object after registration and silently changing the catalog's pinned content.

### 8.2 Public operations

- `register(entry)`: validate and register a new entry;
- `get(id)`: retrieve one registered entry;
- `list()`: return entries sorted by Recipe ID;
- `validateAll()`: revalidate registered entries and return any issues.

The catalog is currently in-process. It is not a database, distributed registry, or durable store.

## 9. Pilot manifests

Two manifests are included as contract fixtures.

### 9.1 Development Quick Fix

File: `src/main/recipes/recipes/development.quick-fix.yaml`

Declared flow:

1. Receive a task and repository.
2. Ask an engineering agent reference to inspect the request.
3. Declare a human approval gate in the workflow design.
4. Declare an implementation step.
5. Expose the implementation report as the Recipe output.

This fixture demonstrates input ports, node output ports, type declarations, node references, a human gate, and a Recipe-level output binding.

**Important:** It does not inspect a real repository, wait for approval, or modify code.

### 9.2 Research Investigation

File: `src/main/recipes/recipes/research.investigation.yaml`

Declared flow:

1. Receive a research question.
2. Declare a read-only investigation step.
3. Declare a human review gate.
4. Expose the findings artifact as the Recipe output.

This fixture demonstrates a minimal research-oriented Recipe with a typed input, an artifact output, and a review point.

**Important:** It does not call a research provider or create an artifact in R0.

## 10. Public API usage

The module is exported through `src/main/recipes/index.ts`.

```ts
import { parseRecipeYaml, validateRecipe, recipeContentHash, createRecipeCatalog } from './index'
```

A typical integration should follow this order:

```ts
const recipe = parseRecipeYaml(yamlText)
const issues = validateRecipe(recipe)

if (issues.length > 0) {
  throw new Error('Recipe validation failed')
}

const contentHash = recipeContentHash(recipe)

const catalog = createRecipeCatalog()
catalog.register({
  recipe,
  contentHash,
  source: 'project'
})
```

This is an illustrative contract-level flow. It does not imply that a runtime executor exists. Callers should preserve and report parser errors and validation issues rather than swallowing them.

## 11. Security and authority boundaries

The most important architectural rule in R0 is:

> A Recipe describes intended work. It does not grant authority to perform that work.

| Manifest field | What it declares                  | What it does not grant                                   |
| -------------- | --------------------------------- | -------------------------------------------------------- |
| `agentRef`     | Intended agent identity           | Agent availability, tool access, or execution permission |
| `authorityRef` | Intended approval authority       | User identity, approval, or authorization                |
| `sourceRef`    | Intended event/source identity    | Subscription or access to the source                     |
| `inputs`       | Data expected by the Recipe       | Access to private data                                   |
| `outputs`      | Data the Recipe intends to expose | Proof that an artifact exists                            |
| `contentHash`  | Identity of canonical content     | Trust, signature, or permission                          |

Before any future execution capability is added, the system must separately define:

1. who may submit or select a Recipe;
2. which agent references may be resolved;
3. which tools and resources each step may access;
4. how human approvals are authenticated and recorded;
5. how Policy Engine decisions are applied at execution time;
6. how secrets and sensitive inputs are handled;
7. how side effects are logged, retried, and reconciled;
8. how cancellation, timeout, and failure are represented.

Validation must never be treated as authorization.

## 12. Testing and verification

The contract test suite is located at `src/main/recipes/recipe-contract.test.ts`. It covers valid and invalid Recipe structures; unsupported node types and fields; duplicate node IDs; malformed ports and invalid references; missing outputs and forward references; literal and reference type mismatches; parallel branch and repeat scope rules; repeat stop-condition references; cyclic or reused node structures; Recipe-level output bindings; malformed YAML and duplicate YAML keys; JSON Schema compilation and pilot fixture validation; canonical hashing; and catalog registration and immutability.

### 12.1 Recommended local verification

Run the focused contract tests:

```bash
pnpm exec vitest run --config config/vitest.config.ts src/main/recipes/recipe-contract.test.ts
```

Then run the repository's relevant typecheck and lint commands, using the scripts defined by the current repository package configuration.

### 12.2 Verification status

The implementation should not be considered accepted solely because files have been committed. A later source review found that the prior contract file had a malformed `walkValues` section and duplicated trailing code; this was restored, the duplicate tail removed, and regression tests were added for the node and nested-value traversal budgets. The validator now stops tree traversal at 50 nodes and nested-value traversal at 1,000 values. To satisfy the repository's max-lines lint rule, the contract was later split into `recipe-schema.ts` (types, limits, shared helpers), `recipe-scope.ts` (reference/scope/value passes), and `recipe-contract.ts` (root traversal, YAML parsing, canonical hashing, public re-exports); all existing import paths keep working. Verified locally against the current branch head (2026-12-09): the focused suite passes 22/22 (`recipe-contract.test.ts` 17, `recipe-runner.test.ts` 5, including AJV execution of both pilot manifests), `pnpm run typecheck:node` exits 0, and oxlint reports 0 findings for `src/main/recipes/` and `src/main/runtime/orchestration/recipes/`. The repository-wide `pnpm run lint` still reports branch-wide pre-existing findings outside the recipe subsystem and was not run clean; PR-description workflow run #47 previously ended with a failed Performance-section job but exposed no job steps, no runner identity, and no retrievable logs, so the failure is inconclusive and CI has not been re-run. Before R0 acceptance, obtain a fresh CI run and re-run `pnpm exec vitest run --config config/vitest.config.ts src/main/recipes/recipe-contract.test.ts`, `pnpm run typecheck:node`, and `pnpm run lint` against the accepted head.

R2.0 addendum (2026-12-09, runner integration per `docs/superpowers/specs/2026-12-09-bot-group-recipe-integration-design.md`): the R0 contract files are unchanged apart from additive exports (`bundled-recipe-catalog.ts`, generated manifests map) and the app-startup warm registration. The runner lives in `src/main/recipes-runner/` behind `orca recipe …` (list/run/charter/status/resume) with a kit shim `recipe-run`. Verified locally on `features/embedded-recipe-r0` head `b2b62d598b8`: focused suites 71/71 (`src/main/recipes` 22, `src/main/recipes-runner` 46, `src/cli/recipes` 3 — the last an end-to-end smoke with fake kit bins over a real sqlite file), full `pnpm tc` exits 0, `pnpm verify:recipes` exits 0, kit `kit-verify-manifest.mjs` 31 asserts pass (after fixing its `computeKitHash` import, broken at baseline), and the kit shim test passes. Live pilot (2026-12-12): `run-pilot-012` completed end-to-end in room `vinext` — both steps dispatched through real orchestration workers (`ctx_f128914a0e98`, `ctx_addd6346c308`), the `approve-plan` human gate resolved live by the owner via `team-orch gate-resolve`, final output posted to the room. The pilot surfaced 10 findings (identity/fencing semantics, `--spec` vs `--task`, `path:` worktree selectors, partial unique index on `events.event_id`, dispatch-state settle detection); 9 are fixed on this branch, #10 (empty step-output extraction from `agent list`) is queued for R2.1. Pre-existing branch failures unrelated to this work remain: `src/cli/arguments/args.test.ts` (1 mcp-exec case) and `src/cli/specs/bot-command-drift.test.ts` (bot-preamble flag drift) fail identically with these changes stashed; a live room pilot with real bots has not been run and is owner-gated per design §10.4.

## 13. Known limitations and design risks

1. **No runtime semantics yet.** The contract defines structure but does not prove that future execution behavior is correct.
2. **References are symbolic.** Agent, authority, and source identifiers are not resolved against live registries.
3. **Static types are intentionally small.** The current type system does not express rich domain schemas or validate semantic payload constraints.
4. **Catalog is ephemeral.** Entries are held in memory and are not durable across process restarts.
5. **Hash is not provenance.** A content hash detects content identity; it does not establish who authored or approved the content.
6. **Parallel/repeat behavior needs runtime design.** Static scope checks are present, but scheduling, failure propagation, cancellation, retries, and state persistence remain unspecified.
7. **Schema and TypeScript validator must stay aligned.** Changes to Recipe v1 must update both representations and their tests.

## 14. R0 acceptance checklist

R0 should be accepted only when all of the following are true:

- [ ] Recipe v1 contract and JSON Schema describe the same supported fields.
- [ ] Both pilot YAML manifests parse and validate successfully.
- [ ] Invalid and ambiguous manifests fail closed.
- [ ] Reference resolution, forward-reference rejection, and scope rules are covered by tests.
- [ ] Canonical hashing is deterministic and tested.
- [ ] Catalog rejects invalid content, hash mismatches, and duplicate IDs.
- [ ] Registered snapshots cannot be mutated by the original caller.
- [x] Focused Vitest suite passes on the latest branch head.
- [x] Relevant TypeScript checks pass.
- [x] Relevant lint checks pass.
- [ ] CI is green or every remaining failure is understood and explicitly accepted.
- [ ] No execution, authorization, or side-effect capability has been accidentally introduced into R0.

## 15. Recommended roadmap after R0

The following stages are proposals for sequencing future work. They do not expand the current R0 scope.

### R0.2 — Verification and integration hardening

- Run the focused tests on the latest branch head.
- Resolve typecheck and lint findings.
- Confirm the JSON Schema and TypeScript validator remain aligned.
- Review the existing CI Performance-section failure and obtain a fresh CI result.

### R0.3 — Acceptance and contract freeze

- Complete the acceptance checklist.
- Record the accepted Recipe v1 contract.
- Define how future schema versions will be introduced without silently changing v1 semantics.

### R1 — Dry-run and shadow evaluation

Design a non-side-effecting evaluation layer that can explain the planned node order, data dependencies, and unresolved references without dispatching agents or mutating external state.

### R2 — Controlled execution

Only after separate approval, design execution around explicit authorization, Policy Engine integration, run persistence, audit events, bounded retries, cancellation, and side-effect controls.

## 16. Architecture decisions to preserve

1. **Decision A remains locked:** use the Embedded Recipe System architecture.
2. **R0 remains declarative:** no interpreter or executor is included.
3. **Validation and authorization remain separate:** a valid Recipe is not an authorized Recipe.
4. **Unknown structures fail closed:** adding a node type or field requires an intentional contract and schema change.
5. **Versioning is explicit:** do not silently reinterpret existing `schemaVersion: 1` manifests.
6. **Execution is deferred:** do not add Worker dispatch, Ticket mutation, external integrations, CLI, or UI as incidental R0 changes.

---

**Document intent:** This file is the detailed architectural reference for the current Embedded Recipe System R0 implementation. The module README remains the short developer entry point; this document records the design rationale, contract boundaries, safety constraints, verification requirements, and future sequencing.
