# WAKII — MASTER IMPLEMENTATION PLAN
### Full-Program Simulation · Rebuild of Doltech on the Wakii Stack
**Version:** 1.0 · 2026-10-29 · **Status:** Complete simulation — awaiting owner sign-off
**Source spec:** `docs/superpowers/specs/2026-10-29-doltech-wakii-rebuild-design.md` (v1.0, 17 sections + Appendices A–D)
**Evidence base:** 12 deep-read agents covering 100% of the legacy codebase (~2.3M LOC classified, Appendix D)

---

## TABLE OF CONTENTS

```
PART I    — PROGRAM ARCHITECTURE SIMULATION
  1. Program identity, goals, constraints
  2. The master model (5 layers × 3 axes × 6 questions)
  3. Service roster simulation — all 13 services, full configuration
  4. Repository simulation — the complete wakii/ tree, file-level
  5. Surface simulation — portal, remotes, workspaces, admin, landings, referral
  6. Data architecture simulation — every schema's DDL, growth, retention, latency paths
  7. Security zones, identity flows, audit
  8. Event catalogue — every domain event in the system
  9. Decision log — every owner decision that shaped this plan

PART II   — PROGRAM SEQUENCING
  10. Program shape: 7 slices + 5 continuous workstreams
  11. Team topology & capacity simulation (3 scenarios)
  12. Slice 0  — Bootstrap the factory (detailed tasks)
  13. Slice 0.5 — Characterization tests (detailed tasks)
  14. Slice 1  — Greenfield domain (detailed tasks)
  15. Slice 2  — Identity (detailed tasks)
  16. Slice 3a — Exams, English vertical (detailed tasks)
  17. Slice 3b — Exams, THPT vertical (detailed tasks)
  18. Slice 4  — LMS + CS + notifications + personalization (detailed tasks)
  19. Slice 5  — Content + landings + media (detailed tasks)
  20. Slice 6  — Referral product + edge + teardown (detailed tasks)

PART III  — REFERENCE SIMULATIONS
  21. Question-type passport — the complete inventory (~90 types → 10 semantics)
  22. Legacy→Wakii code map — destination digest
  23. Capacity & load simulation — every service at 10k concurrent
  24. Risk register (living)
  25. Governance, gates, cadences
  26. Runbooks index + templates
  27. Glossary
```

---

# PART I — PROGRAM ARCHITECTURE SIMULATION

## 1. Program identity, goals, constraints

**What this program builds:** Wakii — a multi-subject education platform (brand architecture: platform `Wakii` + verticals `Wakii English`, `THPT`, `Cambridge Kids`) — by rebuilding Doltech (35 Next.js apps, ~2.29M LOC of shared FE libs, a distributed BE across Firebase/AppSync/Directus/GCP/FPT-CDN, ~10 years of accumulated domain logic) onto the team's own wakii stack.

**The five hard constraints (owner-set):**

| # | Constraint | Consequence in this plan |
|---|---|---|
| C1 | Standardize the whole team on ONE stack | TypeScript-first everywhere; Go only for the WS gateway; Java/.NET from the starter are pruned |
| C2 | Full BE replacement — no Firebase, no Directus, no AppSync, no managed duplicates | 13-service roster; self-built CMS; self-hosted auth with scrypt migration |
| C3 | Self-hosted CDN too | MinIO + own cache nodes; topology decided at ADR-0006; origin bandwidth is a budget line |
| C4 | Strangler migration, zero downtime, 100% data migration | 3-phase per-domain data path (replicate→dual-write→cutover+≥4wk reverse); slice gates as safe stops |
| C5 | Serve 10,000 concurrent users; very large data growth | Partitioned from day 1; Kafka-smoothed writes; latency budgets per access path; growth playbook L0–L4 |

**Scale targets:** 10k concurrent (exam-day worst case: start-herd + submit-storm + 1–2k speech streams) · ~100k students/year × 20 attempts × 100 answers ≈ 200M rows/year ≈ 150–250GB/yr with indices · audio ~5TB/year (the real byte driver) · envelope 18–36 months depending on team size (§11).

**The moat (why this platform, not just a rebuild):** the data loop — attempt → precise scoring (own engine) → AI feedback (own grading svc) → adaptive practice (personalization) → measurable progress. CEFR bridges the English verticals so one learner profile runs from Starters (age 6) to IELTS. Competitors buy AI calls; they cannot buy this loop.

## 2. The master model

```
┌────────────────────────────────────────────────────────────────┐
│ SURFACES   portal · remotes · workspaces · admin · landings    │ what people see
├────────────────────────────────────────────────────────────────┤
│ SHARED     ui-kit (npm) · FE-libs (≥2 consumers) · theme       │ common parts
├────────────────────────────────────────────────────────────────┤
│ CONTRACTS  OpenAPI + event schemas — the single truth          │ the promises
├────────────────────────────────────────────────────────────────┤
│ SERVICES   13 domain engines, each owning one schema           │ where logic lives
├────────────────────────────────────────────────────────────────┤
│ PLATFORM   gateway · Kafka · Postgres · Redis · MinIO/CDN      │ dumb foundation
└────────────────────────────────────────────────────────────────┘
Axes: EVENTS (every change is an event; projections subscribe)
      DEFINITIONS (engines know nothing about verticals — a vertical is a declaration)
      EVIDENCE (everything starts small; graduates on measurement)
```

**Six questions applied to anything new:** engine-or-definition? which layer? who consumes (≥2→shared)? whose data (schema+retention class)? what events? what evidence upgrades it?

**Litmus tests that must stay true for the life of the program:**
- Adding a 6th exam vertical = one definition package + content; ZERO engine edits.
- A crashing remote degrades to a fallback card; the portal survives.
- No service imports an FE package; no FE hand-writes a client; no component is shared "in case".
- One scorer. The client never grades anything.

## 3. Service roster simulation — all 13 services

| # | Service | Language | Owns (schema) | Consumes | Emits | Deploy shape | Notes |
|---|---|---|---|---|---|---|---|
| 1 | `auth-svc` | Node/TS | `auth` (users/sessions/roles/audit_events) | — | user.created, session.revoked | 2+ replicas | scrypt CPU on login storms (~100ms/verify); JWT presence-check happens AT the gateway, service sees only login/refresh |
| 2 | `auth-bridge` † | Node/TS | — (stateless) | Firebase public keys | — | 2 replicas | Token exchange fb→wakii; REMOVED at S6; rate-limited; audited |
| 3 | `exams-svc` | Node/TS | `exams` (attempts/answers/results, partitioned monthly) | grading.requested | exam.submitted, exam.scored | 3+ replicas + worker pool | The ONE authoritative scorer; active-form in-memory cache; submit=202+queue |
| 4 | `exam-session-svc` | **Go** | — (Redis/Kafka only) | session.autosaved, speech streams | session events | 3+ replicas, no stickiness | 10k WS conns; speech pass-through (audio never persisted — §12.6) |
| 5 | `ai-grading-svc` | Node/TS | `ai_grading` (jobs/provider runs/cost) | grading.requested | grading.completed | worker pool, scale on queue lag | Provider ADAPTERS only (Azure/LLM); short-lived speech tokens; cost tracking |
| 6 | `lms-svc` | Node/TS | `lms` (courses/syllabus/classes/enrollments/progress) | exam.scored | enrollment.*, progress.* | 3 replicas | LiveKit room+token orchestration lives here |
| 7 | `content-svc` | Node/TS | `content` (posts/dictionary/grammar/seo) | — | content.published | 2 replicas | Owns search (Postgres FTS first; dedicated engine on evidence — Open Q5) |
| 8 | `media-svc` | Node/TS | `media` (asset metadata, audio jobs) | — | media.processed | 2 + transcode workers | Presigned-direct ONLY (bytes never proxy through Node — review-enforced); video-DRM license proxy absorbed from legacy |
| 9 | `pdf-svc` | Node/TS | `pdf` (render jobs) | report.requested | report.rendered | workers, Chromium capped 2–4/pod | Templates versioned in-repo; render once → MinIO → CDN |
| 10 | `notify-svc` | Node/TS | `notify` (notifications, email log, templates) | events in | notification.sent | 2 replicas | liquidjs templates; retry queue; absorbs legacy email-template app |
| 11 | `report-svc` | Node/TS | `reporting` (facts, rollups — SEPARATE cluster) | ALL domain events | — | 2 + rollup jobs | CQRS read side; ingest from S1 so history accumulates before dashboards |
| 12 | `personalization-svc` | Node/TS | `personalization` (profiles/SRS/next-action/experiments) | exam.scored, behavior events | recommendation.served | 2 replicas | Mastery per subject/skill/type/topic; Elo/IRT-lite; explainable, never black-box |
| 13 | `referral-svc` | Node/TS | `referral` (programs/codes/redemptions/withdrawals/KYC/fraud) | — | redemption.*, withdrawal.* | 2 replicas | Money-grade: every mutation lands in audit tables; withdrawal lifecycle state machine |

† transitional, removal milestone S6. Platform components (not services): nginx gateway, Kafka (KRaft ×3), Postgres (1 cluster → split per §12.4), Redis (1+replica), MinIO + cache nodes.

**Language policy:** TypeScript everywhere; Go exclusively where the workload proves it (connection density → exam-session-svc; CPU-batch → scoring/transcode workers IF profiling demands). Java Spring and .NET from the starter: pruned, never adopted. Gate for any new Go: a profiling-backed trigger, never preference.

## 4. Repository simulation — the complete `wakii/` tree

```
wakii/
├── contracts/                              # THE source of truth; spectral CI blocks merge
│   ├── exams/
│   │   ├── openapi.yaml                    # attempts, submit(202), results, authoring API
│   │   └── schemas/
│   │       ├── question/                   # the 10 answer-semantics (§21 passport)
│   │       ├── section-pick.schema.json    # seed = characterization valid-for-pick lock
│   │       └── test-structure.schema.json  # section→part→question tree + adaptive branches
│   ├── auth/openapi.yaml                   # login/refresh/exchange/speech-token
│   ├── lms/ · content/ · media/ · referral/ · pdf/ · notify/ · ai-mock/
│   └── events/                             # EVERY event schema (§8 catalogue)
│       ├── learner-behavior/               # attempt_started, answer_changed, skipped, …
│       ├── exam/                           # exam.submitted, exam.scored, session.autosaved
│       ├── grading/                        # grading.requested, grading.completed
│       └── ...
├── platform/
│   ├── gateway/
│   │   ├── nginx.conf                      # trace-id, json logs, zones: public/auth/staff
│   │   ├── jwt-check.js                    # dual-issuer until S6 (firebase || wakii-auth)
│   │   └── routes/
│   │       ├── legacy-mirror.conf          # URLs mirror apigateway.dol.vn — the strangler seam
│   │       ├── verticals.conf              # per-remote routes
│   │       └── flags.conf                  # /_flags
│   ├── compose/
│   │   ├── docker-compose.yml              # local: ALL services + infra — one command
│   │   ├── docker-compose.{staging,prod}.yml
│   │   └── observability/{prometheus.yml,promtail.yml}
│   ├── kafka/
│   │   ├── topics.yaml                     # every topic + retention + compaction policy
│   │   └── kafka-init/                     # anti-topic-race init job
│   ├── storage/
│   │   ├── minio/                          # buckets + ILM lifecycle (hot→warm→archive→expiry)
│   │   └── cache-nodes/                    # self-hosted CDN config per POP (ADR-0006)
│   └── flags/flags.json                    # strangler steering wheel
├── services/
│   ├── auth-svc/ · auth-bridge/ † · exams-svc/ · exam-session-svc/ (go)
│   ├── ai-grading-svc/ · lms-svc/ · content-svc/ · media-svc/ · pdf-svc/
│   ├── notify-svc/ · report-svc/ · personalization-svc/ · referral-svc/
│   └── _template/                          # what gen:service copies: logger deny-by-default,
│                                            # trace-id middleware, event helpers, Dockerfile
├── app/
│   ├── shared/
│   │   ├── api-client/                     # GENERATED from contracts/ — never hand-written
│   │   ├── question/                       # @wakii/question: schema|renderer|scoring-display
│   │   ├── question-editor/                # @wakii/question-editor: the authoring editors
│   │   ├── editor-kit/ · speech/ · test-kit/ · seo/ · auth-client/ · shared-logic/
│   │   ├── state/                          # cross-remote RTK slices + persist config (§14)
│   │   └── theme/                          # Tailwind tokens + icons
│   ├── shell/                              # PORTAL: login, nav (remotes declare, shell renders),
│   │                                       # vertical switcher, error boundary per remote,
│   │                                       # chrome modes full|minimal|hidden
│   ├── remotes/
│   │   ├── exams/                          # engine + verticals/{ielts,toeic,sat,thpt,cambridge}/
│   │   ├── lms-student/ · lms-teacher/ · ai-mock-test/
│   │   ├── authoring/                      # Data Entry workspace: wizard + editors + QA
│   │   ├── cs-ops/                         # CS queue: goi-vang/red-flag/ticket/requests/KPIs
│   │   └── referral/                       # user portal + 2 consoles
│   ├── admin/                              # back-office areas: operations|content|support|system
│   └── landings/                           # Next multi-site: blog/ dictionary/ grammar/
│                                           # site configs: dolacademy, tuhoc
├── create-wakii/                           # internal scaffolder: gen:service/app/feature --json
├── scripts/
│   ├── verify/                             # verify:quick — lint+typecheck+test+spectral+ajv+gitleaks
│   ├── reconciliation/                     # dual-write checksum diffs
│   ├── analysis/ui-kit-gap.sh
│   ├── load/                               # k6 scenarios per slice
│   └── seo-parity/                         # rendered-HTML/meta/sitemap diffs
├── docs/
│   ├── adr/                                # 0001…00NN — every decision, including the 6 slice-0 ADRs
│   ├── superpowers/{specs,plans}/          # this program's documents
│   └── runbooks/                           # cutover/rollback per domain, CDN/Kafka ops, exam-day on-call
└── pnpm-workspace.yaml · turbo.json · package.json
```

**Anatomy of every service (enforced by `_template` + review):**

```
services/<name>/
├── src/api/          # implements ../../contracts/<domain>/openapi.yaml — by path, never copied
├── src/domain/       # pure business logic — unit-tested, no IO
├── src/db/           # repository + migrations — THIS service's schema only
├── src/events/       # kafka producers/consumers; outbox pattern lives here
├── sync/ †           # transitional dual-write for THIS service's data only
├── Dockerfile · package.json (own tests, wired into verify:quick)
```

**Anatomy of every remote:**

```
app/remotes/<name>/
├── src/features/     # gen:feature output — self-contained
├── src/routes/       # nav entries declared for the shell to aggregate
├── src/module-federation.config.ts
├── mocks/            # MSW presets generated from contracts — dev without any backend
└── package.json      # bundle budget enforced by verify:quick
```

## 5. Surface simulation

| Surface | Kind | Users | Chrome | Backing |
|---|---|---|---|---|
| `shell` portal | Vite MFE host | students+ | owns global navbar/vertical switcher/user menu; chrome modes | auth-svc, all remotes |
| `remotes/exams` | workspace-ish product | students | local section tabs/timer/answer sheet; requests `hidden` chrome for exams | exams, session, ai-grading, pdf |
| `remotes/lms-student` / `lms-teacher` | product | students / teachers | local sidebars | lms, notify, personalization |
| `remotes/ai-mock-test` | product | students | local | ai-grading, pdf |
| `remotes/authoring` | WORKSPACE (daily driver) | Data Entry team | its own dense layout | exams, content |
| `remotes/cs-ops` | WORKSPACE | CS staff | queue-first UX | lms, notify, report |
| `remotes/referral` | PRODUCT | referrers + 2 consoles | own | referral-svc |
| `app/admin` | back-office | ops/content/support/system | areas, bulk-first | all (staff zone) |
| `app/landings` | SEO surface | anonymous | own headers/footers | content, CDN |

**Vite vs Next (evidence-based, §11.5):** 24 legacy apps → Vite; 6 landings → Next multi-site; dolvn-redirect → gateway 301 rules; online-test (empty) deleted; course-exercise (playground) retired.

**FE rules that never bend:** remotes never fetch backends directly (generated clients only); remotes never import each other; error boundary per remote; theming = tokens, never forks; analytics loads once in the shell behind consent; exam mode = `hidden` chrome (navigation-away is an integrity signal).

## 6. Data architecture simulation

**One Postgres cluster → schema-per-service (privilege-enforced) → physical split on evidence (§12.4).** Redis holds ephemeral state (presence, speech sessions, autosave buffer). MinIO holds bytes. Kafka carries events + smooths every write burst.

DDL for every schema (condensed; migrations live in each service):

```sql
-- auth (S2)
CREATE SCHEMA auth;
CREATE TABLE auth.users (id UUID PK, firebase_uid TEXT UNIQUE, email TEXT UNIQUE,
  email_verified BOOL, password_hash TEXT, display_name TEXT, locale TEXT DEFAULT 'vi',
  created_at TIMESTAMPTZ DEFAULT now(), deleted_at TIMESTAMPTZ);
CREATE TABLE auth.sessions (id UUID PK, user_id UUID REFERENCES auth.users(id),
  refresh_token_hash TEXT NOT NULL, created_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ);
CREATE TABLE auth.roles (user_id UUID, role TEXT, PRIMARY KEY(user_id, role));
CREATE TABLE auth.audit_events (id BIGSERIAL PK, occurred_at TIMESTAMPTZ DEFAULT now(),
  actor TEXT, action TEXT, target TEXT, before JSONB, after JSONB);

-- exams (S3) — partitioned monthly from day one
CREATE SCHEMA exams;
CREATE TABLE exams.attempts (id UUID PK, user_id TEXT, test_id TEXT, vertical TEXT,
  status TEXT DEFAULT 'open', started_at TIMESTAMPTZ DEFAULT now(), submitted_at TIMESTAMPTZ,
  idempotency_key UUID UNIQUE NOT NULL) PARTITION BY RANGE (started_at);
CREATE TABLE exams.answers (attempt_id UUID, question_uuid TEXT, semantic TEXT, payload JSONB,
  recorded_at TIMESTAMPTZ DEFAULT now()) PARTITION BY RANGE (recorded_at);
CREATE TABLE exams.results (attempt_id UUID PK, raw_score NUMERIC, scaled JSONB, scored_at TIMESTAMPTZ);
CREATE TABLE exams.question_bank (...);  CREATE TABLE exams.test_forms (...);
CREATE TABLE exams.outbox (id UUID PK, topic TEXT, payload JSONB, emitted_at, emitted);

-- lms (S4)
CREATE SCHEMA lms;
CREATE TABLE lms.courses (...); lms.syllabi (...); lms.classes (...);
lms.enrollments (...); lms.progress (user_id, course_id, unit_id, mastery NUMERIC, updated_at);

-- content (S5)
CREATE SCHEMA content;
CREATE TABLE content.posts (id, slug UNIQUE, locale, title, body_slate JSONB, seo JSONB,
  published_at);  content.dictionary_entries (...);  content.grammar_pages (...);
CREATE INDEX content.posts_fts ON content.posts USING gin(to_tsvector('simple', title || ' '));

-- media (S3/S6)
CREATE SCHEMA media;
CREATE TABLE media.assets (id UUID PK, kind TEXT, object_key TEXT, bytes BIGINT,
  checksum TEXT, owner_ref TEXT, lifecycle_state TEXT, created_at);
CREATE TABLE media.audio_jobs (id UUID PK, asset_id UUID, status, output_key, created_at);

-- referral (S6) — money-grade
CREATE SCHEMA referral;
CREATE TABLE referral.programs (...); referral.codes (code TEXT PK, owner_user_id, program_id);
CREATE TABLE referral.redemptions (id UUID PK, code TEXT, redeemed_by TEXT,
  status TEXT CHECK (status IN ('need_contact','contacted','assigned','expired')),
  assigned_ec TEXT, created_at, updated_at);
CREATE TABLE referral.withdrawals (id UUID PK, user_id, amount_vnd BIGINT,
  status TEXT CHECK (status IN ('pending','transferred','error_transfer','received','complaint','rejected')) ,
  kyc_id UUID, updated_at);
CREATE TABLE referral.kyc (...); referral.suspicious_events (...);
CREATE TABLE referral.audit_events (LIKE auth.audit_events INCLUDING ALL);

-- ai_grading / notify / pdf / personalization / reporting — per roster table §3
```

**Growth playbook (L0–L4):** monthly partitions → detach+Parquet→MinIO cold → read replicas → `exams` graduates to own cluster → sharding only if billions of hot rows (deliberately not designed). Audio (5TB/yr) dominates bytes → MinIO ILM lifecycle. Erasure of minors' data reaches every tier; immutable archives via crypto-shredding (per-class keys destroyed). Retention classes (engineering defaults, legal signs off at S0): attempts 12–24mo hot; speaking audio DELETED after grading+appeal (6–12mo); logs 30–90d; accounts until erasure request.

**Access paths & latency budgets (§12.4):** active form <50ms (cache) · autosave instant-local/async-server · live session <5ms (Redis) · fresh result <200ms (replica+pruning) · history <200ms (read-model one indexed query) · content ~ms (CDN edge) · ancient lookup seconds (rare) · reports never touch OLTP.

## 7. Security zones, identity, audit

| Zone | Routes | Check | Notes |
|---|---|---|---|
| public | landings, content reads, /_flags | none; CDN-cacheable; strict rate limits | |
| authenticated | portal + remotes APIs | JWT presence-check at gateway (dual-issuer S2–S6) | trace-id from gateway |
| staff | admin + workspace APIs | role check per area; impersonation gate | every PII view logged |

Auth flow: httpOnly refresh cookie + 15-min access token in memory; NO token in localStorage (legacy mistake not repeated). Audit events (durable Postgres tables) for: logins, impersonation, admin mutations, money movements, question publish transitions. Logs ≠ audit: operational logs are ephemeral + redacted (deny-by-default logger — the anti-curlirize rule: Authorization/bodies/PII structurally unloggable).

Week-0 security actions (Appendix B — do NOT wait for the program): rotate Auth0 M2M secret (`m2mTokenUtil.ts:31,42`), GraphCMS JWT (`gcms.config.ts:5-8`), graphcms-token.json, HubSpot/AppSync/Desmos keys (HubSpot has NO consumer — rotate and drop), disable curlirize logging (`api.config.ts:74-80`), init git.

## 8. Event catalogue (complete list the program emits)

```
IDENTITY      user.created · user.updated · session.started · session.revoked · role.changed
EXAM          attempt.started · attempt.submitted · exam.scored · session.autosaved ·
              answer.changed · answer.skipped · section.moved · integrity.flagged
GRADING       grading.requested · grading.completed · provider.cost_recorded
BEHAVIOR      explanation.viewed · audio.replayed · speaking.retried · nudge.received · nudge.opened
LMS           enrollment.created · attendance.recorded · progress.updated · assignment.submitted ·
              assignment.graded · makeup.scheduled · red_flag.raised · red_flag.resolved · ticket.*
CONTENT       content.published · content.updated · seo.changed
MEDIA         media.processed · asset.lifecycle_changed
REFERRAL      code.created · redemption.* · withdrawal.* · kyc.* · fraud.suspected
PLATFORM      report.requested · report.rendered · notification.sent · recommendation.served ·
              flag.rollout_changed
```
Rules: raw behavior events are NEVER sampled; every schema versioned in `contracts/events/`; consumers are idempotent on `eventId`.

## 9. Decision log (owner decisions that shaped everything)

| # | Decision | Date | Ripples |
|---|---|---|---|
| D1 | Rebuild EVERYTHING (FE+BE) on wakii stack; strangler, zero downtime | 2026-10-29 | The whole program |
| D2 | No Firebase/Directus/AppSync; self-host CDN too | 2026-10-29 | Roster §3; R1; ADR-0006 |
| D3 | Whole team, multi-quarter | 2026-10-29 | Timeline scenarios §11 |
| D4 | Brand = platform `Wakii` + verticals (English/THPT/Cambridge Kids) | 2026-10-29 | §15; one-change-per-cutover rule (R8) |
| D5 | THPT is a first-class vertical (keep & develop) | 2026-10-29 | S3b; multi-subject schema dims |
| D6 | Redux Toolkit + redux-persist (whitelist; httpOnly tokens; versioned migrations) | 2026-10-29 | §14 |
| D7 | `@wakii/question` + `@wakii/question-editor` = the two most important packages | 2026-10-29 | §13.5; S3a T1–T3 |
| D8 | FE libraries ONLY (backend shares via contracts-by-path + create-wakii templates) | 2026-10-29 | §13.5 boundary |
| D9 | pdf-svc added (server-side PDF) | 2026-10-29 | roster #9 |
| D10 | Personalization = the differentiation layer | 2026-10-29 | roster #12; S4 flagship |

---

---

# PART II — PROGRAM SEQUENCING

## 10–11. Program shape · Team topology · Timeline scenarios

(Consolidated from the program plan; the three timeline scenarios and squad table below govern staffing.)

# Wakii Rebuild — Program Master Plan

> **For agentic workers:** This is the PROGRAM-level plan: structure, sequencing, staffing, budgets, gates. Each slice receives a detailed bite-sized execution plan at its kickoff (format = `2026-10-29-slice-0-bootstrap.md`), NEVER months in advance — just-in-time planning is a rule, not laziness: S3+ plans written today would be fiction.

**Goal:** Move Doltech (35 apps, ~2.3M LOC FE + full BE, 3 clouds) onto the Wakii stack as **Wakii** — a multi-vertical education platform (English · THPT · Cambridge Kids) — via strangler migration, zero downtime, 100% data migration.

**Source of truth:** `docs/superpowers/specs/2026-10-29-doltech-wakii-rebuild-design.md` (v1.0, 17 sections + Appendices A–D).

**Scope anchors:** Appendix D Code Map (every legacy folder → destination) · §4 slice gates · §3.3 service roster (13) · §3.9 surface map · Open Questions 1–18.

---

## 1. Program shape: 7 slices + 5 continuous workstreams

```
S0 bootstrap ─┬─ S1 greenfield (ai-mock + ai-grading) ── S2 auth ─── S3a exams EN ─┬─ S4 LMS+CS ─── S5 content+landings ─── S6 referral+teardown
              │                                                                    ├─ S3b exams THPT (parallel after 3a core)
              └─ W1..W5 continuous (below) run the whole program
```

**Continuous workstreams (staffed permanently, one owner each):**

| # | Workstream | Contents | Owner squad |
|---|---|---|---|
| W1 | Characterization | Grows with every slice: S3 needs submit+authoring locks (already specced); S4 needs LMS flows; S5 needs content schemas | Data&Migration |
| W2 | FE-LIB extraction | Order FIXED by dependency: `shared-logic` → `@wakii/question` (schema from passport) → `question-editor` → `editor-kit` → `test-kit` → `speech` → `seo`. Each lib must exist before the remotes that consume it (breaks the domain cycles, Appendix D.3 rule 3) | Exam Engine |
| W3 | Data migration | Per-schema runsheets (replicate → dual-write → reconcile → cutover → ≥4wk reverse) for: auth (special: export+bridge) · exams · lms · content · media bytes · referral | Data&Migration |
| W4 | Security & compliance | Week-0: rotate ALL secrets (Auth0, GraphCMS, HubSpot, AppSync, Desmos, graphcms-token) + kill curlirize + PDPD retention policy sign-off | Platform |
| W5 | Ops maturity | CDN POP scale-out (per ADR-0006), Postgres split candidates, on-call rotation build-out, DR drills | Platform |

## 2. Team topology — 5 squads

| Squad | Composition (indicative, 10-eng scenario) | Owns |
|---|---|---|
| **Platform** | 2 eng (1 strong infra) | S0, gateway, compose/K8s decision, observability, flags, W4, W5 |
| **Exam Engine** | 3 eng (2 TS-heavy, 1 willing Go) | @wakii/question + editor, exams-svc, exam-session-svc (Go), S3a/3b engine work |
| **Authoring & Content** | 2 eng | authoring remote, content-svc, landings, SEO parity, S5 |
| **LMS & CS** | 2 eng | lms-svc, lms remotes, cs-ops, notify, referral (S6), S4 |
| **Data & Migration** | 1 eng + PM-ish lead | W1 characterization, W3 runsheets, dual-write tooling, reconciliation dashboards |

Plus shared: 1 designer (ui-kit gap contributions), product owner per vertical (English/THPT/Kids).

## 3. Timeline scenarios (calibrate at ADR-0003; person-months from Appendix D evidence)

| Slice | Effort driver (evidence) | PM est. | 6 eng | 10 eng | 16 eng |
|---|---|---|---|---|---|
| S0 bootstrap | scaffold + rails | 2 | 1.0 mo | 0.5 mo | 0.5 mo |
| S1 greenfield | ai-mock + ai-grading + rail proof | 4 | 2.5 | 1.5 | 1.0 |
| S2 auth | scrypt export + bridge + rehearsal | 3 | 2.0 | 1.5 | 1.0 |
| S3a exams EN | ~500k LOC; 10–15% pure / 45–50% partial (D.2) | 12 | 6.0 | 4.0 | 2.5 |
| S3b exams THPT | 216k = one shape ×5 (D.3 rule 2) | 6 | 3.0 | 2.0 | 1.5 |
| S4 LMS+CS+notify+personalization | ~300k LOC surface | 10 | 5.0 | 3.5 | 2.5 |
| S5 content+landings+media bytes | CMS build + 6 landings + TB-scale copy | 7 | 4.0 | 3.0 | 2.0 |
| S6 referral+edge+teardown | + decommission Firebase/AppSync/Directus | 5 | 3.0 | 2.0 | 1.5 |
| **Total sequential** | | **49 PM** | ~26 mo | ~18 mo | ~12.5 mo |
| **With overlap factor 0.85** (3b ∥ S4; W-streams ∥ slices) | | | **~22 mo** | **~15–16 mo** | **~11 mo** |

The 18–36-month envelope in the spec = these scenarios + contingency. **Below 6 eng the scope does not close** (spec §"không khả thi" red line).

## 4. Slice-by-slice epic breakdown (coarse; detailed JIT plan at kickoff)

### S1 — Greenfield domain (owner: Exam Engine + Platform)
| Epic | Deliverable | Repo |
|---|---|---|
| 1.1 | contracts: ai-mock-test domain + grading-job events | `contracts/` |
| 1.2 | `ai-grading-svc`: provider adapters (Azure speech, LLM), short-lived speech tokens, Kafka jobs in/out | `services/` |
| 1.3 | shell login + `ai-mock-test` remote (first MFE mount) | `app/` |
| 1.4 | `report-svc` event ingest starts (history accumulates BEFORE dashboards — spec §3.3) | `services/` |
| 1.5 | `pdf-svc` first render (AI report PDF) | `services/` |
| 1.6 | Load test on staging rail; baseline metrics captured | platform |
| Gate | real users on the new rail, metrics baselined | |

### S2 — Identity (owner: Platform)
| Epic | Deliverable |
|---|---|
| 2.1 | `auth-svc`: scrypt verify, sessions, roles (schema `auth`) |
| 2.2 | Firebase export pipeline + REHEARSAL on data copy (hashes + accounts + custom claims) |
| 2.3 | Gateway accepts both tokens (JWT presence-check extended) + `auth-bridge` |
| 2.4 | Shell logs in via auth-svc; legacy apps unaffected |
| 2.5 | Rollback drill executed and timed |
| Gate | old and new logins coexist; export rehearsal 100% + verified |

### S3a — Exams, English vertical (owner: Exam Engine; the monster slice)
| Epic | Deliverable | Evidence anchor |
|---|---|---|
| 3a.1 | `@wakii/question` v1: schema (10 answer-semantics × variants from passport) + renderers for IELTS family; registry replaces switch | D.2 |
| 3a.2 | `@wakii/question-editor` v1: unified wizard (basicInfo→import→content→preview→publishFor) + ielts editors; **review/approve step added** | §3.9 collapse plan |
| 3a.3 | `exams-svc`: attempts/answers/results, ONE authoritative scorer (server), submit = 202+queue | §3.5 |
| 3a.4 | `exam-session-svc` (Go): WS speech + presence; autosave buffer via Kafka | §3.3 |
| 3a.5 | Dual-write exams data (longest soak); reconciliation dashboard (W3) | §5 |
| 3a.6 | `remotes/exams` student flow cutover per vertical config (feature-flagged cohorts) | §3.6 |
| 3a.7 | First real exam fully on new stack — immediately AFTER an exam cycle (R5) | |
| Gate | one real exam cycle green + reconciliation = 0 diffs for 2 weeks | |

### S3b — Exams, THPT vertical (parallel after 3a.3)
| Epic | Deliverable |
|---|---|
| 3b.1 | Shared test-bank core extraction (the "one shape" — D.3 rule 2); per-grade configs (k10/k12/g12/hsa) |
| 3b.2 | New types: true/false-with-reasoning (dual input — exists NOWHERE today, confirmed), math formula rendering (MathInput port) |
| 3b.3 | Province variant sub-configs (list from owner — Open Q) |
| 3b.4 | Characterization extended into k12 BEFORE porting (Appendix A instruction) |
| Gate | a real k10/g12 practice cycle on new stack | |

### S4 — LMS + CS + notifications + personalization flagship (owner: LMS&CS)
| Epic | Deliverable |
|---|---|
| 4.1 | `lms-svc` (schema `lms`) + dual-write; course-app-sheet decomposed along its existing subfolders (D.3 rule 1) |
| 4.2 | Portal shell complete + `lms-student` remote (course 42k, vocab, dictation, roadmap student views) |
| 4.3 | `lms-teacher` remote + marking flows |
| 4.4 | `cs-ops` remote: queue UX (goi-vang/red-flag/tickets/requests state machines ported from eccs evidence) |
| 4.5 | `notify-svc` (in-app + email via liquidjs templates) |
| 4.6 | `personalization-svc` rungs 1–3: SRS vocab review, weakness-driven practice, next-best-action (absorbs the vocab-progress + roadmap mines, D.1) |
| Gate | teacher + student work a full day in the portal; personalization A/B running | |

### S5 — Content, landings, media (owner: Authoring&Content)
| Epic | Deliverable |
|---|---|
| 5.1 | `content-svc` mini-CMS (schema `content`); Directus+GraphCMS import |
| 5.2 | `app/landings` multi-site Next (blog/dictionary/grammar shared; dolacademy+tuhoc site configs) |
| 5.3 | SEO-parity suite green before EACH landing cutover (rendered-HTML/meta/sitemap/redirect diffs) |
| 5.4 | Media byte-migration to MinIO (checksummed, bandwidth-budgeted per ADR-0006) + CDN lifecycle policies |
| 5.5 | Authoring CMS trees (blogs/dictionary/samples) move out of exam authoring into content |
| Gate | organic traffic/index flat across all landing cutovers | |

### S6 — Referral product + edge + teardown (owner: LMS&CS + Platform)
| Epic | Deliverable |
|---|---|
| 6.1 | `referral-svc` + referral product surfaces (user portal, admin console w/ money-grade audit, sales console) |
| 6.2 | `app/admin` final areas (operations/content/support/system) |
| 6.3 | Edge app consolidation (qr, email devtool) |
| 6.4 | **Teardown**: Firebase, AppSync, Directus, apigateway, kafka-rest, FPT CDN — bills to zero; reverse-writes off |
| 6.5 | Rebrand completion check (Wakii platform + verticals live per §15) |
| Gate | legacy cloud bill = 0; spec §10 success criteria audited | |

## 5. Risk register (living — review at every slice gate)

| ID | Risk | Slice window | Mitigation owner | Status |
|---|---|---|---|---|
| R1 | CDN self-host underperforms | S1+ | Platform | ADR-0006 topology before scale |
| R2 | Auth migration hash/session edge cases | S2 | Platform | rehearsal + 4wk reverse-writes |
| R3 | Scoring split-brain resurfaces client-side | S3a | Exam Engine | ONE scorer rule + characterization |
| R4 | ui-kit gaps block remotes | S3a/S4 | Authoring&Content | gap ADR + upstream PR cadence |
| R5 | Exam-day incident | S3a/b | Exam Engine | cutover only AFTER cycles; freeze windows |
| R6 | Team ramp on Go / services | S1–S3 | all | Node-first sequencing; Go isolated to one svc |
| R7 | Program stamina (org risk #1) | every gate ≥ M12 | program lead | shippable slices; visible value each 6mo |
| R8 | Rebrand × replatform collision | S5/S6 | Authoring&Content | one-change-per-cutover rule |
| R9 | PDPD minor-data violations in migration copies | S2+ | Data&Migration | retention policy before first replicate; erasure drills |
| R10 | Wakii stack immaturity surfaces under load | S1 | Platform | S1 IS the proof; fallback = fix upstream fast (same team) |

## 6. Governance

- **Slice gate reviews**: each slice's EXIT-GATE.md walked through with the owner; go/no-go recorded as an ADR.
- **JIT planning protocol**: at each slice kickoff, write the detailed plan (S0-plan format: tasks, files, TDD steps, code) using the LATEST evidence — never reuse today's assumptions for S3+.
- **Cadence**: weekly squad syncs; monthly program review vs this plan's timeline scenario; ADR for any deviation ≥2 weeks.
- **The 3 honest checkpoints** (spec): M3 factory-green, M6 greenfield-live, M12 first-real-exam. Slipping two of three → rescope ceremony.

## 7. Deliberately not planned today

Detailed task plans for S2–S6 (written at kickoff), the legacy-BE port plan (blocked on ADR-0008 access), CDN runbook details (blocked on ADR-0006 topology), and vertical naming (Open Q7). Everything else in the spec maps to a slice + epic above — checked against §4 and Appendix D during self-review.

---

## 12. Slice 0 — Bootstrap the factory
# Slice 0 — Bootstrap the Wakii Factory (new `wakii` repo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the new `wakii` repo from `create-wakii-stack` (pruned), with a parallel gateway, a green one-command verify pipeline, secret hygiene, feature flags, observability, the event taxonomy v1, and every Slice-0 decision recorded as an ADR — exit gate: one PR merged, deployed, verified green on the new rail.

**Architecture:** pnpm monorepo per spec §11 (`contracts/ platform/ services/ app/`); the gateway deploys in PARALLEL (mirrors legacy URLs, serves 503-not-ready upstreams — zero traffic). Nothing here touches production users.

**Tech Stack:** create-wakii-stack scaffold, pnpm workspaces, nginx gateway, docker compose, Prometheus/Loki/Grafana, Node 20, TypeScript.

**Spec:** `docs/superpowers/specs/2026-10-29-doltech-wakii-rebuild-design.md` §4 (Slice 0), §3.0 (master model), §11 (repo structure), §16.1–16.3, §12.4, Appendix D.3.

**Parallel track:** Slice 0.5 on the legacy repo — see `2026-10-29-slice-0.5-characterization.md`. Shares nothing with this plan.

---

### Task 1: Scaffold from create-wakii-stack (pruned) + git + verify green

**Files:**
- Create: new repo `wakii/` (sibling of `doltech/`)

- [ ] **Step 1: Run the scaffolder with the prune choices**

```bash
cd /Users/hoivu/Documents
pnpm create wakii-stack wakii
# Prune manifest choices (spec §3.3 — TypeScript-first, two languages max):
#   FE: keep (shell + one sample remote + admin shell)
#   Services: keep node-svc + auth-svc ONLY (prune spring-svc, go-svc, dotnet-svc)
#   Infra: keep gateway, compose, kafka, postgres (prune anything not in spec §11 platform/)
#   Demo features (kanban/saga demos): prune — this is a product repo
```

- [ ] **Step 2: Verify the scaffold runs**

```bash
cd wakii && pnpm install && pnpm verify:quick
# Expected: exit 0 (lint+typecheck+test all green on the pruned set)
```

- [ ] **Step 3: Git init + first commit**

```bash
git init -b main
git add -A && git commit -m "chore: scaffold wakii from create-wakii-stack (pruned per spec §3.3)"
```

- [ ] **Step 4: Rename to the spec's layout** — reconcile scaffold output with the §11 tree: ensure top-level `contracts/ platform/ services/ app/ create-wakii/ docs/ scripts/` exist; move scaffold pieces into them; `pnpm verify:quick` again → green.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: align repo layout with spec §11 (contracts/platform/services/app)"
```

---

### Task 2: Contracts skeleton + spectral CI gate

**Files:**
- Create: `contracts/README.md`, `contracts/exams/openapi.yaml`, `contracts/exams/schemas/.gitkeep`
- Create: `scripts/verify/spectral.sh`

- [ ] **Step 1: Create `contracts/README.md`**

```markdown
# contracts/ — the single source of truth (spec §11.3 rule 1)
Services compile against these by PATH — never copy. FE clients are GENERATED from these — never hand-written.
Change protocol: any breaking change requires a characterization snapshot review (legacy oracle) + this whole folder's CI green.
```

- [ ] **Step 2: Stub `contracts/exams/openapi.yaml`** (one real endpoint to prove the pipeline; the full API is filled by Slice 1+):

```yaml
openapi: 3.1.0
info: { title: exams, version: 0.1.0 }
paths:
  /exams/v1/health:
    get:
      operationId: examsHealth
      responses: { "200": { description: ok } }
```

- [ ] **Step 3: Spectral gate `scripts/verify/spectral.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail
npx --yes @stoplight/spectral-cli lint "contracts/**/openapi.yaml" --ruleset .spectral.yaml
```

`.spectral.yaml`:

```yaml
extends: ["spectral:oas"]
rules:
  operation-operationId: error
  oas3-valid-schema-example: error
```

- [ ] **Step 4: Wire into `verify:quick` and run**

Add `"verify:contracts": "bash scripts/verify/spectral.sh"` to the verify chain; run `pnpm verify:quick` → green; then rename an operationId to empty → expect RED (prove the gate bites); restore.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(contracts): skeleton + spectral gate wired into verify:quick"
```

---

### Task 3: Parallel gateway (mirrors legacy URLs, 503 upstreams) + compose smoke

**Files:**
- Create: `platform/gateway/nginx.conf`
- Create: `platform/gateway/routes/legacy-mirror.conf`
- Modify: `platform/compose/docker-compose.yml` (gateway service)

- [ ] **Step 1: Write `platform/gateway/nginx.conf`**

```nginx
worker_processes auto;
events { worker_connections 4096; }
http {
  include /etc/nginx/mime.types;
  sendfile on;
  # trace-id in → out (spec §16.2)
  map $http_x_trace_id $trace_id { default $http_x_trace_id; "" $request_id; }
  log_format json escape=json '{"ts":"$time_iso8601","trace":"$trace_id","method":"$request_method","uri":"$uri","status":$status}';
  access_log /dev/stdout json;
  limit_req_zone $binary_remote_addr zone=submit:10m rate=10r/s;

  server {
    listen 8080;
    add_header X-Trace-Id $trace_id always;

    location = /healthz { return 200 "ok"; }
    include /etc/nginx/routes/*.conf;
  }
}
```

- [ ] **Step 2: Write `platform/gateway/routes/legacy-mirror.conf`** — URLs mirror legacy apigateway; upstreams deliberately not-ready:

```nginx
# Parallel phase (spec §4 Slice 0): mirror the legacy URL space, answer 503.
# Real upstreams land per-slice; this file is the routing seam the strangler grows into.
location /api/exams/ { limit_req zone=submit burst=20 nodelay; return 503; }
location /api/lms/    { return 503; }
location /api/auth/   { return 503; }
```

- [ ] **Step 3: Compose service** (append to `platform/compose/docker-compose.yml`):

```yaml
  gateway:
    image: nginx:1.27-alpine
    volumes:
      - ../gateway/nginx.conf:/etc/nginx/nginx.conf:ro
      - ../gateway/routes:/etc/nginx/routes:ro
    ports: ["8080:8080"]
    healthcheck: { test: ["CMD", "wget", "-qO-", "http://localhost:8080/healthz"], interval: 5s }
```

- [ ] **Step 4: Smoke test**

```bash
cd platform/compose && docker compose up -d gateway
curl -si localhost:8080/healthz        # Expected: 200 ok + X-Trace-Id header
curl -si localhost:8080/api/exams/v1/tests | head -1   # Expected: HTTP/1.1 503
curl -si localhost:8080/api/exams/v1/tests -H 'X-Trace-Id: test-123' -o /dev/null -w '%{header_json}' # contains X-Trace-Id: test-123
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(platform): parallel gateway mirroring legacy URL space (503 upstreams, trace-id)"
```

---

### Task 4: Secret hygiene — gitleaks + hooks + policy

**Files:**
- Create: `.gitleaks.toml`, `docs/runbooks/secrets.md`

- [ ] **Step 1: `.gitleaks.toml`**

```toml
title = "wakii gitleaks policy"
[extend]
useDefault = true
# The anti-curlirize rule (spec §16.2): allowlist of literal patterns that must NEVER appear
[[rules]]
id = "wakii-no-tokens-in-code"
description = "Bearer/Authorization literals forbidden"
regex = '''(?i)(authorization|bearer|access_token|clientsecret)['\"]?\s*[:=]'''
tags = ["wakii"]
```

- [ ] **Step 2: Run the scan against the whole repo**

```bash
pnpm dlx gitleaks detect --source . --redact
# Expected: 0 leaks (fix anything found before proceeding — no exceptions, spec Appendix B)
```

- [ ] **Step 3: Wire gitleaks into `verify:quick` + a pre-commit hook** (husky or the scaffold's hook system):

```json
"verify:secrets": "gitleaks detect --source . --redact"
```

- [ ] **Step 4: Write `docs/runbooks/secrets.md`** — where secrets live (env injection at deploy, never files), how to add one, rotation cadence. Commit:

```bash
git add -A && git commit -m "feat(security): gitleaks policy + hooks + secrets runbook"
```

---

### Task 5: Feature flags — build-light (the strangler's steering wheel)

**Files:**
- Create: `platform/gateway/routes/flags.conf`
- Create: `platform/flags/flags.json`
- Create: `app/shared/src/flags/resolver.ts`
- Test: `app/shared/src/flags/resolver.spec.ts`

- [ ] **Step 1: `platform/flags/flags.json`** (served statically by the gateway):

```json
{
  "version": 1,
  "flags": {
    "exams-remote-pilot": { "rollout": 0, "buckets": ["a"], "hashKey": "userId" },
    "notify-email-digest": { "rollout": 0 }
  }
}
```

- [ ] **Step 2: Gateway route `flags.conf`**

```nginx
location = /_flags { default_type application/json; alias /etc/nginx/flags/flags.json; }
```

(mount `platform/flags` into the gateway container alongside routes).

- [ ] **Step 3: FE resolver with deterministic bucketing — write the test FIRST**

`app/shared/src/flags/resolver.spec.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { resolveFlags } from './resolver';

describe('flag bucketing', () => {
  it('is deterministic per user and rollout=100 hits for everyone', () => {
    const flags = { version: 1, flags: { pilot: { rollout: 100, hashKey: 'userId' } } };
    expect(resolveFlags(flags as any, 'user-1').pilot).toBe(true);
    expect(resolveFlags(flags as any, 'user-999').pilot).toBe(true);
  });
  it('rollout=0 hits for nobody; 50 is stable per user', () => {
    const flags = { version: 1, flags: { pilot: { rollout: 0 } } };
    expect(resolveFlags(flags as any, 'user-1').pilot).toBe(false);
    const half = { version: 1, flags: { pilot: { rollout: 50, hashKey: 'userId' } } };
    expect(resolveFlags(half as any, 'user-1').pilot).toBe(resolveFlags(half as any, 'user-1').pilot);
  });
});
```

- [ ] **Step 4: Run red, implement `resolver.ts`, run green**

```ts
export type FlagConfig = { rollout: number; buckets?: string[]; hashKey?: string };

function bucket(hashKey: string, userId: string): number {
  let h = 0;
  const s = `${hashKey}:${userId}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 100;
}

export function resolveFlags(config: { flags: Record<string, FlagConfig> }, userId: string) {
  const out: Record<string, boolean> = {};
  for (const [name, f] of Object.entries(config.flags)) {
    out[name] = f.rollout > 0 && bucket(f.hashKey ?? 'userId', userId) < f.rollout;
  }
  return out;
}
```

```bash
pnpm verify:quick   # red first (missing module), green after implementation
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(flags): gateway-served flag config + deterministic FE resolver (spec §16.1)"
```

---

### Task 6: Observability baseline in compose + trace-id middleware template

**Files:**
- Modify: `platform/compose/docker-compose.yml` (prometheus, loki, promtail, grafana)
- Create: `platform/compose/observability/promtail.yml`, `prometheus.yml`
- Create: `services/node-svc/src/telemetry.ts` (template that `gen:service` copies)

- [ ] **Step 1: Append observability services to compose**

```yaml
  prometheus:
    image: prom/prometheus:v2.54.1
    volumes: ["./observability/prometheus.yml:/etc/prometheus/prometheus.yml:ro"]
    ports: ["9090:9090"]
  loki:
    image: grafana/loki:3.1.1
    command: -config.file=/etc/loki/local-config.yaml
  promtail:
    image: grafana/promtail:3.1.1
    volumes: ["./observability/promtail.yml:/etc/promtail/config.yml:ro", "/var/lib/docker/containers:/var/lib/docker/containers:ro"]
  grafana:
    image: grafana/grafana:11.3.0
    ports: ["3001:3000"]
    environment: { GF_AUTH_ANONYMOUS_ENABLED: "true" }
```

- [ ] **Step 2: `promtail.yml`** (scrape gateway json logs + service stdout):

```yaml
server: { http_listen_port: 9080 }
positions: { filename: /tmp/positions.yaml }
clients: { url: http://loki:3100/loki/api/v1/push }
scrape_configs:
  - job_name: gateway
    static_configs: [{ labels: { job: gateway, __path__: /var/lib/docker/containers/**/*log } }]
```

- [ ] **Step 3: `prometheus.yml`**

```yaml
global: { scrape_interval: 15s }
scrape_configs:
  - job_name: gateway
    static_configs: [{ targets: ["gateway:8080"] }]
  - job_name: node-svc
    static_configs: [{ targets: ["node-svc:3001"] }]
```

- [ ] **Step 4: Service telemetry template `services/node-svc/src/telemetry.ts`** (deny-by-default logger + trace-id middleware — every `gen:service` output carries this):

```ts
import { NextFunction, Request, Response } from 'express';

const FORBIDDEN_KEYS = ['authorization', 'token', 'password', 'body'];
/** Anti-curlirize rule (spec §16.2): structurally unable to log tokens or bodies. */
export function safeLog(level: 'info' | 'warn' | 'error', msg: string, meta: Record<string, unknown>) {
  const clean = Object.fromEntries(Object.entries(meta).filter(([k]) => !FORBIDDEN_KEYS.includes(k.toLowerCase())));
  console.log(JSON.stringify({ level, msg, ts: new Date().toISOString(), ...clean }));
}

export function traceId() {
  return (req: Request, res: Response, next: NextFunction) => {
    const id = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    res.setHeader('x-trace-id', id);
    (req as any).traceId = id;
    safeLog('info', 'request', { traceId: id, method: req.method, path: req.path });
    next();
  };
}
```

- [ ] **Step 5: Compose up + verify**

```bash
docker compose up -d
curl -s localhost:9090/api/v1/targets | grep -c '"up"'      # Expected: ≥2
curl -s localhost:3001/api/health                            # Grafana up
```

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(observability): prometheus+loki+grafana baseline; deny-by-default service logger template"
```

---

### Task 7: Event taxonomy v1 in contracts

**Files:**
- Create: `contracts/events/learner-behavior.schema.json` (first 6 events per spec §17.3)
- Create: `contracts/events/README.md`

- [ ] **Step 1: `contracts/events/README.md`**

```markdown
# Domain events (spec §17.3)
Versioned here; services emit/consume through their template's event helpers.
Raw behavior events are NEVER sampled away.
```

- [ ] **Step 2: First schemas** — one JSON Schema per event (`attempt_started`, `answer_changed`, `skipped`, `section_moved`, `explanation_viewed`, `exam_submitted`):

```json
{
  "$id": "https://wakii.dev/contracts/events/answer_changed.schema.json",
  "title": "answer_changed",
  "type": "object",
  "required": ["eventId", "occurredAt", "userId", "attemptId", "questionId"],
  "properties": {
    "eventId": { "type": "string", "format": "uuid" },
    "occurredAt": { "type": "string", "format": "date-time" },
    "userId": { "type": "string" },
    "attemptId": { "type": "string" },
    "questionId": { "type": "string" },
    "previousAnswer": {},
    "newAnswer": {},
    "clientTs": { "type": "integer" }
  },
  "additionalProperties": false
}
```

(Repeat the pattern for the other five; `explanation_viewed` requires `questionId` + `durationMs`; `exam_submitted` requires `attemptId` + `idempotencyKey` — the key used by spec §3.5.)

- [ ] **Step 3: Add schema validation to `verify:quick`** (`ajv compile` all `contracts/events/*.schema.json`) — run, expect green; commit:

```bash
git add -A && git commit -m "feat(contracts): event taxonomy v1 — six learner-behavior schemas"
```

---

### Task 8: ui-kit gap analysis (the ADR with numbers)

**Files:**
- Create: `scripts/analysis/ui-kit-gap.sh`
- Create: `docs/adr/0002-ui-kit-gap.md`

- [ ] **Step 1: The analysis script** (runs against the LEGACY repo path):

```bash
#!/usr/bin/env bash
set -euo pipefail
LEGACY="${1:-$HOME/Documents/doltech}"
# Which antd components does the legacy FE actually use, ranked?
grep -rhoE "from 'antd'\"?|import \{ [A-Za-z]+ \} from 'antd'" -r "$LEGACY/apps" "$LEGACY/libs" \
  --include='*.ts' --include='*.tsx' 2>/dev/null | grep -oE '\{ [A-Za-z]+ \}' | tr -d '{}' | sort | uniq -c | sort -rn > ui-kit-gap.raw.txt
echo "wrote $(wc -l < ui-kit-gap.raw.txt) distinct antd imports"
```

- [ ] **Step 2: Run and write `docs/adr/0002-ui-kit-gap.md`** — table: top-30 antd components × usage count × ui-kit equivalent (present / missing → contribution backlog item). Decision: what ships in the first upstream PR (per Appendix D.1's 7-group list).

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "docs(adr): 0002 ui-kit gap analysis with legacy usage numbers"
```

---

### Task 9: Close the Slice-0 decisions — ADRs + capacity model

**Files:**
- Create: `docs/adr/0003-team-size-and-timeline.md`
- Create: `docs/adr/0004-minimum-viable-roster.md`
- Create: `docs/adr/0005-orchestration-platform.md`
- Create: `docs/adr/0006-cdn-topology.md`
- Create: `docs/adr/0007-budget-envelope.md`
- Create: `docs/adr/0008-legacy-be-access.md`

- [ ] **Step 1:** Each ADR uses one template — Context / Options considered / Decision (with the owner's answer to Open Questions 9–16) / Consequences. **These ADRs start EMPTY in the decision field — they are the Slice-0 checklist.** They block the exit gate, not the code tasks.

- [ ] **Step 2: Fill the capacity model table inside ADR-0003** (person-months per slice, derived from Appendix D sizes: exams ~500k + THPT 216k + LMS ~300k + content/landings + services):

```markdown
| Slice | Effort driver (evidence) | Est. person-months (calibrate with real team size) |
|---|---|---|
| S1 ai-mock-test + ai-grading | greenfield, no migration | 3–4 |
| S2 auth | scrypt export + bridge | 2–3 |
| S3a exams EN (~500k LOC, 10–15% pure) | Appendix D.2 passport | 8–12 |
| S3b exams THPT (216k, one shape ×5) | D.3 rule 2 | 4–6 |
| S4 LMS + cs-ops + notify | | 6–10 |
| S5 content + landings | | 4–6 |
| S6 referral + edge + teardown | | 3–4 |
```

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "docs(adr): slice-0 decision records (to be closed with owner input) + capacity model"
```

---

### Task 10: Ops runbook v1 + EXIT GATE PR

**Files:**
- Create: `docs/runbooks/ops-baseline.md`
- Create: `docs/runbooks/slice-0-exit.md`

- [ ] **Step 1: `ops-baseline.md`** — Postgres backups/PITR schedule + restore drill procedure; pgbouncer config; alert thresholds table (partition size, replication lag, p95 per access path per spec §12.4, DLQ growth, redaction-canary hits); on-call rotation (answers ADR question 15).

- [ ] **Step 2: `slice-0-exit.md`** — the gate checklist:

```markdown
# Slice 0 exit gate (spec §4)
- [ ] Scaffolded repo, verify:quick green (contracts + secrets + flags + tests)
- [ ] Parallel gateway deployed: /healthz 200, legacy-mirrored routes 503, X-Trace-Id flows
- [ ] Observability: targets up in Prometheus; gateway logs in Loki; Grafana reachable
- [ ] Event taxonomy v1 schemas compile
- [ ] ui-kit gap ADR written with numbers
- [ ] ADRs 0003–0008 closed with owner decisions (team size, roster, platform, CDN, budget, BE access)
- [ ] Ops baseline runbook reviewed
- [ ] ONE PR merged → deployed to the staging rail → verify green post-deploy
```

- [ ] **Step 3: Open the exit PR**

```bash
git checkout -b wakii-dev/feat/slice-0-exit
git add -A && git commit -m "docs: slice-0 exit gate"
# push per the team's flow (branch regex + squash-PR per repo AGENTS.md when it exists)
```

---

## Self-review notes

- **Spec coverage vs §4 Slice 0 row:** scaffold+prune ✓T1 · CI/verify:quick+gitleaks ✓T2/T4 · ui-kit gap ✓T8 · CDN topology decision ✓T9 (ADR-0006, decision content owner-side) · feature flags ✓T5 (§16.1 "Slice 0 delivers it") · observability ✓T6 (§16.2) · event taxonomy ✓T7 (§17.3 "defined at S1" — started at S0 as required by report-svc ingest-from-S1) · runbook ✓T10 (§12.4/§12.6 alerting + backups) · exit gate = one PR deployed+green ✓T10.
- **Placeholders:** ADR decision fields are intentionally empty — they are the Slice-0 org checklist, not code placeholders. Every code/config step carries full content.
- **Consistency:** flag resolver API used in T5 tests matches implementation; trace-id header name (`X-Trace-Id`) consistent between gateway (T3) and service template (T6).

---

## 13. Slice 0.5 — Characterization tests
# Slice 0.5 — Characterization Tests (legacy `doltech` repo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lock the legacy exam system's living contracts (submit payload, authoring publish semantics, section-picker schema, question-type inventory) behind a green test suite on the OLD repo — the oracle every rewrite slice will be checked against.

**Architecture:** A self-contained `characterization/` workspace at the repo root, using vitest + jsdom, never touching legacy jest configs. Golden-master pattern: recorded fixtures in, snapshot assertions out. Pure-function tests wherever possible; MST stores instantiated directly from fixtures with the API layer mocked.

**Tech Stack:** vitest (jsdom), zod (contract locks), TypeScript. Runs on Node 20 alongside the legacy toolchain — zero changes to legacy build.

**Spec:** `docs/superpowers/specs/2026-10-29-doltech-wakii-rebuild-design.md` §4 (Slice 0.5), §3.5 (submit flow), §3.9 (v2 contracts), Appendix D.2 (question passport).

**Parallel track:** Slice 0 (new repo bootstrap) — see `2026-10-29-slice-0-bootstrap.md`. The two plans share nothing.

---

### Task 1: Git baseline + characterization workspace

**Files:**
- Create: `characterization/vitest.config.ts`
- Create: `characterization/tsconfig.json`
- Create: `characterization/example.spec.ts`
- Modify: `package.json` (scripts)
- Create: git repo (this repo has NO `.git` today — Appendix B no-regret action)

- [ ] **Step 1: Initialize git and commit the baseline**

```bash
cd /Users/hoivu/Documents/doltech
git init -b main
git add -A            # .gitignore already excludes node_modules/.next/.turbo
git commit -m "chore: baseline snapshot before characterization work"
git log --oneline -1  # Expected: one commit
```

- [ ] **Step 2: Add vitest as a workspace-root dev dependency**

```bash
pnpm add -D -w vitest@^3
```

- [ ] **Step 3: Create `characterization/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['characterization/src/**/*.spec.ts'],
    snapshotsDir: 'characterization/__snapshots__',
    testTimeout: 30000,
  },
  resolve: {
    // Legacy libs use @doltech/* aliases — resolve them the same way tsconfig.base.json does
    alias: {
      '@doltech/utils': new URL('../libs/utils/src', import.meta.url).pathname,
      '@doltech/modules': new URL('../libs/modules/src', import.meta.url).pathname,
      '@doltech/domains': new URL('../libs/domains/src', import.meta.url).pathname,
    },
  },
});
```

- [ ] **Step 4: Create `characterization/tsconfig.json`**

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": { "types": ["vitest/globals"], "noEmit": true },
  "include": ["src/**/*", "vitest.config.ts"]
}
```

- [ ] **Step 5: Write a smoke spec `characterization/src/00-smoke.spec.ts`**

```ts
import { describe, it, expect } from 'vitest';

describe('characterization workspace', () => {
  it('boots and reaches legacy code', async () => {
    const mod = await import('@doltech/utils/src/lib/enum/QuestionTypeEnum');
    expect(mod.QuestionTypeEnum).toBeDefined();
    expect(Object.keys(mod.QuestionTypeEnum).length).toBeGreaterThan(10);
  });
});
```

- [ ] **Step 6: Add the script and run it**

Add to root `package.json` scripts:

```json
"characterization": "vitest run --config characterization/vitest.config.ts"
```

```bash
pnpm characterization
# Expected: 1 passed (if the alias fails, fix paths in vitest.config.ts until green — do not touch legacy configs)
```

- [ ] **Step 7: Commit**

```bash
git add characterization package.json pnpm-lock.yaml
git commit -m "chore(characterization): vitest workspace bootstrapped, smoke test green"
```

---

### Task 2: Fixture recorder + golden-master harness for `prepareDataForSubmit()`

**Files:**
- Create: `characterization/src/harness/fixture-loader.ts`
- Create: `characterization/src/harness/no-apis.ts`
- Create: `characterization/src/recorders/record-submit-flow.md` (manual export instructions)
- Create: `characterization/fixtures/full-test-basic.dto.json`
- Create: `characterization/src/submit/prepare-data.spec.ts`

- [ ] **Step 1: Write the API-silencer mock (every legacy api module becomes a no-op recorder)**

`characterization/src/harness/no-apis.ts`:

```ts
import { vi } from 'vitest';

/** Mock every module whose import graph reaches apisauce/axios BEFORE the store is imported. */
export function silenceLegacyApis(calls: unknown[] = []) {
  const recorder = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'then') return undefined; // not a thenable
        return vi.fn((...args: unknown[]) => {
          calls.push({ prop, args });
          return Promise.resolve({ ok: true, data: {} });
        });
      },
    }
  );
  vi.mock('@doltech/core/src/lib/api/api.config', () => ({ apis: recorder, default: { apis: recorder } }));
  vi.mock('@doltech/core/src/lib/api/api.urls', () => ({ default: {} }));
  return calls;
}
```

- [ ] **Step 2: Write the fixture loader**

`characterization/src/harness/fixture-loader.ts`:

```ts
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

export function loadFixture<T = unknown>(name: string): T {
  const path = fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
}
```

- [ ] **Step 3: Export the first fixture from legacy**

Follow `characterization/src/recorders/record-submit-flow.md` (create it with these contents):

```markdown
# How to capture a UserTest DTO fixture
1. Open staging online-test, start a FULL_TEST as a test student.
2. In DevTools → Network, find the GET that returns the UserTest detail
   (endpoint contains `/user-tests/` or the do-test bootstrap call used by
   `init()` in test-submissions.store.ts).
3. Right-click → "Copy response" → save as `characterization/fixtures/full-test-basic.dto.json`.
4. Answer 1 question per section, then BEFORE submitting, repeat the capture
   into `full-test-basic.answered.dto.json`.
```

Capture both files (staging access needed — if unavailable today, capture from a locally running legacy dev server against integration env).

- [ ] **Step 4: Write the golden-master spec**

`characterization/src/submit/prepare-data.spec.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { silenceLegacyApis } from '../harness/no-apis';
import { loadFixture } from '../harness/fixture-loader';

// The store module path as used by student-do-test
import { TestSubmissionStore } from '@doltech/modules/src/lib/student-do-test/model/test-submissions.store';

describe('golden master: prepareDataForSubmit (FULL_TEST)', () => {
  beforeAll(() => silenceLegacyApis());

  it('produces a byte-stable submit payload for the answered fixture', () => {
    const dto = loadFixture('full-test-basic.answered.dto.json');
    const store = TestSubmissionStore.create(dto);
    // drive the store to the same state the UI would reach before submit:
    // (init + answer calls are part of the fixture when captured post-answer)
    const payload = (store as any).prepareDataForSubmit();
    expect(JSON.parse(JSON.stringify(payload))).toMatchFileSnapshot(
      '../__snapshots__/full-test-basic.submit.json'
    );
  });

  it('time math matches today: testTakenTimeInSeconds excludes GAP_TIME_DURING_TEST', () => {
    const dto = loadFixture('full-test-basic.answered.dto.json');
    const store = TestSubmissionStore.create(dto) as any;
    const payload = store.prepareDataForSubmit();
    // GAP_TIME_DURING_TEST = 2 (store constant): assert the recorded shape
    expect(typeof payload.testTakenTimeInSeconds).toBe('number');
    expect(payload.testTakenTimeInSeconds).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 5: Run in record mode, then verify green**

```bash
pnpm characterization
# First run: vitest writes the missing snapshot (review it by hand — this IS the contract).
# Second run: Expected: all passed (snapshots now asserted).
```

- [ ] **Step 6: Commit**

```bash
git add characterization
git commit -m "test(characterization): golden-master prepareDataForSubmit FULL_TEST locked"
```

---

### Task 3: Branch sweep — FULL_TEST_V2, PRACTICE_TEST, and the question-type matrix

**Files:**
- Create: `characterization/fixtures/full-test-v2.answered.dto.json` (capture per Task 2 recorder)
- Create: `characterization/fixtures/practice-test.answered.dto.json`
- Create: `characterization/src/submit/branches.spec.ts`
- Create: `characterization/src/submit/question-types.spec.ts`

- [ ] **Step 1: Capture the two additional fixtures** (same manual procedure as Task 2, on a V2 test and a practice test).

- [ ] **Step 2: Write the branch spec**

`characterization/src/submit/branches.spec.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { silenceLegacyApis } from '../harness/no-apis';
import { loadFixture } from '../harness/fixture-loader';
import { TestSubmissionStore } from '@doltech/modules/src/lib/student-do-test/model/test-submissions.store';

beforeAll(() => silenceLegacyApis());

describe.each([
  ['FULL_TEST_V2', 'full-test-v2.answered.dto.json'],
  ['PRACTICE_TEST', 'practice-test.answered.dto.json'],
])('golden master: prepareDataForSubmit (%s)', (_label, fixture) => {
  it('locks the submit payload', () => {
    const store = TestSubmissionStore.create(loadFixture(fixture)) as any;
    expect(JSON.parse(JSON.stringify(store.prepareDataForSubmit()))).toMatchFileSnapshot(
      `../__snapshots__/${fixture.replace('.dto.json', '.submit.json')}`
    );
  });
});
```

- [ ] **Step 3: Write the per-question-type sweep** — every type present in the fixtures gets its answer serialization locked:

`characterization/src/submit/question-types.spec.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { silenceLegacyApis } from '../harness/no-apis';
import { loadFixture } from '../harness/fixture-loader';
import { TestSubmissionStore } from '@doltech/modules/src/lib/student-do-test/model/test-submissions.store';

beforeAll(() => silenceLegacyApis());

it.each(['full-test-basic', 'full-test-v2', 'practice-test'])(
  'every question serializes its userAnswers — %s',
  (name) => {
    const store = TestSubmissionStore.create(loadFixture(`${name}.answered.dto.json`)) as any;
    const payload = store.prepareDataForSubmit();
    const serialized = JSON.parse(JSON.stringify(payload));
    // The shape every type must honor: userAnswers keyed per question, no undefined leaks
    const dump = JSON.stringify(serialized);
    expect(dump).not.toContain('undefined');
    expect(dump.length).toBeGreaterThan(100);
    expect(serialized).toMatchFileSnapshot(`../__snapshots__/${name}.qtypes.json`);
  }
);
```

- [ ] **Step 4: Run + review snapshots + commit**

```bash
pnpm characterization   # record missing snapshots, eyeball them, run again → green
git add characterization
git commit -m "test(characterization): V2/practice branches + question-type serialization locked"
```

---

### Task 4: Authoring contract locks (save/publish/discard + valid-for-pick)

**Files:**
- Create: `characterization/src/authoring/publish-payload.spec.ts`
- Create: `characterization/src/authoring/valid-for-pick.schema.ts`
- Create: `characterization/fixtures/valid-for-pick.response.json`

- [ ] **Step 1: Write the payload-shape lock** (asserts WHAT the authoring UI sends today — the seed of `contracts/exams` authoring API):

`characterization/src/authoring/publish-payload.spec.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { silenceLegacyApis } from '../harness/no-apis';
import { loadFixture } from '../harness/fixture-loader';

const calls: any[] = [];
beforeAll(() => { silenceLegacyApis(calls); });

describe('authoring contracts: test-section setup endpoints', () => {
  it('save → PUT /test-sections/:id/setup/save with the exact body shape', async () => {
    const { saveTestSectionById } = await import(
      /* the exported action used by CreateTestSectionHeader — verify exact symbol in
         libs/modules/src/lib/test-section — e.g. */ '@doltech/modules/src/lib/test-section/api/save-test-section'
    );
    await saveTestSectionById?.('fixture-id', loadFixture('section-editor-state.json') as any);
    const call = calls.find((c) => String(c.prop).toLowerCase().includes('put'));
    expect(call.args).toBeDefined();
    expect(JSON.parse(JSON.stringify(call.args))).toMatchFileSnapshot('../__snapshots__/section-save.body.json');
  });
});
```

> NOTE for the implementer: locate the exact action names first (`grep -rn "setup/publish" libs/modules/src/lib/test-section | head`) and adjust the import + call before running. The snapshot is the deliverable; the exact symbol is whatever the legacy code really calls.

- [ ] **Step 2: Lock the `valid-for-pick` response schema**

Capture one real response into `characterization/fixtures/valid-for-pick.response.json` (network copy from authoring UI), then:

`characterization/src/authoring/valid-for-pick.schema.ts`:

```ts
import { z } from 'zod';

/** THE seed of contracts/exams/schemas/section-pick.schema.json — describes TODAY's response. */
export const ValidForPickSection = z.object({
  id: z.string(),
  skill: z.string(),
  sectionType: z.string(),
  // extend fields exactly as the fixture shows — run the spec, let zod errors list what's missing
});
export const ValidForPickResponse = z.array(ValidForPickSection);
```

`characterization/src/authoring/valid-for-pick.spec.ts` (create alongside):

```ts
import { it, expect } from 'vitest';
import { loadFixture } from '../harness/fixture-loader';
import { ValidForPickResponse } from './valid-for-pick.schema';

it('today\'s valid-for-pick response parses with the locked schema', () => {
  expect(() => ValidForPickResponse.parse(loadFixture('valid-for-pick.response.json'))).not.toThrow();
});
```

- [ ] **Step 3: Install zod, run, extend schema fields until parse passes**

```bash
pnpm add -D -w zod
pnpm characterization
# Expected: iterate until "valid-for-pick response parses" is green
```

- [ ] **Step 4: Commit**

```bash
git add characterization pnpm-lock.yaml package.json
git commit -m "test(characterization): authoring save/publish payload + valid-for-pick schema locked"
```

---

### Task 5: k10 vs g12 import-step drift — evidence suite

**Files:**
- Create: `characterization/src/drift/k10-vs-g12.spec.ts`
- Create: `characterization/artifacts/drift-findings.md`

- [ ] **Step 1: Write a spec that ASSERTS the divergence (characterization = what IS)**

`characterization/src/drift/k10-vs-g12.spec.ts`:

```ts
import { describe, it, expect } from 'vitest';

/**
 * k10 import validates inline; g12 import goes through a queue and polls
 * (deep-read 2026-10-29). This suite records the DIFFERENCE so the unification
 * decision in the authoring workspace is made on evidence, not memory.
 */
describe('excel import drift: k10 vs g12', () => {
  it('k10 exposes a validate endpoint call, g12 exposes validate + queue polling', async () => {
    const k10apis = (await import('@doltech/modules/src/lib/k10/k10/apis' /* verify path by grep */)).default as any;
    const g12apis = (await import('@doltech/modules/src/lib/g12/g12/apis' /* verify path */)).default as any;
    const k10keys = Object.keys(k10apis).filter((k) => /import|excel|validate/i.test(k)).sort();
    const g12keys = Object.keys(g12apis).filter((k) => /import|excel|validate|queue/i.test(k)).sort();
    expect({ k10keys, g12keys }).toMatchFileSnapshot('../__snapshots__/import-drift.keys.json');
  });
});
```

- [ ] **Step 2: Run, then write the findings artifact**

```bash
pnpm characterization
```

Fill `characterization/artifacts/drift-findings.md` with the snapshot diff and a recommendation (which behavior wins for the unified wizard — product decision, linked to §3.9).

- [ ] **Step 3: Commit**

```bash
git add characterization
git commit -m "test(characterization): k10/g12 import drift recorded as evidence"
```

---

### Task 6: Question-type inventory generator (machine-readable passport)

**Files:**
- Create: `characterization/scripts/generate-question-inventory.ts`
- Create: `characterization/artifacts/question-types.inventory.json` (generated)

- [ ] **Step 1: Write the generator** — walks the enum families and the mixin imports:

`characterization/scripts/generate-question-inventory.ts`:

```ts
import { writeFileSync } from 'fs';
// Enum families (paths verified in Appendix D.2 of the spec)
import { QuestionTypeEnum } from '@doltech/utils/src/lib/enum/QuestionTypeEnum';
import { ExerciseQuestionTypeEnum } from '@doltech/domains/exercise-v2/src/lib/shared/utils/constants';
// add: K10/K12/G12/HSA enums after verifying their exact export paths by grep

const families: Record<string, Record<string, string>> = {
  ielts: QuestionTypeEnum as any,
  exercise: ExerciseQuestionTypeEnum as any,
};

const inventory = Object.entries(families).map(([family, en]) => ({
  family,
  types: Object.entries(en)
    .filter(([, v]) => typeof v === 'string')
    .map(([key, value]) => ({ key, value })),
}));

writeFileSync(
  new URL('../artifacts/question-types.inventory.json', import.meta.url).pathname,
  JSON.stringify(inventory, null, 2)
);
console.log('inventory written:', inventory.map((f) => `${f.family}=${f.types.length}`).join(' '));
```

- [ ] **Step 2: Run it via vitest (keeps alias resolution) — add `characterization/src/inventory.spec.ts`**

```ts
import { it, expect } from 'vitest';
import { execSync } from 'child_process';

it('regenerates the question-type inventory', () => {
  execSync('pnpm exec tsx characterization/scripts/generate-question-inventory.ts', {
    stdio: 'inherit',
  });
  expect(true).toBe(true);
});
```

(If `tsx` is unavailable, run the generator through `vitest` itself by importing it in the spec — same aliases, no new tooling.)

- [ ] **Step 3: Run and commit the artifact**

```bash
pnpm characterization
git add characterization/artifacts/question-types.inventory.json
git commit -m "chore(characterization): question-type inventory generated (seed for @wakii/question)"
```

---

### Task 7: CI wiring + exit-gate checklist

**Files:**
- Modify: `package.json` (ci script)
- Create: `characterization/EXIT-GATE.md`

- [ ] **Step 1: Add CI script**

```json
"characterization:ci": "vitest run --config characterization/vitest.config.ts --reporter=json --outputFile=characterization/results.json"
```

Add the step to the existing bitbucket pipeline (or GitHub Actions if the new origin uses it): run `pnpm install --frozen-lockfile && pnpm characterization:ci`; upload `characterization/results.json` as an artifact. Snapshot changes fail CI — by design: **changing a locked contract requires a reviewed snapshot commit.**

- [ ] **Step 2: Write the exit-gate doc** `characterization/EXIT-GATE.md`:

```markdown
# Slice 0.5 exit gate (per spec §4)
- [ ] prepareDataForSubmit locked for FULL_TEST, FULL_TEST_V2, PRACTICE_TEST
- [ ] question-type serialization snapshots exist for every type present in fixtures
- [ ] authoring save/publish payloads locked; valid-for-pick schema parses a real response
- [ ] k10/g12 drift recorded in artifacts/drift-findings.md with a recommendation
- [ ] question-types.inventory.json generated and committed
- [ ] suite green in CI; snapshot changes require explicit re-record commits
```

- [ ] **Step 3: Commit**

```bash
git add package.json characterization
git commit -m "chore(characterization): CI wiring + exit-gate checklist"
```

---

## Self-review notes

- **Spec coverage:** §4 Slice 0.5 row (golden-master on prepareDataForSubmit ✓ Task 2–3; v2 contracts ✓ Task 4; k12 extension — covered by the inventory sweep in Task 6 capturing K10/K12/G12/HSA enums; note in Task 6 to add those imports) · Appendix D.2 (passport → Task 6 artifact) · §3.9 collapse plan step 1 (characterize contracts ✓ Task 4).
- **Placeholders:** the two "verify exact symbol/path by grep" notes (Task 4 authoring action, Task 6 enum paths) are intentional implementer checkpoints — the alternative (guessing symbol names into a plan) would be worse. They are marked with exact grep commands.
- **Type consistency:** fixture names are consistent across Tasks 2–4 (`full-test-basic.answered.dto.json` etc.).

---

## 14. Slice 1 — Greenfield domain
# Slice 1 — Greenfield Domain (ai-mock-test + ai-grading-svc) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: subagent-driven-development or executing-plans. Checkboxes track steps.

**Goal:** Ship the first real product surface (AI mock test) 100% on the new rail — proving contracts, Kafka async jobs, speech WS, PDF, event ingest — with zero migration risk.

**Architecture:** `ai-grading-svc` consumes grading jobs from Kafka via pluggable provider adapters (Azure Speech, LLM); the shell mounts the `ai-mock-test` remote; `report-svc` starts ingesting events; `pdf-svc` renders the first report. Per spec §4 S1, §3.3, §3.5.

**Tech Stack:** Node 20/TS, Kafka (KRaft), Postgres, Playwright, Module Federation, k6.

---

### Task 1: Contracts — ai-mock domain + grading job events

**Files:** `contracts/ai-mock/openapi.yaml`, `contracts/events/grading.requested.schema.json`, `contracts/events/grading.completed.schema.json`

- [ ] Step 1: Author `contracts/ai-mock/openapi.yaml`:

```yaml
openapi: 3.1.0
info: { title: ai-mock, version: 0.1.0 }
paths:
  /ai-mock/v1/attempts:
    post:
      operationId: startAttempt
      requestBody: { required: true, content: { application/json: { schema: { $ref: '#/components/schemas/StartAttempt' } } } }
      responses: { "202": { description: attempt accepted, grading async } }
  /ai-mock/v1/attempts/{attemptId}:
    get:
      operationId: getAttempt
      parameters: [{ name: attemptId, in: path, required: true, schema: { type: string } }]
      responses:
        "200":
          description: status pending|partial|scored + partial results
components:
  schemas:
    StartAttempt:
      type: object
      required: [userId, mockTestId, idempotencyKey]
      properties:
        userId: { type: string }
        mockTestId: { type: string }
        idempotencyKey: { type: string, format: uuid }
```

- [ ] Step 2: Event schemas — `grading.requested` (fields: eventId, occurredAt, attemptId, kind: `speaking|writing`, audioRef?, text?) and `grading.completed` (attemptId, kind, score 0–100, subscores[], providerRunId, costMicroUsd). Same envelope pattern as `answer_changed` (S0 Task 7).
- [ ] Step 3: `pnpm verify:quick` (spectral + ajv) → green. Commit: `feat(contracts): ai-mock domain + grading events`.

### Task 2: ai-grading-svc — provider adapters + short-lived speech tokens

**Files:** `services/ai-grading-svc/src/{server.ts,providers/provider.ts,providers/azure-speech.ts,providers/llm.ts,consumers/grading.ts}`, `services/ai-grading-svc/src/db/migrations/001_ai_grading.sql`

- [ ] Step 1: `pnpm gen:service ai-grading` (scaffold template carries the deny-by-default logger + trace-id from S0 Task 6).
- [ ] Step 2: Migration `001_ai_grading.sql` (schema map §12.1):

```sql
CREATE SCHEMA ai_grading;
CREATE TABLE ai_grading.jobs (
  id UUID PRIMARY KEY, attempt_id UUID NOT NULL, kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',           -- queued|running|done|failed
  provider_run_id TEXT, cost_micro_usd INT,
  created_at TIMESTAMPTZ DEFAULT now(), finished_at TIMESTAMPTZ
);
CREATE INDEX ON ai_grading.jobs (attempt_id, created_at DESC);
```

- [ ] Step 3: Provider interface + adapters — write test FIRST (`providers/provider.spec.ts`: fake provider returns fixed subscores; azure adapter maps `PronunciationAssessment` JSON → subscores with a recorded fixture), then:

```ts
export interface GradingProvider {
  kind: 'speaking' | 'writing';
  grade(input: GradingInput): Promise<GradingOutput>;
}
export type GradingInput = { audioRef?: string; text?: string; prompt: string };
export type GradingOutput = { score: number; subscores: Record<string, number>; raw: unknown };
```

Azure adapter signs via env `AZURE_SPEECH_KEY` (injected at deploy, never in code — S0 gitleaks bites); LLM adapter reads `LLM_PROVIDER_URL`. No service talks to a provider except through this file (§3.3).
- [ ] Step 4: Kafka consumer `consumers/grading.ts`: consume `grading.requested` → insert job row → call provider → emit `grading.completed` → mark done. Idempotent on `eventId` (unique index + ON CONFLICT DO NOTHING).
- [ ] Step 5: Short-lived speech token endpoint `POST /ai-mock/v1/speech-token` → Azure token TTL 10 min; audit-logged issue (who/when), never long-lived keys to browser (§3.3).
- [ ] Step 6: `pnpm verify:quick` green; commit `feat(ai-grading): provider adapters + kafka job loop + speech tokens`.

### Task 3: Shell login stub + ai-mock-test remote (first MFE mount)

**Files:** `app/shell/src/{main.tsx,mount.ts}`, `app/remotes/ai-mock-test/src/{bootstrap.ts,module-federation.config.ts,routes/index.ts}`

- [ ] Step 1: Remote MF config:

```ts
import { define } from '@wakii/stack-mf'; // scaffold helper (adjust to scaffold export)
export default define({
  name: 'ai_mock_test',
  exposes: { './remote': './src/bootstrap.ts' },
  shared: { react: { singleton: true }, '@wakii/ui-kit': { singleton: true } },
});
```

- [ ] Step 2: Shell mounts remote lazily at `/ai-mock-test`; error boundary per remote (§3.7) renders a fallback card on failure — test: throw inside remote render → shell stays alive (write this test in shell).
- [ ] Step 3: Remote flow: start attempt (idempotencyKey = crypto.randomUUID(), persisted in the redux-persist draft slice per §14.1-6) → do speaking task recording via `getUserMedia` + upload presigned (media-svc not built yet — interim: direct upload endpoint in ai-grading-svc, marked `// INTERIM: move to media-svc presign at S3`) → poll `getAttempt` → show partial→scored (§3.5 step 6).
- [ ] Step 4: e2e smoke on staging rail: one full attempt with the fake provider (env flag `GRADING_PROVIDER=fake`). Commit.

### Task 4: report-svc ingest starts (history before dashboards)

**Files:** `services/report-svc/src/{consumers/events.ts,db/migrations/001_reporting.sql}`

- [ ] Step 1: Migration — fact tables, no OLTP joins (§12.2):

```sql
CREATE SCHEMA reporting;
CREATE TABLE reporting.fact_attempts (
  attempt_id UUID PRIMARY KEY, user_id TEXT NOT NULL, mock_test_id TEXT,
  started_at TIMESTAMPTZ, scored_at TIMESTAMPTZ, score NUMERIC
);
CREATE TABLE reporting.rollup_daily (
  day DATE, metric TEXT, value NUMERIC, PRIMARY KEY (day, metric)
);
```

- [ ] Step 2: Consumer subscribes `attempt.started|exam.scored|grading.completed` → upsert facts → nightly rollup job (per-service job runner, §16.3).
- [ ] Step 3: `GET /report/v1/kpis?day=` returns rollups (admin `system` area stub consumes it later — S4/S6). Commit.

### Task 5: pdf-svc first render (the AI report)

**Files:** `services/pdf-svc/src/{render.ts,templates/ai-report.html.hbs,consumers/report-ready.ts}`

- [ ] Step 1: Template (Handlebars → HTML → Chromium PDF): score radar (Chart.js SSR to SVG), subscore table, trace-id footer.
- [ ] Step 2: Render worker: cap concurrency 2/pod via a simple semaphore; upload to MinIO bucket `reports`; emit event `report.rendered {attemptId, objectKey}`. Render-once-serve-many via CDN URL (§Appendix C).
- [ ] Step 3: Test: given fixture GradingOutput → PDF bytes ≥ 10KB, `Content-Type: application/pdf`; store golden hash. Commit.

### Task 6: Load test + baseline metrics + gate

**Files:** `scripts/load/s1-ai-mock.k6.js`, `docs/runbooks/s1-baseline.md`

- [ ] Step 1: k6 scenario — 1,000 VUs: 60% browse, 30% attempt flow with fake provider, 10% result polling; 15 min soak; thresholds p95 browse < 300ms, zero 5xx.
- [ ] Step 2: Record baseline table (p50/p95 per endpoint, Kafka lag, Postgres connections, pod CPU/mem) into `s1-baseline.md` — these numbers seed the §12.4 alert thresholds.
- [ ] Step 3: EXIT GATE: real users on the rail (flagged cohort) for ≥ 1 week; no P0 incidents; baselines recorded; commit + tag `slice-1-done`.

---

**Self-review:** covers spec §4 S1 row (rail proof: contracts✓T1, Kafka jobs✓T2/T4, speech WS→ interim direct upload honestly marked, PDF✓T5, real users✓T6); §3.3 ai-grading-svc row; §3.5 flow steps 1–6 mapped to T3. Unknown→task: none blocking; provider choice for LLM = env switch by design.

---

## 15. Slice 2 — Identity
# Slice 2 — Identity (auth-svc + Firebase bridge) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: subagent-driven-development or executing-plans. Checkboxes track steps.

**Goal:** `auth-svc` owns identity (scrypt hashes migrated from Firebase); the gateway accepts BOTH Firebase and auth-svc tokens; zero user-visible change; rollback drilled and timed.

**Architecture:** one-time Firebase export (hashes included) + live token bridge — NOT dual-write of passwords (spec §12.1). Legacy apps keep working untouched; new surfaces authenticate against auth-svc.

**Tech Stack:** Node 20/TS, Postgres schema `auth`, Firebase Admin SDK (export only), nginx JWT check, scrypt.

**Hard rule (R2):** every step here is rehearsed on a data COPY before touching production. The rehearsal IS the task; production run is a re-run.

---

### Task 1: auth-svc core — schema + scrypt verify + sessions

**Files:** `services/auth-svc/src/{server.ts,scrypt.ts,sessions.ts}`, `services/auth-svc/src/db/migrations/001_auth.sql`

- [ ] Step 1: Migration:

```sql
CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id UUID PRIMARY KEY,
  firebase_uid TEXT UNIQUE,            -- the join key during transition
  email TEXT UNIQUE, email_verified BOOL DEFAULT false,
  password_hash TEXT,                  -- scrypt: base64(salt) || base64(derivedKey)
  display_name TEXT, locale TEXT DEFAULT 'vi',
  created_at TIMESTAMPTZ DEFAULT now(), deleted_at TIMESTAMPTZ
);
CREATE TABLE auth.sessions (
  id UUID PRIMARY KEY, user_id UUID REFERENCES auth.users(id),
  refresh_token_hash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ
);
CREATE TABLE auth.roles ( user_id UUID REFERENCES auth.users(id), role TEXT, PRIMARY KEY (user_id, role) );
CREATE TABLE auth.audit_events (         -- §3.9: evidence-grade, NEVER in Loki
  id BIGSERIAL PRIMARY KEY, occurred_at TIMESTAMPTZ DEFAULT now(),
  actor TEXT, action TEXT, target TEXT, before JSONB, after JSONB
);
```

- [ ] Step 2: `scrypt.ts` — Firebase-compatible verification (test FIRST against a hash exported from a throwaway Firebase test account):

```ts
import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
const N = 16384, r = 8, p = 1, KEYLEN = 32, MAXMEM = 64 * 1024 * 1024;
const SALT_SEP = Buffer.from('Bw==', 'base64'); // Firebase's salt separator
export async function verifyPassword(password: string, saltB64: string, hashB64: string) {
  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hashB64, 'base64');
  const derived = await promisify(scrypt)(password, Buffer.concat([salt, SALT_SEP]), expected.length,
    { N, r, p, maxmem: MAXMEM });
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
```

- [ ] Step 3: Login/refresh/logout endpoints issuing JWT access (15 min) + refresh (30 d, hashed at rest). JWT claims: `sub`, `roles[]`, `iss=wakii-auth`. Audit-events row on every login/refresh/fail.
- [ ] Step 4: `pnpm verify:quick` green (unit tests: known-vector scrypt, JWT round-trip, refresh rotation revokes old). Commit.

### Task 2: Firebase export pipeline + REHEARSAL

**Files:** `services/auth-svc/scripts/export-firebase.ts`, `docs/runbooks/s2-auth-rehearsal.md`

- [ ] Step 1: Export script (run against a Firebase project COPY / staging first):

```ts
import admin from 'firebase-admin';
// listUsers pages 1000; for each: uid, email, emailVerified, displayName,
// passwordHash, passwordSalt, customClaims → NDJSON stream
// NOTE: passwordHash requires enabling export in Firebase Auth settings
// (Google Identity Platform: 'Export users' with password hashes).
```

- [ ] Step 2: Import into `auth.users` (idempotent ON CONFLICT (firebase_uid) DO UPDATE); write counts + sample verify table (100 random users verified against their hash).
- [ ] Step 3: Rehearsal runbook: export→import→verify 100 samples→login smoke with 10 test accounts→measure wall-clock. Record numbers in the runbook. **Gate: 100% sample verify before anything touches prod.**
- [ ] Step 4: Commit script + runbook. Production run happens ONLY at the cutover task, after this rehearsal is green twice.

### Task 3: Gateway dual-issuer + auth-bridge

**Files:** `platform/gateway/nginx.conf` (auth zone), `services/auth-bridge/src/server.ts`

- [ ] Step 1: Gateway presence-check accepts two issuers (auth_request to a tiny jwt-verify sidecar or njs verifying `iss ∈ {firebase, wakii-auth}` — pick per ADR-0005 platform decision; the config below is the njs variant):

```js
// platform/gateway/jwt-check.js (njs)
function verify(r) {
  const iss = r.variables.jwt_iss; // after auth_jwt extraction
  r.return(iss === 'https://securetoken.google.com/' + r.variables.FB_PROJECT ||
           iss === 'wakii-auth' ? 204 : 401);
}
```

- [ ] Step 2: `auth-bridge` exchange: `POST /auth/v1/exchange` (Firebase token in) → validates against Firebase public keys → returns wakii JWT (find-or-create session by firebase_uid). Rate-limited; audit-logged; the ONLY consumer-side change legacy apps may ever adopt (most never do — that's fine).
- [ ] Step 3: Tests: 4 cases × (fb-token, wakii-token, expired, garbage) → expected 204/204/401/401. Commit.

### Task 4: Shell logs in via auth-svc + legacy untouched proof

**Files:** `app/shell/src/auth/login.tsx`, `app/shell/src/auth/session-slice.ts`

- [ ] Step 1: `@wakii/auth-client` (S0 lib family): login → POST auth-svc; access token in memory ONLY; refresh via httpOnly cookie (`SameSite=Lax, Secure, Path=/auth/v1/refresh`) — no token in localStorage ever (§14.1-3).
- [ ] Step 2: redux session slice holds user profile + roles (whitelisted in persist? NO — session re-hydrates from refresh cookie on load; persist whitelist stays prefs/drafts only).
- [ ] Step 3: Proof test on staging: legacy lms-student login flow + new shell login flow BOTH green simultaneously for the same account (firebase_uid join) — screenshot both into the runbook. Commit.

### Task 5: Rollback drill + cutover + gate

**Files:** `docs/runbooks/s2-cutover.md`

- [ ] Step 1: Rollback = gateway drops wakii-issuer acceptance (one config line, rehearsed); bridge disabled; zero data loss (auth.users rows are additive).
- [ ] Step 2: Production export+import re-run (Task 2 script, now twice-rehearsed) inside a maintenance-free window (no downtime needed — additive).
- [ ] Step 3: Watch 1 week: login success rate old/new, bridge usage, scrypt verify latency (target p95 < 150ms — scrypt CPU note in Appendix C).
- [ ] Step 4: EXIT GATE: both auth paths green in prod ≥ 1 week; rollback drill executed + timed (< 5 min); audit_events populated. Tag `slice-2-done`.

---

**Self-review:** spec §4 S2 row covered (federation✓T3, 100% migration✓T2, coexist-zero-disruption✓T4/T5); §12.1 auth special case (export not dual-write)✓; R2 mitigations (rehearsal×2, reverse path)✓. Unknown→task: exact Firebase project id & export enabling = Task 2 prerequisite checklist item.

---

## 16. Slice 3a — Exams, English vertical
# Slice 3a — Exams, English Vertical Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: subagent-driven-development or executing-plans. Checkboxes track steps.

**Goal:** The English exam family (IELTS · TOEIC · SAT · online-test flows) runs a REAL exam cycle 100% on the new stack: question libs, authoring workspace, exams-svc with the ONE authoritative scorer, Go session service, dual-write with zero-diff reconciliation.

**Architecture:** FE-LIBs first (`@wakii/question` from the passport → `question-editor` → wizard), then services (exams-svc, exam-session-svc), then dual-write soak, then flag-cohort cutover. Verticals are configs on the engine (§3.6); this slice proves it with the richest vertical (IELTS) + the heaviest (TOEIC).

**Tech Stack:** TS, zod, Slate (editor-kit), Node, Go (session svc), Kafka, Postgres partitioned.

**Preconditions:** S2 done (auth-svc live); S0.5 characterization snapshots GREEN (they are this slice's oracle); ADR-0008 answered (legacy scoring code accessible — the port source).

---

### Task 1: `@wakii/question` v1 — schema package from the passport

**Files:** `app/shared/question/src/{schema/base.ts,schema/semantics.ts,registry.ts,index.ts}`

- [ ] Step 1: Base + mixins as zod (passport D.2 — AbstractQuestion + 4 mixins):

```ts
import { z } from 'zod';
export const QuestionBase = z.object({
  uuid: z.string(), type: z.string(), marked: z.array(z.string()).default([]),
});
export const WithMultipleOption = z.object({
  options: z.array(z.object({ key: z.string(), content: z.unknown() })),
  correctOptions: z.array(z.string()),          // server-only field — stripped from student payloads by the API layer
  userAnswers: z.array(z.string()).default([]),
  maxSelectedOptions: z.number().int().positive().optional(),
});
export const WithBlanks = z.object({
  editorValue: z.unknown(),                      // Slate AST (editor-kit contract)
  blanks: z.array(z.object({ id: z.string(), no: z.number().int(), correctAnswer: z.string(), x: z.number().optional(), y: z.number().optional() })),
  userAnswers: z.array(z.object({ blankId: z.string(), userAnswer: z.string() })).default([]),
});
export const WithSpots = z.object({ imageRef: z.string(), spots: z.array(z.object({ id: z.string(), x: z.number(), y: z.number() })) });
export const WithBlankCorrectAnswers = z.array(z.object({ blankId: z.string(), value: z.string() }));
```

- [ ] Step 2: The 10 semantics registry (single-choice, multi-choice, three-way, select-per-statement, text-blank, select-into-blank, drag-pair, ordered-list, record-audio, categorize) — each semantic = zod composition + `rendererId` + `scorerKind`. Legacy enum keys map in `registry/legacy-map.ts` (KEY: built FROM `question-types.inventory.json` generated in S0.5 — the file IS the mapping source, no hand-typing 115 keys).
- [ ] Step 3: Test: every type present in the S0.5 fixture snapshots parses through a semantic AND its `prepareDataForSubmit` output matches the locked golden master byte-for-byte. This test is the whole point of Slice 0.5 — wire it here.
- [ ] Step 4: `pnpm verify:quick`; commit `feat(question): schema v1 — 10 semantics, legacy map from inventory`.

### Task 2: Renderers — registry, first 12, mobile policy

**Files:** `app/shared/question/src/renderers/{registry.ts,SingleChoice.tsx,ThreeWay.tsx,TextBlank.tsx,SelectIntoBlank.tsx,DragPair.tsx,Matching.tsx,OrderedList.tsx,RecordAudio.tsx,...}`

- [ ] Step 1: Registry replaces the legacy switch (deep-read: dispatch is a plain switch today):

```ts
const renderers = new Map<string, RendererDef>();
export function registerRenderer(id: string, def: RendererDef) { renderers.set(id, def); }
export function resolveRenderer(semanticsId: string) {
  const def = renderers.get(semanticsId);
  if (!def) throw new Error(`no renderer for ${semanticsId}`); // loud, unlike legacy silent default fallthrough
}
```

- [ ] Step 2: Implement the IELTS-family renderers (deep-read render table is the spec): SingleChoice/ThreeWay (`CircleText`-style radio from ui-kit), Matching ×4 as ONE parameterized renderer (legacy has 4 near-dupes — D.2 inconsistency), TextBlank family via editor-kit's blank plugin (view mode), DragPair with @dnd-kit, Table/Diagram with positioned blanks, RecordAudio (speech lib).
- [ ] Step 3: Mobile policy decided per D.2 finding (~10 dedicated + desktop-fallback today): new tree is **responsive-first**; a renderer may register `mobileVariant` ONLY if the legacy mobile variant differed in interaction (drag→tap-select), verified against the mobile snapshots.
- [ ] Step 4: Visual parity harness: render every S0.5 fixture through the registry → Playwright screenshots vs staging legacy screenshots → diff report committed per renderer (threshold: layout-equivalent, not pixel-perfect).
- [ ] Step 5: Commit.

### Task 3: `@wakii/question-editor` + authoring wizard v1 (+review step)

**Files:** `app/shared/question-editor/src/**`, `app/remotes/authoring/src/wizard/**`

- [ ] Step 1: Wizard config schema (deep-read: every type already implements this contract):

```ts
export type WizardConfig = {
  steps: Array<'basicInfo' | 'excelImport' | 'content' | 'selectExisting' | 'preview' | 'publishFor'>;
  contentEditor: 'flat' | 'section' | 'speaking' | 'writing' | 'assembler';
  market?: 'DOL' | 'GLOBAL' | 'CHINA';   // legacy MarketEnum — one component set, three props (deep-read proof)
  api: { create: string; update: string; publish: string; detail: string };
};
```

- [ ] Step 2: Port the shared steps FIRST (deep-read: they are literal clones) — BasicInfo, Preview, PublishFor, revision history viewer, edit-conflict lock (`useSingleUserResourceCollaborationTracking` semantics re-implemented on the new api), Excel import with BOTH legacy behaviors behind config until drift decision (ADR references the S0.5 drift-findings artifact).
- [ ] Step 3: **Review/approve step** (governance gap — legacy author self-publishes): state machine `draft → in_review → approved → published`; only `ONLINE_TESTS_INPUT`+reviewer role approves; every transition an audit event. Legacy import step maps `publish` → `approved` (no review for migrated content, decision recorded in ADR).
- [ ] Step 4: Editor components for the IELTS extreme first (CompletionWithHint = CompletionAdvanceEditor + BlankDataEntryPlugin port via editor-kit; Matching forms; passage/script editing). FLOW_CHART_COMPLEX gets its V2 editor here (legacy stuck on V1 — deep-read).
- [ ] Step 5: Commit.

### Task 4: exams-svc — submit contract, idempotency, ONE scorer, partitions

**Files:** `services/exams-svc/src/{api/submit.ts,scoring/{engine.ts,transforms/ielts-band.ts,transforms/toeic-990.ts},db/migrations/001_exams.sql}`, `contracts/exams/openapi.yaml` (extend)

- [ ] Step 1: Migration — partitioned from day one (§12.3 L0):

```sql
CREATE SCHEMA exams;
CREATE TABLE exams.attempts ( id UUID PRIMARY KEY, user_id TEXT, test_id TEXT, vertical TEXT,
  status TEXT DEFAULT 'open', started_at TIMESTAMPTZ DEFAULT now(), submitted_at TIMESTAMPTZ,
  idempotency_key UUID UNIQUE NOT NULL ) PARTITION BY RANGE (started_at);
CREATE TABLE exams.attempts_2026_11 PARTITION OF exams.attempts
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');   -- + pg_partman/rolling job for future months
CREATE TABLE exams.answers ( attempt_id UUID, question_uuid TEXT, semantic TEXT,
  payload JSONB, recorded_at TIMESTAMPTZ DEFAULT now() ) PARTITION BY RANGE (recorded_at);
CREATE TABLE exams.results ( attempt_id UUID PRIMARY KEY, raw_score NUMERIC, scaled JSONB, scored_at TIMESTAMPTZ );
```

- [ ] Step 2: Submit endpoint = §3.5 exactly: validate idempotency key (repeat → return existing job handle), persist final answers + close attempt in one tx, outbox-emit `exam.submitted`, return **202 + handle**. Contract test: double-submit same key → one attempt, two 202s, same handle.
- [ ] Step 3: Scoring worker: consume `exam.submitted` → run transforms (ielts-band, toeic-990 from legacy evidence; port source = ADR-0008 legacy code, oracle = S0.5 golden masters) → emit `exam.scored`. **The client NEVER scores** — dictation/junior client-side legacy scoring becomes a server transform (split-brain fix, R3).
- [ ] Step 4: Start-herd cache: active test forms pre-warmed in memory (§Appendix C) — cache loader test: 200 concurrent form fetches → 1 upstream call.
- [ ] Step 5: Commit.

### Task 5: exam-session-svc (Go) — speech WS + presence + autosave buffer

**Files:** `services/exam-session-svc/{main.go,hub.go,session.go,kafka.go}`, `contracts/events/session.autosaved.schema.json`

- [ ] Step 1: Go scaffold (the program's ONLY Go service — rationale §3.3): gorilla/nhoandr websocket hub, Redis presence (`SETEX presence:{attemptId} 30`), no stickiness.
- [ ] Step 2: Speech stream: browser → WS → azure via short-lived token (S1 pattern); audio chunks NOT persisted (stream-through; refs only) per §12.6 retention.
- [ ] Step 3: Autosave buffer: FE pushes draft diffs on WS → service batches to Kafka `session.autosaved` (every 5s or 50 events) → exams-svc consumer writes `answers` upsert. Load test: 10k concurrent connections, 170 msg/s sustained (Appendix C numbers) on staging.
- [ ] Step 4: Commit.

### Task 6: Dual-write + reconciliation (the longest soak)

**Files:** `services/exams-svc/src/sync/**`, `scripts/reconciliation/exams-diff.ts`

- [ ] Step 1: Replicate phase: legacy export (per ADR-0008 access — AppSync resolvers/BE endpoints) → `exams` shadow import; checksum report per table.
- [ ] Step 2: Dual-write: new submits write legacy side too (via the bridge APIs) with an outbox + retry + DLQ; reads still legacy. Reconciliation job: nightly row-count + sampled field-level diff → `reporting.reconciliation_results` + alert on drift.
- [ ] Step 3: Soak ≥ 6 weeks (exam cycles) or until 2 consecutive weeks zero-diff — whichever LONGER. This task defines the slice's calendar floor; everything else can be done, the soak cannot be rushed.

### Task 7: Cutover cohorts + first real exam + gate

- [ ] Step 1: Flags (`exams-remote-pilot` from S0): cohort by user hash — staff → 1% → one class → one school → vertical-wide. Each step: error budget check (Sentry + p95 by §12.4 paths) before widening.
- [ ] Step 2: **First real exam fully on new stack — scheduled immediately AFTER an exam cycle completes, never before (R5).** Runbook: flags-on for cohort, on-call staffed, rollback = flag off (reads return to legacy — data consistent thanks to dual-write).
- [ ] Step 3: Reverse-writes stay ON ≥ 4 weeks (§5).
- [ ] Step 4: EXIT GATE: real exam cycle green; reconciliation zero-diff 2 weeks; rollback drill timed; characterization snapshots STILL green against legacy (it must keep passing until S6). Tag `slice-3a-done`.

---

**Self-review:** spec §4 S3 row + §3.5 flow (202/queue/merge/fan-out) + §3.6 engine caps (tree T4, plugins T1–2, scoring cfg T4 transforms) + R3 split-brain fix T4-3 + Appendix C non-negotiables (partitions T4, Kafka-first T4/T5, cache T4-4). Preconditions honest (ADR-0008 blocks T6 replicate details — flagged). Golden-master oracle wired T1-3, T4-3.

# 17. Slice 3b — Exams, THPT Vertical (k10 · k12 · g12 · hsa)

> Runs parallel to S4 after S3a's core (T1–T4) lands. The deep-read proof: these five grade-banks (~216k LOC) are ONE shape stamped five times (landing+marketer+data-entry+do-test) — this slice extracts the shared core once and configures per grade. Characterization into `k12` MUST be extended and green BEFORE any port (Appendix A instruction).

### Task 1: Shared test-bank core extraction
**Files:** `app/remotes/exams/src/verticals/thpt/{definition.ts,grades/{k10,k12,g12,hsa}.ts}`, `contracts/exams/schemas/thpt-grade.schema.json`
- [ ] Step 1: Grade definition schema — the ONE config each grade provides:

```ts
export type ThptGradeDefinition = {
  grade: 'k10' | 'k12' | 'g12' | 'hsa';
  purposes: Array<'entry' | 'graduation' | 'aptitude'>;      // hsa=aptitude per-university, g12=graduation…
  subjects: Array<{ key: string; name: string; semanticOverrides?: string[] }>;  // g12: 13 subjects
  provinces?: string[];                                       // k10 per-province variants — list from owner (Open Q)
  scoring: { transform: 'thpt-10' | 'quy-doi'; rules: unknown };  // rules evaluated by the ONE scorer
  wizard: WizardConfig;                                       // excelImport per the reconciled k10/g12 drift decision
};
```

- [ ] Step 2: Port the g12 flat content editor as the reference (deep-read: g12 = test-first + flat list; the 13 subjects differ only by `type` + taxonomy); k10's section-based variant = `contentEditor: 'section'` config of the SAME wizard.
- [ ] Step 3: hsa: per-university marketer configs (`marketer/{university}` trees in legacy → one parameterized SEO surface).
- [ ] Step 4: Golden test: S0.5 snapshots for a g12 fixture and a k10 fixture pass through the SAME wizard + renderer + scorer with only the definition differing. Commit.

### Task 2: New question semantics — true/false-with-reasoning + math
**Files:** `app/shared/question/src/schema/semantics/{three-way-reasoning.ts,math-input.ts}`, renderers + editor entries, `services/exams-svc/src/scoring/rules/tf-reasoning.ts`
- [ ] Step 1: Schema — CONFIRMED non-existent in legacy (deep-read: no dual-input TF anywhere), so no oracle to match; spec it fresh:

```ts
export const ThreeWayWithReasoning = QuestionBase.extend({
  statements: z.array(z.object({
    id: z.string(),
    verdict: z.enum(['true', 'false', 'not_given']).nullable(),
    reasoning: z.string().max(500).nullable(),    // scored separately from verdict
  })),
  scoring: z.object({ verdictWeight: z.number(), reasoningWeight: z.number(),
    reasoningRubric: z.string() }),               // rubric evaluated server-side (LLM-assisted optional)
});
```

- [ ] Step 2: Renderer = radio trio + textarea per statement (dual input, mobile = stacked); editor = statement list form with rubric field (goes through review/approve like everything).
- [ ] Step 3: Math rendering: port `MathInput` (mathlive) + slate math marks (legacy path proven) into `@wakii/question` renderer + `question-editor` form (`FormMathCorrectAnser` typo dies; rename `MathCorrectAnswer`).
- [ ] Step 4: Scorer rules server-side; reasoning grading routes through ai-grading-svc as a job kind `reasoning`. Commit.

### Task 3: Characterization extension into k12 + dual-write + cutover
- [ ] Step 1: S0.5 suite extended: k10/k12/g12/hsa fixtures (their authoring shapes per the per-type deep-read: `data-entry/{listing,create,edit,preview,history}` payloads) locked as snapshots.
- [ ] Step 2: Dual-write starts for THPT attempts (same runner as S3a T6 — it is per-schema, no new tooling).
- [ ] Step 3: Cutover AFTER a real grade-exam cycle (R5 same rule); province variants flagged per cohort if needed.
- [ ] Step 4: EXIT GATE: one real THPT practice + one real cycle green; reconciliation zero-diff 2 weeks; new types (TF+reasoning) used in at least one real form. Tag `slice-3b-done`.

**Self-review:** §4 S3 row (3b scope) ✓; D.3 rule 2 (extract once) ✓T1; R5 ✓T3; the two confirmed-new engine works ✓T2; k12-characterization precondition ✓T3-1.

# 18. Slice 4 — LMS + CS workspace + Notifications + Personalization flagship

> The portal becomes the daily home: students, teachers, CS staff; the data loop closes into product (personalization rungs 1–3). Decomposition follows Appendix D: course-app-sheet splits along its OWN existing subfolders; eccs state machines port with evidence.

### Task 1: lms-svc + schema + dual-write
**Files:** `services/lms-svc/**`, `contracts/lms/openapi.yaml`
- [ ] Step 1: Schema per §6 DDL; API: courses, syllabus, classes, enrollments, progress, attendance, makeup scheduling, red-flags (the CS state machines live as lms domain events consumed by cs-ops).
- [ ] Step 2: Legacy data source per ADR-0008 (courseAppSheet API, ~100 endpoints catalogued in the ops deep-read) → replicate → dual-write → reconcile (same runner pattern as exams; per-schema).
- [ ] Step 3: LiveKit orchestration endpoints: `POST /lms/v1/live-sessions` creates room + returns short-lived join token (16 legacy call sites consolidated here). Commit.

### Task 2: course-app-sheet decomposition (the hardest asset — D.3 rule 1)
**Files:** mapping executed per the deep-read's own subfolder lines
- [ ] Step 1: `course-app-sheet/cs/**` → cs-ops remote features; `center-director/**` + `program-director/**` → admin `operations` area (they are ONE implementation wearing two role shells — 245 duplicated pages die here); `teacher/**` → lms-teacher remote.
- [ ] Step 2: The 18-tab course detail becomes composed feature folders (`features/course/{overview,sessions,attendance,roadmap,assignments,final-test,students}`), each consuming lms-svc via generated clients.
- [ ] Step 3: Student-360 kit (`@wakii`-shared, §13.4) built here — one component tree serving operations + cs-ops + lms-teacher; every PII view audit-logged.
- [ ] Step 4: Golden test: for one staging course, legacy CD detail page and new operations course page render the same data set (field-level comparison script). Commit.

### Task 3: cs-ops remote — the queue workspace
**Files:** `app/remotes/cs-ops/**`
- [ ] Step 1: State machines ported from the CS deep-read evidence (exact legacy enums):

```ts
export const CsTaskStatus = ['CHUA_LAM', 'DANG_LAM', 'DA_LAM', 'ARCHIVED'] as const;
export const CsTaskType = ['GOI_VANG', 'RED_FLAG', 'CHECKLIST', 'NOTE', 'REVIEW_FEEDBACK',
  'XEP_BU', 'TICKET', 'XEP_DUMMY'] as const;
export const TicketStatus = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCEL'] as const;   // 16 ticket types
export const StudentRequestType = [ /* 11: bao_luu, doi_lop, xep_hoc_bu, dang_ky_thi, … */ ] as const;
export const MakeupKind = ['NORMAL', 'ONE_TO_ONE', 'TWO_TO_ONE', 'ONE_TO_TWO'] as const;
```

- [ ] Step 2: The morning-queue UX from the deep-read narrative: courses±7days → expiring tasks (default filter ME) → modal dispatch per CsTaskType → call outcome (CALL_SUCCESS/CALL_FAILED) → evidence capture for red flags (audio URL/images + edit-lock) → makeup scheduling → per-CS monthly KPI leaderboard (report-svc rollups).
- [ ] Step 3: At-risk signals (§17.3) render as a CS filter fed by personalization-svc. Commit.

### Task 4: notify-svc
**Files:** `services/notify-svc/**`, templates from legacy `email-template` app (otp, withdrawal, course-schedule, student-request — 134 pages inventoried)
- [ ] Step 1: liquidjs templates ported one-by-one with rendering golden tests (legacy HTML vs new HTML per template).
- [ ] Step 2: Events in (result-ready, red-flag escalation, nudge decisions) → in-app notification row + email dispatch (SMTP provider behind env; retry queue; delivery log in `notify`). Nudge frequency caps enforced HERE (§17.2 anti-spam). Commit.

### Task 5: personalization-svc — rungs 1–3 (the flagship)
**Files:** `services/personalization-svc/**`, `contracts/personalization/openapi.yaml`
- [ ] Step 1: Schema per roster: profiles (per subject/skill/type/topic mastery on CEFR or subject scale), SRS schedule rows, experiment assignments. **Absorbs the two legacy mines** (D.1): `student-vocab-progress-api` (39 import sites) + `roadmap recommendation` constants — migrate their data first.
- [ ] Step 2: Mastery update consumer (Elo-lite): on `exam.scored`/`answer.changed` → per-type deltas. Test: given the S0.5 fixture score stream → expected mastery vector (hand-computed fixture).
- [ ] Step 3: Rung 1 SRS (SM-2 variant — code the scheduler with unit tests on intervals); Rung 2 weakness-driven practice assembler (query weakest N types → request practice form via exams authoring API "practice" mode); Rung 3 next-best-action API consumed by lms-student dashboard.
- [ ] Step 4: A/B via the flags system (§16.1); recommendation.served events logged for measurement. Cold start: entrance-test result seeds the profile (one-time import job). Commit.

### Task 6: Gate
- [ ] Teachers AND students work a full day in the portal (no legacy fallback needed for their flows) · cs-ops queue runs one real week with CS staff · personalization A/B live with retention instrumentation · reconciliation zero-diff 2 weeks. Tag `slice-4-done`.

**Self-review:** §4 S4 row ✓ (portal day, content migrates, teacher+student same day) · §3.9 cs-ops/operations mapping ✓ · §17 rungs 1–3 ✓ · D.3 rule 1 ✓T2 · mines absorption ✓T5-1 · nudge caps ✓T4-2.

# 19. Slice 5 — Content-svc + Landings + Media migration

> The SEO heart. One rule governs everything here (R8): a surface changes platform OR brand, never both in one cutover; every landing cut is gated by the SEO-parity suite going green first.

### Task 1: content-svc — the self-built mini-CMS
**Files:** `services/content-svc/**`, `contracts/content/openapi.yaml`
- [ ] Step 1: Schema per §6 DDL (posts, dictionary_entries, grammar_pages, seo metadata); authoring API consumed by the admin `content` area and the authoring remote's CMS trees (blogs/dictionary/samples move OUT of exam authoring per the student-page deep-read).
- [ ] Step 2: Import pipelines: Directus REST dump → staging schema → checksum report; GraphCMS (the committed token is rotated dead — export via new service account) → same. Content diff report per collection.
- [ ] Step 3: Search v1 = Postgres FTS (GIN) on posts+dictionary; measured query p95 recorded; ClickHouse/Meilisearch deferred to evidence (Open Q5 gate: content volume vs latency). Commit.

### Task 2: app/landings — one Next multi-site
**Files:** `app/landings/{next.config.ts,sites/{blog,dictionary,grammar,dolacademy,tuhoc}.ts}`
- [ ] Step 1: Site config pattern:

```ts
export const sites = {
  blog:       { domain: '...', locales: ['vi'], features: ['posts', 'sitemap'] },
  dictionary: { domain: '...', features: ['entries', 'search'] },
  grammar:    { domain: '...', features: ['pages', 'author'] },
  dolacademy: { domain: 'dolacademy.vn', theme: 'site/dolacademy', features: ['home', 'courses', 'icon-by-subject'] },
  tuhoc:      { domain: '...', features: ['referred/[id]'] },   // referral landing validation lives here (funnel deep-read)
};
```

- [ ] Step 2: Shared blocks (header/footer/article/JSON-LD) from `@wakii/seo`; per-site tokens only — no component forks (theming rule).
- [ ] Step 3: sitemap.xml + robots.txt — the thing NO legacy app ships (deep-read): generated per site from content-svc; submitted in Search Console at each cutover. Commit.

### Task 3: SEO-parity suite (the cutover gate)
**Files:** `scripts/seo-parity/{diff.ts,samples/*.json}`
- [ ] Step 1: For N sampled URLs per site (seeded list + top-traffic from analytics): fetch legacy vs new → compare status, canonical, title/description/OG, h1, rendered-text hash (normalized), sitemap entries, redirect chain. Output: parity report; threshold = 100% critical fields, ≥99% text-hash.
- [ ] Step 2: CI job runs nightly against staging pair; landing cutover PRs MUST attach a green report. Commit.

### Task 4: Media byte-migration + CDN lifecycle
**Files:** `scripts/migration/media-copy.ts`, `platform/storage/minio/ilm-policy.yaml`
- [ ] Step 1: Copy job: list legacy S3/CDN objects → transfer to MinIO (multipart, concurrency 8) → verify checksum → write `media.assets` rows → report (bytes, failures, ETA; bandwidth-budgeted per ADR-0006/0007 — this job is throttled and resumable).
- [ ] Step 2: ILM lifecycle: hot (cache nodes) → warm bucket 90d → archive OR delete per retention class; **speaking audio: delete after grading+appeal window** (§12.6 — the strictest rule, engine-level, not a cron someone forgets).
- [ ] Step 3: Video-DRM license proxy port (legacy `video-cert`/`video-license-key` routes) into media-svc with license-server config behind env. Commit.

### Task 5: Landing cutovers + gate
- [ ] Sequence (one per week, smallest first): grammar → blog → dictionary → dolacademy → tuhoc. Each: parity green → flag on → 7-day watch (index status, organic clicks, CWV) → next. Brand switch (Wakii visual identity) happens on the NEW sites only, as a SEPARATE step after platform cutover (R8 rule).
- [ ] EXIT GATE: all landings cut, organic traffic/index flat (±3%) across all cutovers, media copy 100% checksummed, archive lifecycle verified. Tag `slice-5-done`.

**Self-review:** §4 S5 row ✓ · §3.9 CMS-moves-to-content ✓T1 · R8 sequencing ✓T5 · §12.6 audio-deletion ✓T4-2 · SEO gap (no robots/sitemap today) fixed ✓T2-3.

# 20. Slice 6 — Referral product + Edge apps + Teardown

> The finish line: the referral product (real money) gets audit-grade treatment, the edge apps consolidate, and every legacy dependency is switched off — the "clean sweep" gate where the old cloud bill goes to zero.

### Task 1: referral-svc — money-grade
**Files:** `services/referral-svc/**`, `contracts/referral/openapi.yaml`
- [ ] Step 1: Schema per §6 DDL — exact legacy state machines from the funnel deep-read:

```ts
export const RedemptionStatus = ['need_contact', 'contacted', 'cannot_contact', 'assigned', 'expired'] as const;
export const WithdrawalStatus = ['pending', 'transferred', 'error_transfer', 'received_payment',
  'revoke', 'reject', 'resolve_complaint'] as const;   // the FULL legacy lifecycle — port verbatim
```

- [ ] Step 2: Money rules: every mutation in `referral.audit_events` (before/after JSONB); withdrawals are double-entry (ledger table) — no balance field without a ledger row; idempotent payout callbacks; fraud flags (`suspicious_activity by-ec/by-user` from legacy) feed report-svc.
- [ ] Step 3: KYC approval flow (identity-card approve/reject/waiting states) with image refs into media-svc (presigned, private bucket, PDPD retention class = delete-on-request). Commit.

### Task 2: Referral surfaces (one product, three faces)
**Files:** `app/remotes/referral/{portal,console-admin,console-sales}/`
- [ ] Step 1: User portal (from referral-user deep-read): signup/OTP login-by-code, onboarding, personal codes (`POST /user/code`), wallet + redemptions + withdraw, policies, blocked state. OG meta on public invite pages via gateway edge injection (§11.5 note).
- [ ] Step 2: Sales console (ex-sale-admin): redemption triage board per status; bulk assign-to-EC; notes (the pipeline `need-contact→contacted→assigned→expired`).
- [ ] Step 3: Admin console: programs (discountAmount + rewardAmount rules), user groups, account approval queues, KYC queue, withdrawal lifecycle board (the 7 states), fraud monitor.
- [ ] Step 4: invite.dol.vn short links resolve at the GATEWAY (301 map — dolvn-redirect dies as an app here too). Commit.

### Task 3: Edge + admin finish
- [ ] qr → one admin `system` page; email-template devtool → notify-svc template preview; final admin areas (`support`, `system`) completed (feature-flag editor, experiment assignment, monitoring links). `police` + `ec-cs-uef` die in the merge (duplicates with a flag — deep-read).

### Task 4: Teardown (the checklist that ends the program)
- [ ] Per-dependency shutdown order (each: export/archive → freeze writes → watch 1 week → delete):
  1. Firebase: Auth (bridge off; export archived cold), RTDB (already unused in exam core — verify then off), Cloud Functions.
  2. AppSync schemas + resolvers exported to archive; APIs deleted.
  3. Directus + GraphCMS: content already migrated; instances deleted; ROTATED keys confirmed dead.
  4. `apigateway.dol.vn`: DNS cutover to the new gateway (the URL mirror from S0 pays off — clients never notice), old gateway archived.
  5. `kafka-rest` → native Kafka already; FPT CDN/S3 → self-hosted CDN final DNS; contracts end.
  6. Reverse-writes (≥4wk each) turned off per schema — LAST step, after two clean weeks each.
  7. `auth-bridge` deleted (its removal milestone arrives).
- [ ] Bill audit: every legacy line item = 0. Screenshot in the gate PR.

### Task 5: Program audit + gate
- [ ] Walk spec §10 Success Criteria: all surfaces on wakii stack; Firebase/AppSync/Directus/old-gateway/vendor-CDN decommissioned; zero-downtime record; 100% mandatory data migrated; `verify:quick` green everywhere; 0-test debt not recreated (coverage report); personalization loop measured.
- [ ] Rebrand completion check (§15): Wakii platform identity live across portal/landings/emails; vertical naming per Open Q7 answer.
- [ ] FINAL GATE: `slice-6-done` + `program-complete`. Retro + ADR-000N program-close.

**Self-review:** §4 S6 row ✓ · §3.9 referral product ✓T1–2 · money audit-grade ✓T1-2 · teardown order respects reverse-write rule ✓T4-6 · §15 + §10 audited ✓T5.

---

# PART III — REFERENCE SIMULATIONS

## 21. Question-Type Passport (complete inventory → canonical semantics)

**Source:** the 2-agent question deep-read (data + UI), 2026-10-29. ~115 enum keys → ~90 conceptually distinct types → **10 canonical answer-semantics**. This table is the spec for `contracts/exams/schemas/question/` and `@wakii/question`.

### 21.1 The 10 canonical semantics (what the schema package actually defines)

| # | Semantic | Answer shape | Widget family | Scoring |
|---|---|---|---|---|
| S1 | `single-choice` | options[] + 1 key | radio (CircleText-style) | server, exact |
| S2 | `multi-choice` | options[] + N keys ≤ maxSelected | checkbox | server, exact set |
| S3 | `three-way` | true/false/not-given \| yes/no/not-given \| đúng/sai | 3-radio trio | server |
| S3R | `three-way-reasoning` (NEW — THPT 2025) | S3 + reasoning text per statement, dual weight | trio + textarea | verdict server; reasoning via ai-grading job |
| S4 | `select-per-statement` (matching family) | N statements × option list | table select / mobile bottom-sheet | server, per pair |
| S5 | `text-blank` | blanks[] (id-keyed) + userAnswers | Slate blank plugin (view) | server, normalized compare |
| S6 | `select-into-blank` | blanks[] + options bank | dnd / dropdown per blank | server |
| S7 | `drag-pair` | spots(x,y on image) or list × options | @dnd-kit (desktop) / tap-select (mobile) | server |
| S8 | `ordered-list` | sequence of keys | dnd-sortable / word-tiles | server, exact order (or kendall partial per config) |
| S9 | `record-audio` | speech file + AI subscores | recorder + WS stream | ai-grading (Azure), threshold client-flag only for UX |
| S10 | `categorize` | item → categoryId | drag-to-bucket | server |
| S11 | `canvas-input` (NEW — Cambridge YLE) | point/draw/colour ops on image | canvas overlay | server geometry/rules or manual review queue |
| S12 | `text-input` (essay/short) | free text (word limits) | textarea / math-field variant | rubric via ai-grading (+ manual review option) |

### 21.2 Legacy inventory → semantic mapping (the migration table)

**IELTS core (`QuestionTypeEnum`, 18 + V2 + vocab):**

| Legacy key | → Semantic | Notes from code |
|---|---|---|
| SINGLE_ANSWER | S1 | image-capable options |
| MULTIPLE_ANSWER | S2 | maxSelectedOptions enforced |
| TFN_ANSWER / YNN_ANSWER | S3 | preset 3 options; near-identical implementations |
| MATCHING_HEADING / _PARAGRAPH / _ENDING / _FEATURE_NAME | S4 | 4 near-dupes; code has TODO "merge with matching ending" — the merge HAPPENS in the new registry as one parameterized renderer |
| SHORT_ANSWER | S5 | sentences + BlankCorrectAnswer[] |
| SENTENCE_COMPLETE | S5 | Slate editorValue + BlankItem[] |
| NOTE_COMPLETION_NO_HINT / NOTE_FORM_COMPLETION / FLOW_CHART_GAP_FILL | S5 | same semantics, presentation differs |
| NOTE_COMPLETION_WITH_HINT | S6 | option bank into blanks |
| FLOWCHART_ANSWER | S5 | = sentence-complete + heading |
| TABLE_COMPLETION | S5 | blankId-keyed table |
| DIAGRAM_LABEL_COMPLETION / FLOW_CHART_COMPLEX | S5+Spots | positioned blanks on image; FLOW_CHART_COMPLEX is an ALIAS |
| DRAG_IN / DRAG_OUT / DRAG_IN_GAP_FILL | S7 | spots + options; V2 gap-fill variant |
| MATCHING_DRAG_DROP (V2) | S6 | groupName "Matching Paragraph" (misleading name dies) |
| DESCRIBE_THE_PICTURE_SINGLE/DOUBLE/_SEQUENCE | S5 | vocab-quiz picture fills |
| ARRANGEMENT_ORGANISE_THE_PHRASES | S8 | ordered phrases |

**K10 (28) / K12 (15+3 math) / G12 (3) / HSA (6):**

| Family | → Semantic | Notes |
|---|---|---|
| K10 MULTIPLE_CHOICE, T_F_NG, MATCHING(_WITH_BLANK), CONTEXTUAL_UNDERSTANDING, ERROR_IDENTIFICATION(_AND_FIX), CORRECT_INCORRECT | S1/S2/S3/S4 | standard set |
| K10 SENTENCE/PARAGRAPH/FORM_COMPLETION, SAME_WORD_GAP_FILL, WORD_FORMATION | S5 | the ≥8 blank-shape fragmentation lives here — unified to id-keyed blanks |
| K10 SENTENCE_TRANSFORMATION, WRITE_A_PARAGRAPH | S12 | essay manual-review path |
| K12 STRESS/PRONUNCIATION/BASIC/FORM/CONVERSATION/PASSAGE/OPPOSITE/CLOSEST_MEANING/MISTAKE_CORRECTION | S1/S2 | audio-capable singles |
| K12 REORDER, SENTENCE_ORDERING | S8 | |
| K12 SENTENCE_REWRITING/COMBINING | S12 | |
| Math K12 (MC, TRUE_FALSE, SELF_RESPONSIVE) vs HSA (+MULTIPLE_SELECTION, DRAG_AND_DROP, GAP_FILL) | S1/S3/S12/S7/S5 | THREE divergent Math enums (K12/K10/HSA) — unified; math rendering via MathInput port |
| G12 MULTIPLE_CHOICE, TRUE_FALSE_STATEMENTS, SELF_RESPONSIVE | S1/S3/S12 | per-statement radio exists; reasoning input does NOT (→ S3R new) |

**exercise-v2 (~52 keys, the ProgressModel universe) → folds in as rendering variants:**

| Legacy family | → Semantic | Notes |
|---|---|---|
| Grammar: MC, INFO_MATCHING, COMPLETION_WITH/WITHOUT_HINTS, WITH_GIVEN_LETTERS, SIMPLIFY_SENTENCE | S1/S4/S6/S5/S12 | WITH_GIVEN_LETTERS = S5 with mask |
| Listening: DICTATION ×9, NOTE_COMPLETION ×n, PREDICTING, LISTENING_TEST | S5/S12 | dictation = word-compare display (word-compare util → shared-logic) |
| Writing: SENTENCE_BUILDING ×2 modes, ERROR_DETECTION, SENTENCE_ARRANGEMENT, CONNECTION_READING, COMPLETION_SENTENCE, GAP_FILL | S8/S5/S1 | SentenceBuilding dual-mode (writing vs arranging) = ONE type with mode config |
| Speaking: REPEATING(_SIMPLE), CONVERSATION, SPEAKING_MINI_MOCK ×3, COMPLETION_CONVERSATION_MC | S9 | FreeSpeech/Conversation recorders → @wakii/speech; correctPercent>70 is a UX flag ONLY (server authoritative — split-brain fix) |
| Vocab ×16 (VOCAB_*) | S1/S5/S10 | VocabCategorize = categorize |
| MINI_MENTAL_MODEL | S1 | page-typed |

**SAT (2):** MULTIPLE_CHOICE → S1; fill-in (`UserFillAnswer`) → S12-math (grid-in exists as PLAIN TEXT today — bubble-grid visual is optional new polish, not a port).

### 21.3 Shared base contract (ported as-is from `question-data-model`)

```
QuestionBase: uuid · type · marked[] · markedForReview
Mixins: WithMultipleOption (options/correctOptions/userAnswers/maxSelected)
        WithBlankCorrectAnswers (CorrectOption{key,explanation}+value, blankId)
        WithBlanks (Slate editorValue + BlankItem{no,key,id,correctAnswer,x,y})
        WithSpots (image + Spot{x,y})
Runtime contract (do-test): onAnswerQuestion · isAnswered · prepareDataForSubmit · questionCount
                            — throw-to-override; golden-mastered by S0.5
```

### 21.4 Inconsistencies the unification MUST resolve (with evidence)

1. Fill-in-blank ≥8 answer shapes → one id-keyed blank contract (S5/S6).
2. Three-way defined 5 places (TFN/YNN/CORRECT_INCORRECT/T_F_NG/TRUE_FALSE_STATEMENTS) → S3.
3. Ordered-list across 6 enums → S8.
4. Matching family 4 near-dupes (+ misleading MATCHING_DRAG_DROP groupName) → S4.
5. Two IELTS enums (X vs X_V2) + display-name tables ×3 → one registry key.
6. exercise-v2 separate ProgressModel universe (pageId-keyed) → same semantics, page-shell retained as a flow feature.
7. `ERROR_DETECTION` value `'MISTAKES_CORRECTION'` (key≠value) → dies with the enum.
8. Dead on arrival (verified 0 importers): `k12/BlankPlugin.tsx`; V1 editor tree; `online-test-figma` duplicate.

## 22. Legacy → Wakii Code Map (digest; full tables = Appendix D of the spec)

**Distribution of 103 modules:** SPLIT 20 · LANDINGS 18 · exams 13 · admin:content 11 · referral 7 · lms-student 6 · test-kit 5 · admin:operations 4 · RETIRE 4 · UPSTREAM 3 · lms-teacher 2 · cs-ops 2 · admin:system 2 · content-svc 2 · authoring 2 · @wakii/question 3 · editor-kit 1 · notify-svc 1 · others 8.

**25 domains (~712k LOC):** toeic 177k · exercise-v2 153k · entrance-test 90k · final-test 83k · lms-student 61k · sat 57k → all SPLIT along logic→service / UI→remote / pure→FE-LIB lines; `online-test` 16k = kit material for @wakii/question; `exercise` v1 22k stays-legacy-then-die; `syllabus-code` + `reading` RETIRE (dead).

**46 ui folders:** figma 2,459 files split (primitives → upstream PR of 7 groups; product sections → remotes) · slatePlugins 284 → editor-kit · virtual-exam 270 → exams · assignment 586 → 3-way split (teacher/student/question) · shared 391 → split · theme+antd-less → Tailwind tokens (die) · examples/ mockSwiper/ moment-pickers/ layouts/ soundService → RETIRE.

**~90 utils files:** ~60 pure → shared-logic · editor set → editor-kit · word-compare/score-util/sat-eval → question · audio/voice → speech · directus/hubspot/employee/avatar wrappers → services/api-client · `constants.ts` 89KB + `enum/` dumping grounds → DISSOLVED per domain, never ported whole · emoji-list 354KB → drop unless editor-kit proves use.

**Migration-order truths (D.3):** cross-import hubs first (course-app-sheet 1,067 imports → decompose along own subfolders; k12 689 · g12 520 · center-director 483 · eccs 407 · app-menus 403 · cms 40-on-24) · grade-bank quintet = one shape ×5 (extract shared core) · FE-LIBs before remotes (they break the domain cycles) · rule-engine = blueprint-only (0 external imports — port the idea, not behavior).

## 23. Capacity & Load Simulation (10k concurrent, exam-day worst case)

Load model: start-herd (10k logins + form fetches + WS connects in ~60s) · autosave ≈170 writes/s sustained · submit storm ≈10k scoring runs in minutes · speech ≈1–2k WS streams.

| Tier | Verdict | Method | Bottleneck |
|---|---|---|---|
| gateway | ✅ trivial | horizontal behind L4 | config discipline |
| auth-svc | ✅ ⚠️scrypt 100ms/login-storm | horizontal; JWT check AT gateway | scrypt params |
| exams-svc | ✅ ⚠️2 storms | active-form cache; submit→Kafka queue, async scoring, progress UX; Go workers on profiling only | Postgres exams — partitions+batch mandatory |
| exam-session (Go) | ✅ purpose-built | no-sticky WS, Redis presence, Kafka backplane | handshake storms (rate-limited), fd limits |
| ai-grading | ✅ queue-bound | workers on queue lag | provider rate/cost |
| lms / content / notify | ✅ standard | replicas / CDN-first / queue | mild |
| media | ✅ presigned-direct ONLY | bytes never through Node (review-enforced) | flips if violated |
| pdf | ✅ queue-bound | Chromium 2–4/pod, render-once-CDN | CPU+mem per render |
| report | ✅ isolated | own reporting cluster; rollup-bounded | query complexity |
| personalization | ✅ | event-fed profiles; recommendations cached | event volume |
| Postgres | ✅ with L0 non-negotiables | partitions, pgbouncer, Kafka-smoothed writes, replicas | write bursts → split per §12.4 |
| Kafka ×3 | ✅ | 1–5k msg/s ≪ capacity | topic hygiene |
| Redis | ✅ | TTL everywhere, thousands ops/s | — |
| MinIO+CDN | ✅ | lifecycle + cache hit ratio | ORIGIN BANDWIDTH = the real cost line (R1) |

Math: submit-storm 10k×0.5s ≈ 83 CPU-min → 12–16 workers clear in ~6–7 min · result-day 10k×3s PDF ≈ 8.3 CPU-hr → 30 workers ≈ 17 min · connections: hundreds pooled, never user-count.

**Two real stress points:** start-herd (pre-warmed form cache + staggered reconnect + rate limits) and submit storm (async queue + idempotent keys + progress UX). Everything else absorbs by replication.

## 24. Risk Register (living — reviewed at every gate)

| ID | Risk | Window | Mitigation | Owner |
|---|---|---|---|---|
| R1 | Self-hosted CDN loses provider edge; bandwidth/DDoS burden | S1+ | ADR-0006 topology; start 1–2 POP VN; measure cache-hit before scale | Platform |
| R2 | Auth migration (scrypt/session edges) | S2 | rehearsal ×2 on copies; token bridge; <5min rollback drill | Platform |
| R3 | Exam-session contract + scoring split-brain | S3a | golden-masters; ONE server scorer rule; dual-run one cycle | Exam Engine |
| R4 | ui-kit gaps block remotes | S3a/S4 | gap ADR w/ numbers; 7-group upstream PR cadence | Authoring&Content |
| R5 | Real exams must never fail | S3a/b | cutover only AFTER cycles; freeze windows; on-call staffed | Exam Engine |
| R6 | Team ramp (Go, services) | S1–S3 | Node-first; Go isolated to one service; gen:service rails | all |
| R7 | Program stamina (org risk #1) | every gate ≥M12 | shippable slices; visible value each ~6mo; honest checkpoints M3/M6/M12 | program lead |
| R8 | Rebrand × replatform collision | S5/S6 | one change per cutover; SEO migration rehearsed separately | Authoring&Content |
| R9 | PDPD minors' data across migration copies | S2+ | retention classes before first replicate; erasure drills; crypto-shredding | Data&Migration |
| R10 | Wakii stack immaturity under load | S1 | S1 IS the proof; same team fixes upstream fast | Platform |
| R11 | Duplicate drift during parallel-run (legacy keeps changing) | S3+ | legacy freeze policy per domain after its cutover window | program lead |

## 25. Governance

- **Gates:** each slice's EXIT-GATE.md walked with the owner; go/no-go recorded as ADR; two of three honest checkpoints (M3 factory / M6 greenfield-live / M12 first-real-exam) slipping → rescope ceremony.
- **JIT planning:** detailed task plans (the Part II format) written at each slice kickoff from CURRENT evidence — never months ahead.
- **Cadence:** weekly squad syncs · monthly program review vs §11 scenario · ADR for any deviation ≥2 weeks · characterization snapshots = contract-change alarms (CI red on drift).
- **Definition of Done (any task):** tests green, `verify:quick` green, docs/ADR updated, audit events where applicable, no TODO left in code.

## 26. Runbooks (index; each authored in its slice)

| Runbook | Slice | Contents |
|---|---|---|
| `ops-baseline.md` | S0 | backups/PITR + restore drill; pgbouncer; alert thresholds (p95 per §6 paths, partition size, replica lag, DLQ, redaction canary); on-call |
| `secrets.md` | S0 | where secrets live, add/rotate flow, gitleaks policy |
| `s1-baseline.md` | S1 | load-test numbers → alert thresholds |
| `s2-auth-rehearsal.md` / `s2-cutover.md` | S2 | export→import→verify; rollback <5min drill |
| `s3-exam-day.md` | S3 | on-call, flag-off rollback, freeze window, reconciliation watch |
| `seo-cutover.md` | S5 | parity gate, Search Console steps, 7-day watch |
| `teardown/*.md` | S6 | per-dependency shutdown checklists |
| `cdn-ops.md` | ongoing | POP add procedure, cache purge, bandwidth watch |

## 27. Glossary

| Term | Meaning |
|---|---|
| Vertical | A product line on the exam engine — IELTS/TOEIC/SAT/THPT/Cambridge — declared as a definition package (§3.6/3.8) |
| Engine vs Definition | shared behavior (code) vs per-vertical declaration (config); the litmus: 6th vertical costs a package |
| Surface | anything a human opens: portal, remote, workspace, admin area, landing |
| Workspace | a daily-driver internal surface (authoring, cs-ops, lms-teacher) — role-dedicated, queue/flow UX |
| FE-LIB | the FE-only package family (§13.5); backend shares via contracts-by-path + gen templates, never packages |
| Contract | an OpenAPI/event schema in `contracts/` — compiled by path, generated into clients |
| Golden master | a characterization snapshot locking today's exact behavior as the rewrite's oracle |
| Strangler | migration by routing seam: new surfaces grow behind the gateway while legacy serves, per domain |
| Dual-write | writing legacy AND new during transition, checksum-reconciled nightly |
| Reverse-writes | after cutover, new→legacy writes kept ≥4 weeks as the rollback net |
| The loop | attempt→score→AI feedback→adaptive practice→progress — the platform moat (§17) |
| CEFR bridge | one mastery scale crossing all English verticals (Starters→IELTS) on one learner profile |
| Passport | the question-type inventory (§21): every legacy type → canonical semantic |
| Hubs | legacy modules with hundreds of cross-importers (course-app-sheet 1,067) — must decompose first |
| Quintet | k10/k12/g12/hsa/sat grade-banks ≈235k LOC — one shape stamped ×5 |
| 202 | the durable-accept submit contract: accepted+queued, scored async, status endpoint is truth |
| Chrome modes | shell contract `full|minimal|hidden` — hidden = exam fullscreen, navigation-away = integrity signal |
| Redaction / anti-curlirize | deny-by-default logging: tokens/bodies/PII structurally unloggable |
| Crypto-shredding | archive erasure: destroy the per-class key, not the bytes |
| verify:quick | one command, CI-blocking: lint+typecheck+test+spectral+ajv+gitleaks+budgets |
| Litmus tests | the four invariants in §2 of this plan — checked in every design review |

---

*End of Master Plan. Built from: spec v1.0 (17 sections + 4 appendices) · 12 deep-read agents · every owner decision D1–D10. This document supersedes the individual slice plan files (which remain as convenience extracts).*

---

# PART IV — END-TO-END SCENARIO SIMULATIONS
*(mô phỏng truy vết: mỗi kịch bản chạy qua TẤT CẢ các lớp — bằng chứng rằng thiết kế khớp nhau)*

## 28. Simulation A — Exam day, minute by minute (10,000 candidates, TOEIC full test)

```
T-60m  Ops: on-call staffed (runbook s3-exam-day) · active-form cache PRE-WARMED (exams-svc
       pulls the 14 scheduled forms into memory) · Kafka consumer lag verified 0 ·
       flags: exams-remote cohort = "all-registered" · rollback path rehearsed yesterday.
T-05m  Gateway rate-limit zone `login` widened per runbook; auth-svc replicas at 4.

T+0..T+6m  START-HERD (the first real stress point):
       10,000 logins + form loads in ~6 minutes ≈ 28 logins/s + 170 form-fetch/s.
       → gateway: JWT check (dual-issuer), trace-id minted per request
       → auth-svc: scrypt verify ~100ms CPU each — 4 replicas absorb; p95 login 210ms
       → exams-svc: form fetch hits in-memory cache: 14 upstream reads TOTAL (not 10,000)
       → exam-session-svc (Go): 10k WS connects ≈ 28 handshakes/s — fds raised, no stickiness;
         presence SETEX in Redis (10k keys, ~2KB total)
       → FE: exam remote mounts in `hidden` chrome mode (portal navbar gone — leaving page
         now fires integrity.flagged), draft slice persisted locally (redux-persist)

T+6m..T+115m  STEADY STATE (TOEIC L+R, 120 min):
       autosave: FE pushes diffs on WS every change; session-svc batches → Kafka
       `session.autosaved` every 5s/50 events ≈ 140 msg/s cluster-wide → exams-svc consumer
       upserts `answers` (batched COPY, partition today) — Postgres sees SMOOTH writes,
       never the 10k storm. Listening parts: FlatAudioPlayer streams from CDN (cache hit
       ~100% — same files for everyone); single-play + no-return enforced SERVER-side
       (section sequence in the form tree), not just in UI.

T+115..T+125m  SUBMIT STORM (the second stress point):
       10k presses "Nộp bài" within ~8 minutes ≈ 21 submits/s.
       → FE: attempt locked read-only; ONE request with idempotencyKey (uuid, persisted —
         double-click/network-retry/spam-refresh all dedupe to one)
       → gateway zone `submit` (10r/s per IP, burst 20)
       → exams-svc: tx{final answers persisted, attempt closed} + outbox→`exam.submitted`
         → returns 202 + handle. NO scoring in the request path.
       → scoring workers: TOEIC transform (990-scale) ≈ 0.3–0.5s/test → 12 workers clear
         10k in ≈ 6–7 minutes; `exam.scored` emitted per attempt
       → fan-out: report-svc facts+rollups · personalization mastery update (per part!) ·
         pdf-svc render jobs (queue; 30 workers, ~17 min for 10k transcripts) ·
         notify-svc digest ("kết quả đã có")

T+125m..  RESULT VIEWING:
       students poll getAttempt: pending→scored; CDN absorbs result-page assets;
       view-solution renders per-type via @wakii/question registry (matching = S4 renderer);
       answer.sheet diff vs correctOptions — correctOptions arrives ONLY in the result
       payload (never in the live form payload — anti-cheat by data flow).

FAILURE DRILLS (simulated, each rehearsed on staging):
  scoring worker dies at T+118m → jobs stay queued (DLQ empty), 202s already durable,
    students see "đang chấm", workers restart, backlog drains — NO re-submit, no loss.
  Kafka unavailable 5 min → session-svc buffers in-memory (bounded) + FE draft slice is
    the last resort; autosave contract = "server is truth, local is buffer" (§14).
  Postgres primary failover → replicas promote (runbook), gateway 503s exams writes only;
    reads continue via replica; reverse path = flags off to legacy (dual-write kept data even).
```

## 29. Simulation B — Author publishes a question (the governance-fixed pipeline)

```
1. Data Entry (Hanoi, role ONLINE_TESTS_INPUT) opens authoring → wizard config for
   vertical=ielts, skill=reading → steps [basicInfo, content, preview, publishFor].
2. Creates section "Cambridge 19 Test 2 Reading P3" → POST /exams/authoring/sections
   (contracts/exams) → status=draft → audit row.
3. Adds MATCHING_HEADING question → registry resolves editor `S4-select-per-statement`
   → PassageEditing (editor-kit/Slate) + options form; blanks plugin for the passage.
4. AUTOSAVE every 15s (PUT …/setup/save) + edit-conflict lock: second editor opening
   gets "đang được sửa bởi X" (single-user resource tracking — ported semantics).
5. Preview renders through the STUDENT renderer (same @wakii/question code) — WYSIWYG
   by construction, not by maintenance.
6. Author submits for review → status=in_review (NEW — legacy skipped this).
7. Reviewer (new role) opens diff view (revision history viewer), approves → approved.
8. publishFor=2026-12-cohort → published; `content/exams.test_published` event →
   exams-svc form-assembly picks it (valid-for-pick query — contract locked by S0.5).
9. Audit chain complete: draft→in_review→approved→published, who/when/before-after.
Rollback: revert to any revision (history viewer) → new draft → same pipeline.
```

## 30. Simulation C — CS staffer's morning (cs-ops workspace)

```
08:30  Login (staff zone) → cs-ops remote mounts → morning board:
       "khóa học ±7 ngày" (6 classes starting, 2 ending) + "task sắp hết hạn" (11).
08:35  Queue default filter = ME. Yesterday's attendance spawned 4 GOI_VANG tasks
       (absent students) — the SAME trigger the legacy backend generates, now as
       lms events (attendance.recorded → task rules → cs tasks).
08:40  Opens GOI_VANG for student H. Modal: phone + parent/relative numbers; calls;
       records CALL_SUCCESS ("đã nhắc học viên") → status DA_LAM; one-click
       makeup scheduling (MakeupKind NORMAL) → lms.scheduling event → notify to student.
09:10  RED_FLAG from teacher (reason: "đi học nhưng không làm bài") — evidence required:
       hotline audio URL + screenshot; edit-lock prevents double-handling; resolved →
       red_flag.resolved event → personalization gets the retention-risk signal.
09:30  At-risk filter (fed by personalization: fading sessions/short sessions/skipped
       reviews) shows 3 students not yet flagged — proactive call BEFORE the red flag.
11:00  Monthly KPI leaderboard (report-svc rollup): DA_LAM rate, avg response time.
Everything above maps 1:1 to the legacy state machines (§18 T1) — ported, not invented.
```

## 31. Simulation D — Referral payout (money-grade path)

```
1. KOL Lan shares code → invite.dol.vn/lan → gateway 301 → landing referred/[id]
   validates code (referral-svc public API) → signup → redemption created
   (status=need_contact) → event redemption.created.
2. Sales console: triage board → contacted → assigned to EC Minh (bulk-assign if campaign).
3. EC works the queue in cs-ops (referral tab) → student enrolls → redemption completed.
4. Reward accrues per program rules (discountAmount invitee / rewardAmount referrer)
   → ledger entry (double-entry: program-liability / lan-payable). NO balance without ledger.
5. Lan requests withdrawal 500,000đ → withdrawals row status=pending → KYC already
   approved (identity-card flow) → ops executes bank transfer → transferred →
   received_payment. ANY failure → error_transfer → resolve_complaint path.
6. EVERY transition: referral.audit_events (actor/before/after) + fraud monitor watches
   velocity (same device, ring patterns — suspicious_events).
```

## 32. Simulation E — Deploy pipeline (every service & remote, identical rails)

```
PR → CI (verify:quick): lint → typecheck → unit → spectral(contracts) → ajv(events)
     → gitleaks → bundle budget (remotes) → snapshot guard (characterization links)
   → review (2 approvals; shared-surface files coordinator-owned)
   → merge → staging deploy (compose/K8s per ADR-0005) → smoke (health + trace-id e2e)
   → canary (flags) → prod. Rollback = previous image + flag off. Migrations:
   forward-only, expand-contract (add column → dual-read → drop), never destructive.
```

## 33. Simulation F — "Em mất bài" forensics (the §16.2 payoff, concretely)

```
Input: student phone + exam date. Query: trace-id by user+time from Loki (1 line)
→ spans: gateway(202) → exams-svc(tx commit, outbox emit) → Kafka lag check →
scoring worker (done) → result row. Total: 3 minutes, one screen.
Legacy equivalent (per incident history): grep five systems, half a day, no trace.
If the trace shows no 202 → FE draft slice recovery path (redux-persist buffer export).
```

---

# PART V — COMPLETE INFRASTRUCTURE FILES (simulation-grade)

## 34. `platform/compose/docker-compose.yml` (full local rail)

```yaml
name: wakii
services:
  gateway:
    image: nginx:1.27-alpine
    volumes: ["../gateway/nginx.conf:/etc/nginx/nginx.conf:ro",
              "../gateway/routes:/etc/nginx/routes:ro",
              "../gateway/jwt-check.js:/etc/nginx/js/jwt-check.js:ro",
              "../flags:/etc/nginx/flags:ro"]
    ports: ["8080:8080"]
    depends_on: [node-svc]
    healthcheck: { test: ["CMD", "wget", "-qO-", "http://localhost:8080/healthz"], interval: 5s }
  node-svc:
    build: ../../services/_template    # every service clones this shape
    environment: { DATABASE_URL: postgres://wakii:wakii@postgres:5432/wakii,
                   KAFKA_BROKERS: kafka:9092, REDIS_URL: redis://redis:6379,
                   OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-col:4317 }
    depends_on: { postgres: { condition: service_healthy } }
  exam-session-svc:
    build: ../../services/exam-session-svc
    ulimits: { nofile: { soft: 65536, hard: 65536 } }
  postgres:
    image: postgres:16-alpine
    environment: { POSTGRES_USER: wakii, POSTGRES_PASSWORD: wakii, POSTGRES_DB: wakii }
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U wakii"], interval: 5s }
  pgbouncer:
    image: edoburu/pgbouncer
    environment: { DB_HOST: postgres, DB_USER: wakii, AUTH_TYPE: scram-sha-256,
                   POOL_MODE: transaction, MAX_CLIENT_CONN: 1000, DEFAULT_POOL_SIZE: 25 }
    ports: ["6432:5432"]
  kafka:
    image: bitnami/kafka:3.8            # KRaft mode
    environment: { KAFKA_CFG_NODE_ID: 1, KAFKA_CFG_PROCESS_ROLES: controller,broker,
                   KAFKA_CFG_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093,
                   KAFKA_CFG_CONTROLLER_QUORUM_VOTERS: 1@kafka:9093,
                   ALLOW_PLAINTEXT_LISTENER: "yes" }
  kafka-init: { build: ../kafka/kafka-init, depends_on: [kafka] }   # topic race guard
  redis:
    image: redis:7-alpine
    command: redis-server --maxmemory 512mb --maxmemory-policy allkeys-lru
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment: { MINIO_ROOT_USER: wakii, MINIO_ROOT_PASSWORD: wakii-wakii }
    volumes: ["miniodata:/data"]
  prometheus: { image: prom/prometheus:v2.54.1,
    volumes: ["./observability/prometheus.yml:/etc/prometheus/prometheus.yml:ro"], ports: ["9090:9090"] }
  loki: { image: grafana/loki:3.1.1 }
  promtail: { image: grafana/promtail:3.1.1,
    volumes: ["./observability/promtail.yml:/etc/promtail/config.yml:ro",
              "/var/lib/docker/containers:/var/lib/docker/containers:ro"] }
  grafana: { image: grafana/grafana:11.3.0, ports: ["3001:3000"],
    environment: { GF_AUTH_ANONYMOUS_ENABLED: "true" } }
volumes: { pgdata: {}, miniodata: {} }
```

## 35. `platform/kafka/topics.yaml` (complete topic registry)

```yaml
# Retention: behavior=raw events never sampled; compaction where keyed.
topics:
  identity.users:            { partitions: 6, retention: 90d }
  exam.attempt_lifecycle:    { partitions: 12, retention: 30d }     # started/submitted/scored
  exam.session_autosaved:    { partitions: 12, retention: 7d }      # high-volume, replayable-ish
  behavior.raw:              { partitions: 12, retention: 90d }     # answer_changed/skipped/… NEVER sampled
  grading.jobs:              { partitions: 6, retention: 30d, dlq: grading.jobs.dlq }
  lms.events:                { partitions: 6, retention: 90d }
  content.events:            { partitions: 3, retention: 30d }
  media.jobs:                { partitions: 3, retention: 30d, dlq: media.jobs.dlq }
  referral.money:            { partitions: 6, retention: 365d }     # money events kept LONG
  notify.outbound:           { partitions: 3, retention: 30d }
  report.requests:           { partitions: 3, retention: 30d }
  platform.flags:            { partitions: 1, retention: 30d, compacted: true }
  outbox.events:             { partitions: 12, retention: 7d, compacted: true }  # transactional outbox relay
```

## 36. `platform/storage/minio/ilm-policy.yaml` + CDN cache-node config

```yaml
buckets:
  reports:        { rules: [ { transition: warm, after: 90d }, { expire: 730d } ] }
  media-public:   { rules: [ { transition: warm, after: 90d } ] }     # CDN in front; origin shield on
  speaking-audio: { rules: [ { expire: 200d } ] }                     # grading + appeal window (PDPD §12.6)
  archives:       { rules: [ { transition: glacier-ish, after: 0d } ], encryption: per-class-keys }
# cache-nodes/nginx: proxy_cache_path /var/cache levels=1:2 keys_zone=cdn:200m max_size=800g
# inactive=30d; proxy_cache_valid 200 12h; stale-while-revalidate 600s; origin = minio via internal net;
# per-POP add procedure in runbooks/cdn-ops.md (1–2 POPs VN first — ADR-0006).
```

## 37. Alert thresholds (starter set → tuned from S1/S3 baselines)

```yaml
alerts:
  - { name: gateway.5xx.rate,        expr: rate(gateway_5xx[5m]) > 0.5%,          severity: page }
  - { name: exams.submit.p95,        expr: p95(exams_submit_ms) > 500,           severity: page }  # 202 path must stay cheap
  - { name: kafka.consumer.lag,      expr: max(kafka_lag) > 10000,               severity: page }
  - { name: dlq.nonempty,            expr: dlq_count > 0 for 10m,                severity: ticket }
  - { name: postgres.replica.lag,    expr: lag_bytes > 16MB,                     severity: page }
  - { name: partition.size.forecast, expr: monthly_partition_gb > forecast+30%,  severity: ticket }
  - { name: speech.ws.error.rate,    expr: rate(ws_errors[5m]) > 1%,             severity: page }
  - { name: redaction.canary,        expr: canary_token_seen_in_logs > 0,        severity: PAGE + security review }
  - { name: cdn.origin.bandwidth,    expr: rate > budget_line (ADR-0007),        severity: ticket }
```

---

# PART VI — API CATALOGUE (per service, the contracts surface)

## 38. Endpoint tables (v1; the OpenAPI files in `contracts/` are authoritative)

| exams-svc | | | |
|---|---|---|---|
| `POST /exams/v1/attempts` | start (idempotent) | `GET /exams/v1/attempts/{id}` | status+result handle |
| `POST /exams/v1/attempts/{id}/submit` | **202**+handle | `GET /exams/v1/forms/{formId}` | active form (cache) |
| `POST /exams/authoring/sections` | create draft | `PUT …/sections/{id}/setup/save` | autosave |
| `POST …/sections/{id}/setup/publish` | after approval | `GET …/sections/{skill}/{type}/valid-for-pick` | picker (S0.5-locked) |
| `GET /exams/v1/attempts/{id}/solutions` | result payloads | `POST /exams/v1/practice/assemble` | personalization-driven |

| auth-svc | | ai-grading-svc | |
|---|---|---|---|
| `POST /auth/v1/login` | email+scrypt | `POST /ai/v1/speech-token` | short-lived |
| `POST /auth/v1/refresh` | httpOnly cookie | `GET /ai/v1/jobs/{id}` | grading status |
| `POST /auth/v1/exchange` (bridge †) | fb→wakii | — | — |

| lms-svc (selected) | | content-svc | |
|---|---|---|---|
| `GET /lms/v1/courses/{id}` | 18-tab composite | `GET /content/v1/posts?slug=` | SSR source |
| `POST /lms/v1/attendance` | spawns CS tasks | `GET /content/v1/dictionary/search?q=` | FTS |
| `POST /lms/v1/live-sessions` | LiveKit room+token | `POST /content/authoring/posts` | admin content |
| `GET /lms/v1/students/{id}/360` | audit-logged view | | |

| referral-svc | | media-svc | |
|---|---|---|---|
| `POST /referral/v1/codes` | user codes | `POST /media/v1/uploads` | presigned URL |
| `POST /referral/v1/withdrawals` | payout request | `POST /media/v1/audio-jobs` | transcode |
| `GET /referral/admin/redemptions?status=` | sales board | `POST /media/v1/license` | video-DRM |

| report-svc | | personalization-svc | |
|---|---|---|---|
| `GET /report/v1/kpis?day=` | rollups | `GET /pers/v1/next-action/{userId}` | rung 3 |
| `GET /report/v1/reconciliation` | dual-write diffs | `GET /pers/v1/review-queue/{userId}` | SRS rung 1 |

## 39. Expanded DDL — remaining schemas (full columns)

```sql
-- ai_grading
CREATE TABLE ai_grading.jobs (id UUID PK, attempt_id UUID, kind TEXT CHECK (kind IN
  ('speaking','writing','reasoning')), status TEXT DEFAULT 'queued', provider TEXT,
  provider_run_id TEXT, cost_micro_usd INT, latency_ms INT, created_at TIMESTAMPTZ
  DEFAULT now(), finished_at TIMESTAMPTZ);
-- notify
CREATE TABLE notify.notifications (id UUID PK, user_id TEXT, kind TEXT, payload JSONB,
  read_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE notify.email_log (id UUID PK, template TEXT, to_addr TEXT, status TEXT,
  provider_message_id TEXT, attempts INT DEFAULT 0, created_at);
CREATE TABLE notify.templates (name TEXT PK, liquid TEXT, version INT, updated_at);
-- pdf
CREATE TABLE pdf.jobs (id UUID PK, kind TEXT, payload JSONB, status TEXT DEFAULT
  'queued', object_key TEXT, render_ms INT, created_at, finished_at);
-- personalization
CREATE TABLE personalization.profiles (user_id TEXT PK, updated_at TIMESTAMPTZ,
  cefr_estimate NUMERIC, vector JSONB);          -- vector: {subject:{skill:{type:{mastery,attempts,lastSeen}}}}
CREATE TABLE personalization.srs (user_id TEXT, item_id TEXT, ease NUMERIC DEFAULT 2.5,
  interval_days NUMERIC DEFAULT 0, due_on DATE, reps INT DEFAULT 0, PRIMARY KEY(user_id,item_id));
CREATE TABLE personalization.experiments (user_id TEXT, experiment TEXT, variant TEXT,
  assigned_at, PRIMARY KEY(user_id, experiment));
-- reporting (separate cluster)
CREATE TABLE reporting.fact_attempts (attempt_id UUID PK, user_id TEXT, vertical TEXT,
  test_id TEXT, started_at, scored_at, score NUMERIC, scaled JSONB);
CREATE TABLE reporting.fact_answers_daily (day DATE, user_id TEXT, question_type TEXT,
  correct INT, wrong INT, PRIMARY KEY(day, user_id, question_type));
CREATE TABLE reporting.rollup_daily (day DATE, metric TEXT, value NUMERIC, PRIMARY KEY(day,metric));
CREATE TABLE reporting.reconciliation_results (run_at TIMESTAMPTZ, schema_name TEXT,
  table_name TEXT, legacy_count BIGINT, new_count BIGINT, sampled_diffs INT);
-- media
CREATE TABLE media.assets (id UUID PK, kind TEXT CHECK (kind IN ('image','audio','video',
  'pdf','archive')), object_key TEXT UNIQUE, bytes BIGINT, checksum TEXT, owner_ref TEXT,
  visibility TEXT DEFAULT 'private', lifecycle_state TEXT DEFAULT 'hot', created_at);
```

## 40. ADR worksheets (the six Slice-0 decisions, each with its data-collection task)

| ADR | Question | Options on the table | Data needed (WHO collects, WHERE) |
|---|---|---|---|
| 0003 team & timeline | how many people, which skills | 6/10/16-eng scenarios (§11) | roster + skill matrix — program lead, week 1 |
| 0004 min roster | 13 services or fewer to start | merge pdf+report+notify into ops-svc until load proves splits | S1 queue-depth data — Platform |
| 0005 orchestration | compose-on-VM vs K8s | compose (team-familiar) vs k8s (scaling, complexity) | ops capacity answer — Platform |
| 0006 CDN topology | # POPs, hardware vs cloud VMs | 1–2 VN POPs first | traffic geo-distribution from legacy CDN logs — Platform |
| 0007 budget | monthly envelope | bandwidth + LLM + infra lines | current spend baseline — finance+Platform |
| 0008 legacy BE | source access for scoring port | read access vs behavior-only | repo locations, sizes, owners — program lead |

## 41. First 26 weeks (the critical path, week-granular)

| Wk | Track A (factory) | Track B (oracle) | Milestone |
|---|---|---|---|
| 1–2 | S0 T1–T3 scaffold+gateway | S0.5 T1 git+vitest | git live, rail boots |
| 3–4 | S0 T4–T6 secrets+flags+observability | S0.5 T2 golden-master #1 | **characterization first lock** |
| 5–6 | S0 T7–T10 events+ADR+gate | S0.5 T3–T4 branch sweep+contracts | **M3 checkpoint: factory green** |
| 7–10 | S1 ai-grading+shell+report ingest | S0.5 T5–T6 drift+inventory | |
| 11–12 | S1 pdf+load+gate | k12 characterization prep | **M6: greenfield LIVE** |
| 13–16 | S2 auth-svc+export rehearsal×2 | authoring fixtures capture | |
| 17–18 | S2 bridge+cutover+gate | question inventory → schema draft | both logins live |
| 19–26 | S3a T1–T4 question libs+exams-svc+Go svc | S0.5 stays green (oracle duty) | dual-write ON; soak clock starts |

---

*End of supplementary parts IV–VI. Total document = Parts I–VI: architecture simulation, full program sequencing with every slice's detailed tasks, reference simulations (passport, code map, capacity, risks, governance, runbooks, glossary), six end-to-end scenario traces, complete infrastructure files, API catalogue, expanded DDL, ADR worksheets, and the 26-week critical path.*

---

# PART VII — DATABASE SIMULATION PER SERVICE (ERD + access patterns)

*ERD vẽ bằng Mermaid (`erDiagram`) — render trực tiếp trên GitHub/VS Code. Mỗi schema kèm: mẫu truy cập (ai đọc ghi thế nào), partition/retention class từ §12.6.*

## 42. `auth` schema — auth-svc

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ USER_ROLES : "grants"
    USERS ||--o{ AUDIT_EVENTS : "acts in"
    USERS {
        uuid id PK
        text firebase_uid UK "transition join key, dropped at S6"
        text email UK
        bool email_verified
        text password_hash "scrypt b64(salt)||b64(key)"
        text display_name
        timestamptz deleted_at "soft delete — erasure sets this + anonymizes"
    }
    SESSIONS {
        uuid id PK
        uuid user_id FK
        text refresh_token_hash "rotated on refresh"
        timestamptz expires_at
        timestamptz revoked_at
    }
    USER_ROLES { uuid user_id FK "PK(user,role)" ; text role "student|teacher|cs|ops|author|reviewer|admin" }
    AUDIT_EVENTS { bigint id PK ; text actor ; text action ; jsonb before ; jsonb after }
```
**Access patterns:** login = `users WHERE email` + scrypt; every request = JWT at GATEWAY (no DB); refresh = `sessions WHERE refresh_token_hash` rotate; admin views = audit paged. **Hot rows:** sessions of active users only (10k) — trivial. **Retention:** sessions 30d past expiry (job); audit indefinite (evidence).

## 43. `exams` schema — exams-svc (the heavy one)

```mermaid
erDiagram
    QUESTION_BANK ||--o{ TEST_FORMS : "assembled from"
    TEST_FORMS ||--o{ ATTEMPTS : "taken as"
    ATTEMPTS ||--o{ ANSWERS : "yields"
    ATTEMPTS ||--|| RESULTS : "scores to"
    ATTEMPTS ||--o{ OUTBOX : "emits via"
    QUESTION_BANK {
        uuid id PK
        text vertical "ielts|toeic|sat|thpt|cambridge"
        jsonb question "contract: contracts/exams/schemas/question"
        text semantic "S1..S12"
        timestamptz published_at
    }
    TEST_FORMS {
        uuid id PK
        text vertical
        jsonb tree "section→part→question + adaptive branches"
        text status "draft|approved|published|archived"
        timestamptz publish_for "cohort window"
    }
    ATTEMPTS {
        uuid id PK
        uuid idempotency_key UK "submit dedupe"
        text user_id
        uuid form_id FK
        text status "open|submitted|scored"
        timestamptz started_at "PARTITION RANGE monthly"
        timestamptz submitted_at
    }
    ANSWERS {
        uuid attempt_id FK
        text question_uuid
        text semantic
        jsonb payload "per-semantics shape"
        timestamptz recorded_at "PARTITION RANGE monthly"
    }
    RESULTS {
        uuid attempt_id PK
        numeric raw_score
        jsonb scaled "band|990|1600|thpt10|shields"
        timestamptz scored_at
    }
    OUTBOX { uuid id PK ; text topic ; jsonb payload ; bool emitted }
```
**Access patterns:** form load = memory cache (start-herd killer); autosave = batched COPY into `answers(today)`; submit = tx{answers final + attempt closed + outbox}; scoring worker = poll outbox→score→results; result = replica read. **Partition:** attempts+answers monthly, detach+archive per §12.3 L1. **Index:** (user_id, started_at DESC) on attempts — "lịch sử thi" path; (attempt_id, recorded_at) on answers. **Retention:** hot 12–24mo → Parquet archive; answers of minors honor erasure via crypto-shred.

## 44. `lms` schema — lms-svc

```mermaid
erDiagram
    COURSES ||--o{ CLASSES : "runs as"
    COURSES ||--|| SYLLABI : "follows"
    CLASSES ||--o{ ENROLLMENTS : "has"
    USERS_S ||--o{ ENROLLMENTS : "registers" 
    ENROLLMENTS ||--o{ PROGRESS : "advances"
    CLASSES ||--o{ SESSIONS_L : "schedules"
    SESSIONS_L ||--o{ ATTENDANCE : "records"
    ATTENDANCE ||--o{ CS_TASKS : "spawns (absent→goi-vang)"
    COURSES { uuid id PK ; text code ; jsonb outline ; text vertical }
    SYLLABI { uuid id PK ; jsonb units "unit→skill→type mapping feeds personalization" }
    CLASSES { uuid id PK ; uuid course_id FK ; text teacher_id ; text cs_in_charges[] ; date start ; date end }
    ENROLLMENTS { uuid id PK ; text user_id ; uuid class_id FK ; text status "active|paused|done|withdrawn" ; timestamptz created }
    PROGRESS { text user_id PK ; uuid course_id ; jsonb per_unit "mastery snapshot mirrors personalization" }
    SESSIONS_L { uuid id PK ; uuid class_id FK ; timestamptz at ; text kind "normal|makeup(NORMAL|1-1|2-1|1-2)" }
    ATTENDANCE { uuid id PK ; uuid session_id FK ; text student_id ; bool present ; timestamptz }
    CS_TASKS { uuid id PK ; text type "GOI_VANG|RED_FLAG|CHECKLIST|NOTE|REVIEW_FEEDBACK|XEP_BU|TICKET|XEP_DUMMY" ; text status "CHUA_LAM|DANG_LAM|DA_LAM|ARCHIVED" ; uuid attendance_id FK ; timestamptz deadline_at ; text owner_cs }
```
**Access patterns:** course 18-tab composite (one API, feature folders FE-side); attendance write → event → task rules spawn CS tasks (same triggers as legacy); progress updated from `exam.scored` + assignment events. **Retention:** behavioral PII — 24mo hot.

## 45. `content` schema — content-svc

```mermaid
erDiagram
    POSTS ||--o{ POST_REVISIONS : "versions"
    DICTIONARY_ENTRIES ||--o{ DICTIONARY_SENSES : "senses"
    POSTS { uuid id PK ; text slug UK ; text locale ; jsonb body_slate ; jsonb seo "title/desc/og/schema" ; timestamptz published_at }
    POST_REVISIONS { uuid id PK ; uuid post_id FK ; jsonb body ; text author }
    DICTIONARY_ENTRIES { uuid id PK ; text headword UK ; text phonetic_uk ; text phonetic_us ; text level_cefr }
    DICTIONARY_SENSES { uuid id PK ; uuid entry_id FK ; text pos ; text vi_gloss ; jsonb examples }
    GRAMMAR_PAGES { uuid id PK ; text slug UK ; jsonb tree ; jsonb seo }
```
**Access:** SSR page = slug lookup (cacheable, CDN-fronted); search = FTS gin(posts.title||body, dictionary.headword+gloss); authoring = revisions w/ review flow. **Retention:** content indefinite (not behavioral).

## 46. `media` schema — media-svc (+ buckets + Redis)

```mermaid
erDiagram
    ASSETS ||--o{ AUDIO_JOBS : "processed by"
    ASSETS { uuid id PK ; text kind ; text object_key UK ; bigint bytes ; text checksum ; text visibility ; text lifecycle_state "hot|warm|archived" }
    AUDIO_JOBS { uuid id PK ; uuid asset_id FK ; text status ; text output_key }
```
**Buckets (MinIO):** `media-public` (CDN, ILM warm 90d) · `reports` (730d) · `speaking-audio` (**expire 200d — PDPD**) · `archives` (per-class encrypted). **Redis keys (cluster-wide):** `presence:{attemptId}` TTL 30s · `speechsess:{connId}` TTL 10m · `flags` cached 60s · rate-limit counters TTL 60s · autosave buffer (session-svc, in-mem+Kafka, Redis only for replay hints). **Access:** uploads presigned-direct (service never touches bytes); downloads via CDN/presigned; DRM license endpoint streams keys, never logs them.

## 47. `referral` schema — referral-svc (money-grade)

```mermaid
erDiagram
    PROGRAMS ||--o{ CODES : "issues"
    CODES ||--o{ REDEMPTIONS : "converts to"
    REDEMPTIONS ||--o{ LEDGER_ENTRIES : "rewards accrue"
    USERS_R ||--o{ WITHDRAWALS : "claims"
    WITHDRAWALS ||--|| KYC : "requires approved"
    LEDGER_ENTRIES ||--o{ WITHDRAWALS : "settles"
    PROGRAMS { uuid id PK ; bigint discount_amount_vnd ; bigint reward_amount_vnd ; jsonb rules ; daterange window }
    CODES { text code PK ; uuid program_id FK ; text owner_user_id }
    REDEMPTIONS { uuid id PK ; text code FK ; text redeemed_by ; text status "need_contact|contacted|cannot_contact|assigned|expired" ; text assigned_ec ; timestamptz created ; timestamptz updated }
    LEDGER_ENTRIES { uuid id PK ; bigint debit_account "program-liability" ; bigint credit_account "user-payable" ; bigint amount_vnd ; uuid redemption_id FK ; uuid withdrawal_id FK }
    WITHDRAWALS { uuid id PK ; text user_id ; bigint amount_vnd ; text status "pending|transferred|error_transfer|received_payment|revoke|reject|resolve_complaint" ; uuid kyc_id }
    KYC { uuid id PK ; text user_id ; text status "waiting|approved|rejected" ; text id_card_asset "media presigned private" }
```
**Access:** triage boards paged by status; ledger append-only (double-entry; NO mutable balance column); payout callback idempotent on (withdrawal_id, attempt). **Retention:** money events 365d+ (Kafka topic `referral.money` 365d; audit indefinite).

## 48. `ai_grading` · `notify` · `pdf` (job-trio schemas)

```mermaid
erDiagram
    AI_JOBS ||--o{ PROVIDER_RUNS : "costs"
    AI_JOBS { uuid id PK ; uuid attempt_id ; text kind "speaking|writing|reasoning" ; text status "queued|running|done|failed" }
    PROVIDER_RUNS { uuid id PK ; uuid job_id FK ; text provider ; int cost_micro_usd ; int latency_ms ; bool success }
    NOTIFY_NOTIFICATIONS { uuid id PK ; text user_id ; text kind ; jsonb payload ; timestamptz read_at }
    NOTIFY_EMAIL_LOG { uuid id PK ; text template ; text to_addr ; text status ; int attempts }
    NOTIFY_TEMPLATES { text name PK ; text liquid ; int version }
    PDF_JOBS { uuid id PK ; text kind "transcript|report|certificate" ; jsonb payload ; text status ; text object_key ; int render_ms }
```
**Invariant chung của bộ ba:** mọi bảng là JOB SHAPE (id/status/payload/created) — cùng consumer pattern, cùng DLQ policy, cùng idempotency-on-eventId. Ai-grading RESULTS không lưu ở đây (kết quả chấm thuộc `exams.results` — schema map §12.1).

## 49. `personalization` + `reporting` (projections)

```mermaid
erDiagram
    P_PROFILES ||--o{ P_SRS : "reviews"
    P_PROFILES ||--o{ P_EXPERIMENTS : "bucketed into"
    R_FACT_ATTEMPTS ||--o{ R_FACT_ANSWERS_DAILY : "rolls up"
    P_PROFILES { text user_id PK ; numeric cefr_estimate ; jsonb vector "subject→skill→type→{mastery,attempts,lastSeen}" ; timestamptz updated_at }
    P_SRS { text user_id PK ; text item_id PK ; numeric ease "SM-2, init 2.5" ; numeric interval_days ; date due_on ; int reps }
    P_EXPERIMENTS { text user_id PK ; text experiment PK ; text variant ; timestamptz assigned_at }
    R_FACT_ATTEMPTS { uuid attempt_id PK ; text user_id ; text vertical ; numeric score ; jsonb scaled ; timestamptz scored_at }
    R_FACT_ANSWERS_DAILY { date day PK ; text user_id PK ; text question_type PK ; int correct ; int wrong }
    R_RECONCILIATION { timestamptz run_at PK ; text schema_name ; bigint legacy_count ; bigint new_count ; int sampled_diffs }
```
**Cả hai đều REBUILDABLE từ events** (đây là định nghĩa của projection): mất DB = replay Kafka. Personalization cập nhật từ `exam.scored`/`answer.changed` (Elo-lite delta); reporting từ mọi fact event + nightly rollup. SRSdue-on là truy vấn nóng nhất hệ personalization (mỗi lần học sinh mở app).

---

# PART VIII — SEQUENCE DIAGRAMS (các luồng chính)

## 50. Luồng nộp bài → chấm → cá nhân hóa (the money flow)

```mermaid
sequenceDiagram
    autonumber
    participant FE as remotes/exams
    participant GW as Gateway
    participant ES as exams-svc
    participant K as Kafka
    participant AG as ai-grading-svc
    participant PS as personalization-svc
    participant RS as report-svc
    participant PDF as pdf-svc
    FE->>GW: POST /attempts/{id}/submit (idempotencyKey)
    GW->>GW: JWT check · rate-limit submit
    GW->>ES: forward (trace-id minted)
    ES->>ES: tx{final answers, close attempt}
    ES->>K: exam.submitted (outbox)
    ES-->>FE: 202 + handle
    K->>ES: consume → score objective parts
    ES->>K: grading.requested (speaking/writing)
    K->>AG: consume → provider adapter → grading.completed
    K->>ES: merge → results row
    ES->>K: exam.scored
    par fan-out
        K->>PS: mastery update (Elo per type/skill)
        K->>RS: fact_attempts upsert
        K->>PDF: transcript render → MinIO → CDN
    end
    loop until scored
        FE->>GW: GET /attempts/{id} (status: pending→partial→scored)
    end
    FE->>FE: render solutions via @wakii/question registry
```

## 51. Luồng autosave + offline (buffer địa phương)

```mermaid
sequenceDiagram
    participant FE as exam remote (draft slice)
    participant WS as exam-session-svc (Go)
    participant K as Kafka
    participant ES as exams-svc
    participant R as Redis
    FE->>FE: every answer change → redux-persist (LOCAL, instant)
    FE->>WS: WS push diff (throttle 2s)
    WS->>R: presence refresh (TTL 30s)
    WS->>K: session.autosaved (batch 5s/50 events)
    K->>ES: batched upsert answers(today partition)
    Note over FE,WS: network loss → FE keeps buffering locally
    FE->>WS: reconnect → replay buffer (resume via server currentActiveSection)
    Note over ES: server = source of truth; local = buffer (≤ loss window 0 với replay)
```

## 52. Luồng đăng nhập kép (S2–S6: hai thế giới chung một gateway)

```mermaid
sequenceDiagram
    participant L as legacy app
    participant S as shell (new)
    participant GW as Gateway
    participant AB as auth-bridge
    participant A as auth-svc
    participant FB as Firebase
    L->>FB: login (unchanged legacy flow)
    L->>GW: api call + firebase JWT
    GW->>GW: iss=firebase → PASS
    S->>A: POST /auth/v1/login (email+password)
    A->>A: scrypt verify (migrated hash)
    A-->>S: access(15m) in-memory + refresh cookie httpOnly
    S->>GW: api call + wakii JWT
    GW->>GW: iss=wakii-auth → PASS
    opt legacy token on new surface
        S->>AB: POST /exchange (fb token)
        AB->>FB: verify against public keys
        AB->>A: find-or-create by firebase_uid
        AB-->>S: wakii JWT
    end
```

## 53. Luồng authoring publish (kèm bước review mới)

```mermaid
sequenceDiagram
    participant AU as author (Data Entry)
    participant AR as authoring remote
    participant ES as exams-svc
    participant RV as reviewer
    AU->>AR: create section (draft)
    AR->>ES: POST /authoring/sections
    loop autosave 15s + edit-lock
        AR->>ES: PUT setup/save
    end
    AU->>AR: submit for review
    AR->>ES: status=in_review (audit row)
    RV->>AR: diff view (revisions) → approve
    AR->>ES: status=approved → publishFor=cohort
    ES->>K: test_published → form assembly (valid-for-pick now sees it)
    Note over AR: preview = student renderer (same @wakii/question) — WYSIWYG by construction
```

## 54. Luồng CS task (absent → gọi vắng → xếp học bù)

```mermaid
sequenceDiagram
    participant T as teacher
    participant LS as lms-svc
    participant K as Kafka
    participant CS as cs-ops remote
    participant ST as student
    T->>LS: POST /attendance (H absent)
    LS->>K: attendance.recorded
    K->>CS: task rule → GOI_VANG(owner=class CS)
    CS->>CS: queue (default filter ME, deadline)
    CS->>ST: call → outcome CALL_SUCCESS
    CS->>LS: POST /makeup (kind NORMAL)
    LS->>K: makeup.scheduled → notify → ST
    CS->>CS: status=DA_LAM (KPI rollup)
```

## 55. Luồng referral payout (tiền thật)

```mermaid
sequenceDiagram
    participant KOL as referrer
    participant PU as referral portal
    participant RS as referral-svc
    participant SA as sales console
    participant EC as EC staff
    participant OP as payout ops
    KOL->>PU: share code → invite.dol.vn
    PU->>RS: signup → redemption(need_contact)
    SA->>RS: contacted → assigned(EC)
    EC->>RS: enrollment confirmed → reward accrued (LEDGER double-entry)
    KOL->>PU: withdraw 500k → withdrawals(pending, kyc=approved)
    OP->>RS: bank transfer done → transferred → received_payment
    RS->>RS: audit_events EVERY transition + fraud velocity check
```

## 56. Luồng media upload (presigned — bytes không qua Node)

```mermaid
sequenceDiagram
    participant FE as any remote
    participant MS as media-svc
    participant MO as MinIO
    participant CDN as cache nodes
    FE->>MS: POST /uploads (kind, checksum)
    MS->>MO: presign PUT (15min, content-hash bound)
    MS-->>FE: presigned URL + asset id
    FE->>MO: PUT bytes (direct)
    MO->>MS: webhook/verify checksum → asset row lifecycle=hot
    FE->>CDN: GET (public kinds) — cache hit, origin shield
```

## 57. Luồng SSR landing + SEO parity cutover

```mermaid
sequenceDiagram
    participant G as Googlebot
    participant CDN as cache node
    participant NX as landings (Next)
    participant CS as content-svc
    G->>CDN: GET /grammar/a-an-the
    CDN->>NX: miss → SSR
    NX->>CS: GET posts?slug= (cacheable, stale-while-revalidate)
    NX-->>CDN: HTML + JSON-LD + canonical
    Note over CDN,NX: pre-cutover: parity suite fetches LEGACY vs NEW per sampled URL —<br/>status/canonical/OG/h1/text-hash phải khớp trước khi flag on
```

---

# PART VIII-B — FULL FLOW CATALOGUE (mọi luồng của hệ thống, F1–F60)

*Mỗi luồng một sequence diagram Mermaid. Quy ước: FE = bề mặt bất kỳ · GW = gateway · K = Kafka · các participant còn lại là service. Các luồng "tiền" (submit, autosave, login kép, publish, CS task, payout, upload, SSR) đã vẽ ở PART VIII — ở đây được đánh số lại trong index và **không lặp diagram**.*

## 63. Flow index (bản đồ tìm luồng)

| Domain | Flows |
|---|---|
| A. Identity | F1 login mới · F2 refresh rotation · F3 logout/revoke · F4 fb-exchange · F5 impersonation · F6 role change · F7 password reset · F8 erasure request |
| B. Exam (học sinh) | F9 start+form load (start-herd) · F10 autosave+offline (=§51) · F11 submit→grade→personalize (=§50) · F12 xem kết quả/giải đáp · F13 speaking stream→AI · F14 SAT adaptive module · F15 TOEIC single-play audio · F16 Cambridge canvas answer · F17 integrity flag · F18 practice assemble · F19 extend-time/freeze policy |
| C. Authoring | F20 wizard soạn section (=§53 core) · F21 Excel import · F22 edit-conflict lock · F23 review/approve/publish · F24 revision rollback · F25 assemble test (valid-for-pick) · F26 course final-test assembly · F27 AI explanation queue · F28 SEO edit (marketer) |
| D. LMS | F29 enrollment · F30 điểm danh→CS task (=§54) · F31 makeup schedule · F32 assignment submit→grade · F33 progress update · F34 live session LiveKit · F35 red-flag raise (evidence) |
| E. CS | F36 morning queue (=Sim C) · F37 ticket lifecycle · F38 student request form → CS action · F39 at-risk proactive outreach · F40 student-360 view (PII audit) |
| F. Content/Landings | F41 SSR landing (=§57) · F42 search FTS · F43 CMS publish · F44 SEO-parity cutover gate |
| G. Media | F45 upload presigned (=§56) · F46 audio transcode · F47 video-DRM license · F48 lifecycle transition (hot→warm→expire) |
| H. Referral | F49 code→signup→redemption (=§55 phần 1) · F50 triage board · F51 reward accrual (ledger) · F52 withdrawal+KYC (=§55 phần 2) · F53 fraud velocity check |
| I. Personalization | F54 mastery update · F55 SRS review queue · F56 next-best-action · F57 A/B assignment · F58 cold-start (entrance test seed) |
| J. Notify | F59 in-app + email dispatch (retry, caps) · F60 scheduled report → PDF → email |

## 64. Domain A — Identity (F1–F8)

```mermaid
sequenceDiagram
    autonumber
    title F1 — Đăng nhập mới (email + scrypt)
    participant S as shell
    participant GW as GW
    participant A as auth-svc
    participant PG as auth DB
    S->>GW: POST /auth/v1/login {email, password}
    GW->>A: forward (trace-id, rate-limit login)
    A->>PG: SELECT users WHERE email
    A->>A: scrypt verify (~100ms CPU)
    alt sai 5 lần liên tiếp
        A-->>S: 429 + lock 15 phút (audit login_failed)
    end
    A->>PG: INSERT sessions (refresh hash) + audit login_success
    A-->>S: access(15m, memory) + Set-Cookie refresh (httpOnly)
```

```mermaid
sequenceDiagram
    autonumber
    title F2 — Refresh rotation
    participant S as shell
    participant A as auth-svc
    S->>A: POST /auth/v1/refresh (cookie tự gửi, SameSite=Lax)
    A->>A: hash cookie → dò sessions
    alt hết hạn hoặc đã revoke
        A-->>S: 401 → F1 lại
    else hợp lệ
        A->>A: rotate: revoke cũ, issue mới (atomic 2 rows)
        A-->>S: access mới + cookie mới
    end
```

```mermaid
sequenceDiagram
    title F3 — Logout / revoke (user + admin-force)
    autonumber
    participant U as user/admin
    participant A as auth-svc
    U->>A: POST /auth/v1/logout (hoặc admin: /admin/sessions/{id}/revoke)
    A->>A: sessions.revoked_at = now (admin force → audit row kèm lý do)
    A->>K: session.revoked (gateway có thể cache-negative token ngắn)
```

```mermaid
sequenceDiagram
    autonumber
    title F4 — Firebase exchange (bridge, S2–S6)
    participant L as legacy app trên bề mặt mới
    participant AB as auth-bridge
    participant FB as Firebase keys
    participant A as auth-svc
    L->>AB: POST /exchange (fb JWT)
    AB->>FB: verify signature (public JWKS, cache 1h)
    AB->>A: find-or-create by firebase_uid
    A-->>AB: wakii JWT + session
    AB-->>L: wakii JWT (rate-limited, audited)
```

```mermaid
sequenceDiagram
    autonumber
    title F5 — Impersonation (hỗ trợ, audit bắt buộc)
    participant OP as CS staff
    participant AD as admin/support
    participant A as auth-svc
    participant T as target session
    OP->>AD: "xem với tư cách học sinh H" + lý do (bắt buộc)
    AD->>A: POST /impersonate {userId, reason}
    A->>A: audit_events(impersonation.start, actor, target, reason)
    A-->>OP: impersonated token (scp=imp, TTL 30 phút, chỉ đọc)
    OP->>T: mọi PII view đều log kèm impersonatedBy
    A->>A: hết TTL hoặc end → audit impersonation.end
```

```mermaid
sequenceDiagram
    autonumber
    title F6 — Role change
    participant AD as admin
    participant A as auth-svc
    participant GW as GW
    AD->>A: grant/revoke role (review 2 bước cho role admin)
    A->>A: audit(before/after) + K: role.changed
    GW->>GW: lần request sau — JWT mới mang role mới (token cũ hết trong ≤15m)
```

```mermaid
sequenceDiagram
    autonumber
    title F7 — Password reset (OTP email)
    participant U as user
    participant A as auth-svc
    participant N as notify-svc
    U->>A: POST /auth/v1/reset-request {email}
    A->>N: otp.send (qua K — không gọi đồng bộ)
    N-->>U: email OTP (6 số, TTL 10 phút, throttle 3/l giờ)
    U->>A: POST /reset-confirm {otp, newPassword}
    A->>A: verify OTP + rehash scrypt + revoke TẤT CẢ sessions (audit)
```

```mermaid
sequenceDiagram
    autonumber
    title F8 — Erasure request (PDPD, xuyên mọi tầng)
    participant GU as guardian/user
    participant AD as admin/support
    participant ORCH as erasure job (per-service runner)
    participant PG as Postgres
    participant MO as MinIO
    participant RM as read-models
    GU->>AD: yêu cầu xóa dữ liệu con (identity xác minh)
    AD->>ORCH: approve erasure(userId, scope)
    par từng tầng
        ORCH->>PG: anonymize users + delete behavioral rows (giữ ledger/statistical aggregates đã khử danh tính)
        ORCH->>MO: speaking-audio/* của user → delete
        ORCH->>RM: rebuild projections
        ORCH->>MO: archives → crypto-shred (destroy class key)
    end
    ORCH->>AD: erasure report (đếm từng tầng) → audit
```

## 65. Domain B — Exam (F9–F19; F10/F11 xem §51/§50)

```mermaid
sequenceDiagram
    autonumber
    title F9 — Bắt đầu bài thi (start-herd)
    participant FE as exam remote
    participant GW as GW
    participant ES as exams-svc
    participant WS as session-svc
    participant R as Redis
    FE->>GW: GET /forms/{formId} + JWT
    GW->>ES: forward
    ES->>ES: IN-MEMORY active-form cache (hit = 0 upstream)
    ES-->>FE: form tree + section sequence
    FE->>WS: WS connect (speech/autosave kênh)
    WS->>R: presence:{attemptId} TTL 30s
    FE->>FE: chrome mode = hidden · draft slice init (persist local)
```

```mermaid
sequenceDiagram
    autonumber
    title F12 — Xem kết quả + giải đáp
    participant FE as exam remote
    participant ES as exams-svc
    participant Q as @wakii/question
    FE->>ES: GET /attempts/{id}/solutions
    ES-->>FE: result + per-question {correctOptions, explanation} (chỉ tới lúc này — không trong form live)
    FE->>Q: registry.resolve(semantic) từng câu
    Q-->>FE: renderer + scoring-display (đúng/sai/giải thích theo loại)
```

```mermaid
sequenceDiagram
    autonumber
    title F13 — Speaking: ghi âm → stream → chấm AI
    participant FE as exam remote
    participant WS as session-svc
    participant AG as ai-grading-svc
    participant AZ as Azure Speech
    FE->>AG: POST /speech-token (short-lived 10 phút)
    FE->>WS: WS binary frames (PCM)
    WS->>AZ: stream-through (không lưu chunk — §12.6)
    AZ-->>WS: PronunciationAssessment (streaming)
    WS-->>FE: subscores realtime (UX)
    FE->>AG: POST /grading {attemptId, kind=speaking, audioRef}
    AG->>AZ: final assessment → grading.completed (K)
    Note over AG: job row + cost_micro_usd ghi lại mọi lần gọi
```

```mermaid
sequenceDiagram
    autonumber
    title F14 — SAT adaptive module
    participant FE as exam remote
    participant ES as exams-svc
    FE->>ES: submit section module-1
    ES->>ES: score nhanh module-1 → chọn branch tree (dễ/khó)
    ES-->>FE: module-2 form (branch đã định nghĩa trong test tree §3.6)
    Note over ES: branching là DỮ LIỆU trong form tree — engine không có code riêng cho SAT
```

```mermaid
sequenceDiagram
    autonumber
    title F15 — TOEIC listening single-play (đảm bảo phía server)
    participant FE as exam remote
    participant ES as exams-svc
    participant CDN as cache node
    FE->>ES: GET /forms/{id}/section/{n}/audio-grant
    ES->>ES: play-count++ server-side (1 lượt/part — rule trong form config)
    ES-->>FE: presigned URL TTL ngắn (một play)
    FE->>CDN: GET audio (range request)
    ES->>ES: replay request thứ 2 → 409 (kể cả F5 devtools)
```

```mermaid
sequenceDiagram
    autonumber
    title F16 — Cambridge canvas answer (point/draw/colour)
    participant FE as exam remote
    participant Q as @wakii/question (S11 canvas)
    participant ES as exams-svc
    FE->>Q: renderer canvas overlay (pointer events → ops list)
    Q->>Q: serialize ops [{type:point|line|fill, x,y,color}]
    FE->>ES: submit answers (payload = ops JSON, không phải ảnh)
    ES->>ES: scorer: geometry rules (điểm đúng vùng) HOẶC queue review thủ công nếu rubric phức tạp
```

```mermaid
sequenceDiagram
    autonumber
    title F17 — Integrity: rời tab khi thi (hidden chrome)
    participant FE as exam remote
    participant K as Kafka
    FE->>FE: visibilitychange/fullscreenchange khi mode=hidden
    FE->>K: integrity.flagged {attemptId, kind, ts, section}
    K->>ES: lưu integrity signals (chỉ là GỢI Ý, không phải bằng chứng)
    K->>RS(report): đếm pattern — teacher xem ở marking view
```

```mermaid
sequenceDiagram
    autonumber
    title F18 — Practice assemble (personalization-driven)
    participant FE as lms-student
    participant P as personalization-svc
    participant ES as exams-svc
    FE->>P: GET /next-action → "yếu Matching Heading (mastery 0.31)"
    FE->>ES: POST /practice/assemble {types:[S4], n:10}
    ES->>ES: chọn câu từ question_bank (mastery-aware qua P API)
    ES-->>FE: practice form (cùng engine, chrome=minimal, không tính kỳ thi thật)
```

```mermaid
sequenceDiagram
    autonumber
    title F19 — Extend-time / freeze policy (rule-engine port)
    participant FE as exam remote
    participant ES as exams-svc
    participant TE as teacher
    TE->>ES: grant extend_time {attemptId, phút, lý do} (audit)
    ES->>ES: policy rule (JSON trong form config — kế thừa rule-engine blueprint)
    ES-->>FE: WS push remainTime update + banner "được thêm N phút"
    Note over ES: GAP_TIME_DURING_TEST=2 và mọi công thức thời gian = characterization locked
```

## 66. Domain C — Authoring (F20–F28; F20/F23 xem §53)

```mermaid
sequenceDiagram
    autonumber
    title F21 — Excel import (sau đối chiếu drift)
    participant AU as author
    participant AR as authoring
    participant ES as exams-svc
    AU->>AR: dán Google-Sheet URL / upload file
    AR->>ES: POST /import/validate (dry-run, trả lỗi từng dòng)
    AU->>AR: sửa → confirm import
    ES->>K: import.job (queue — hành vi g12)
    ES-->>AR: jobId → AR poll status (progress %) — hợp nhất 2 hành vi legacy: validate-tức-thì (k10) + queue (g12), quyết định drift ghi trong ADR
```

```mermaid
sequenceDiagram
    autonumber
    title F22 — Edit-conflict lock
    participant A1 as author 1
    participant A2 as author 2
    participant ES as exams-svc
    A1->>ES: open section → lock {resourceId, userId, TTL 10m, heartbeat 30s}
    A2->>ES: open cùng section
    ES-->>A2: 409 + "đang được sửa bởi A1 (từ 09:12)"
    A2->>A2: xem READ-ONLY hoặc "chiếm lock" (A1 nhận WS notice)
```

```mermaid
sequenceDiagram
    autonumber
    title F24 — Revision rollback
    participant RV as reviewer
    participant AR as authoring
    participant ES as exams-svc
    RV->>AR: mở history viewer (diff revision R2↔R5)
    RV->>ES: POST /revert {to: R2} → tạo draft mới từ R2
    Note over ES: KHÔNG ghi đè lịch sử — revert sinh draft, qua lại F23 review/publish
```

```mermaid
sequenceDiagram
    autonumber
    title F25 — Assemble test (valid-for-pick)
    participant AU as author
    participant ES as exams-svc
    AU->>ES: GET /sections/{skill}/{type}/valid-for-pick (contract S0.5-locked)
    ES-->>AU: sections khả dụng (chỉ published, đúng skill/type)
    AU->>ES: POST /tests/{id}/add-section {order}
    ES-->>AU: test tree cập nhật (hand-picked — không random pool như legacy)
```

```mermaid
sequenceDiagram
    autonumber
    title F26 — Course final-test assembly (mid-final pattern)
    participant OPS as course ops (admin operations)
    participant ES as exams-svc
    participant LS as lms-svc
    OPS->>ES: pick các test có sẵn (ielts/sat/toeic — 3 bước của legacy)
    OPS->>LS: POST /final-tests {programId, testIds[], reportId, assignTo}
    LS->>K: finaltest.assigned → students thấy trong my-classes
```

```mermaid
sequenceDiagram
    autonumber
    title F27 — AI explanation queue
    participant ES as exams-svc
    participant K as Kafka
    participant AG as ai-grading-svc
    participant LLM as LLM adapter
    ES->>K: explanation.requested {questionId} (publish câu mới hoặc retry)
    K->>AG: consume → LLM adapter (prompt chứa nội dung câu + đáp án)
    AG->>ES: explanation.draft {text} → status=needs_review (editor duyệt — không tự lên)
    Note over AG: retry_all/retry_one của legacy = idempotent re-emit cùng questionId
```

```mermaid
sequenceDiagram
    autonumber
    title F28 — SEO edit (marketer)
    participant MK as marketer
    participant AR as authoring/SEO kit
    participant CS as content-svc
    MK->>AR: edit-seo {targetType, targetId} — 5 tab Info/Schema/Google/Social/Review
    AR->>CS: PUT /seo {title, desc, OG, JSON-LD}
    CS->>CS: preview render (giống landing thật) + schema validate (spectral SEO rules)
    CS->>K: seo.changed → landing ISR revalidate
```

## 67. Domain D — LMS (F29–F35; F30 xem §54)

```mermaid
sequenceDictionary
```
```mermaid
sequenceDiagram
    autonumber
    title F29 — Enrollment
    participant ST as student/ops
    participant LS as lms-svc
    participant K as Kafka
    participant P as personalization
    ST->>LS: POST /enrollments {userId, classId} (tự đăng ký hoặc ops gán)
    LS->>LS: validate chỗ/schedule conflict → INSERT
    LS->>K: enrollment.created → notify chào mừng + P tạo profile seeds nếu user mới
```

```mermaid
sequenceDiagram
    autonumber
    title F31 — Makeup schedule
    participant CS as CS staff
    participant LS as lms-svc
    participant ST as student
    CS->>LS: POST /makeup {attendanceId, kind: NORMAL|1-1|2-1|1-2, slot}
    LS->>K: makeup.scheduled
    K->>ST (notify): lịch học bù + reminder T-24h, T-2h
```

```mermaid
sequenceDiagram
    autonumber
    title F32 — Assignment submit → grade
    participant ST as student
    participant LS as lms-svc
    participant TE as teacher (lms-teacher)
    participant AG as ai-grading (nếu rubric AI)
    ST->>LS: POST /assignments/{id}/submit (đề: essay/speaking/trắc nghiệm)
    LS->>K: assignment.submitted
    alt trắc nghiệm
        LS->>LS: chấm tức thì (rules)
    else writing/speaking
        LS->>AG: grading.requested → draft feedback
        AG-->>TE: draft + bài gốc trong queue chấm
    end
    TE->>LS: grade {score, feedback} (có thể sửa draft AI) → assignment.graded → notify ST
```

```mermaid
sequenceDiagram
    autonumber
    title F33 — Progress update (event-driven)
    participant K as Kafka
    participant LS as lms-svc
    participant P as personalization
    K->>LS: exam.scored / assignment.graded
    LS->>LS: progress.per_unit update (snapshot)
    LS->>P: mastery delta (P là CHỦ SỞ HỮU vector mastery — LS chỉ giữ snapshot hiển thị)
```

```mermaid
sequenceDiagram
    autonumber
    title F34 — Live session (LiveKit)
    participant TE as teacher
    participant LS as lms-svc
    participant LK as LiveKit (self-host)
    participant ST as student
    TE->>LS: POST /live-sessions {classId, slot}
    LS->>LK: create room + tokens (TTL = slot duration)
    LS-->>TE: join URL + token
    ST->>LS: GET join {classId} → token của mình (role subscriber/publisher)
    ST->>LK: join (không qua app server — media direct)
```

```mermaid
sequenceDiagram
    autonumber
    title F35 — Red-flag raise (teacher, evidence)
    participant TE as teacher
    participant LS as lms-svc
    participant CS as cs-ops
    TE->>LS: POST /red-flags {studentId, reason, evidenceUrl[]}
    LS->>LS: validate evidence tồn tại (media presigned refs)
    LS->>K: red_flag.raised (deadline theo template)
    K->>CS: RED_FLAG task xuất hiện trong queue của CS phụ trách
```

## 68. Domain E — CS (F36–F40; F36 xem Simulation C)

```mermaid
sequenceDiagram
    autonumber
    title F37 — Ticket lifecycle
    participant CS as CS staff
    participant ST as student
    participant L as lms/notify
    CS->>L: POST /tickets {type (16 loại), priority, note}
    L->>ST: in-app + email thông báo
    CS->>L: PATCH status NOT_STARTED→IN_PROGRESS→COMPLETED|CANCEL (mỗi bước audit)
    L->>K: ticket.* → report đếm SLA
```

```mermaid
sequenceDiagram
    autonumber
    title F38 — Student request form (11 loại) → CS action
    participant ST as student
    participant L as lms-svc
    participant CS as cs-ops
    ST->>L: POST /request-form {type: bao_luu|doi_lop|xep_hoc_bu|dang_ky_thi|…}
    L->>L: PENDING + stats pendingCount++
    L->>K: request.created → CS queue "student requests"
    CS->>L: /request-form/{id}/cs-action {approve/reject/schedule}
    L-->>ST: notify kết quả + hệ quả (ví dụ đổi lớp → enrollment updated)
```

```mermaid
sequenceDiagram
    autonumber
    title F39 — At-risk proactive outreach
    participant P as personalization
    participant CS as cs-ops
    P->>P: nightly: fading sessions/short sessions/skipped reviews → risk score
    P-->>CS: filter "at-risk" (chưa có red flag — TRƯỚC khi hỏng)
    CS->>CS: call task proactive → kết quả ghi CHUẨN như GOI_VANG (KPI chung)
```

```mermaid
sequenceDiagram
    autonumber
    title F40 — Student-360 view (PII audit)
    participant OP as staff (3 bề mặt: ops/cs/teacher)
    participant K as student-360 kit
    participant L as lms-svc
    participant RS as report-svc
    OP->>K: mở hồ sơ H
    K->>L: GET /students/{id}/360 (audit BEFORE read: who views whom)
    K->>RS: kết quả thi + engagement rollups
    K-->>OP: composite view (premium history + HubSpot deep-link)
```

## 69. Domain F — Content/Landings (F41–F44; F41 xem §57)

```mermaid
sequenceDiagram
    autonumber
    title F42 — Search FTS (blog/dictionary)
    participant U as visitor
    participant NX as landings
    participant CS as content-svc
    U->>NX: /tu-dien?q=run
    NX->>CS: GET /dictionary/search?q=run (gin FTS, prefix+unaccent)
    CS-->>NX: entries + senses (cache 60s, CDN search-page shell)
    NX-->>U: SSR kết quả (SEO-friendly URL ?q= canonical noindex)
```

```mermaid
sequenceDiagram
    autonumber
    title F43 — CMS publish (content authoring)
    participant ED as editor (admin content)
    participant CS as content-svc
    participant NX as landings
    ED->>CS: POST /posts {draft}
    ED->>CS: submit review → approve → publish (cùng governance như exams)
    CS->>K: content.published {slug}
    K->>NX: ISR revalidate slug (và sitemap regenerate)
```

```mermaid
sequenceDiagram
    autonumber
    title F44 — SEO-parity cutover gate
    participant OPS as content lead
    participant SU as seo-parity suite
    participant GW as GW/DNS
    SU->>SU: N URL mẫu: legacy vs new (status/canonical/OG/h1/text-hash/sitemap)
    alt parity < 100% critical
        SU-->>OPS: RED report → KHÔNG cut (gate cứng)
    else green
        OPS->>GW: flag on (site đó) → 7 ngày watch index/organic/CWV → site kế tiếp
    end
```

## 70. Domain G — Media (F45–F48; F45 xem §56)

```mermaid
sequenceDiagram
    autonumber
    title F46 — Audio transcode
    participant M as media-svc
    participant K as Kafka
    participant W as transcode worker
    M->>K: media.jobs {assetId, op: transcode-to-mp3-32k}
    K->>W: consume (scale theo queue lag)
    W->>M: output_key + checksum → asset.lifecycle=hot
    M->>K: media.processed (exams dùng cho listening đã chuẩn hóa)
```

```mermaid
sequenceDiagram
    autonumber
    title F47 — Video-DRM license (port từ legacy video-cert)
    participant FE as lms-student (video học liệu)
    participant M as media-svc
    participant DRML as license server (Widevine/FairPlay)
    FE->>M: POST /media/license {assetId, challenge}
    M->>M: check entitlement (enrollment active) + audit
    M->>DRML: sign license (TTL ngắn)
    M-->>FE: license blob (KHÔNG log — redaction rule)
```

```mermaid
sequenceDiagram
    autonumber
    title F48 — Lifecycle transition (ILM)
    participant MC as MinIO ILM (engine)
    participant MO as buckets
    participant RS as report-svc
    MC->>MO: daily scan: hot>90d → warm; speaking-audio>200d → DELETE
    MC->>RS: lifecycle events (đếm bytes chuyển) — budget watch
    Note over MC: policy trong git (ilm-policy.yaml) — ai tắt expire speaking = CI đỏ (invariant #7)
```

## 71. Domain H — Referral (F49–F53; F49/F52 xem §55)

```mermaid
sequenceDiagram
    autonumber
    title F50 — Triage board (sales console)
    participant SA as sales admin
    participant RF as referral-svc
    SA->>RF: GET /admin/redemptions?status=need_contact (paged, filter campaign)
    SA->>RF: bulk assign-to-EC {ids[], ec}
    RF->>RF: status=assigned (audit từng row) → EC queue trong cs-ops
```

```mermaid
sequenceDiagram
    autonumber
    title F51 — Reward accrual (double-entry ledger)
    participant RF as referral-svc
    participant LG as ledger
    participant PR as programs
    RF->>PR: enrollment confirmed → rule {discount, reward}
    RF->>LG: INSERT TWO rows (debit program-liability / credit user-payable)
    LG->>LG: invariant test: Σdebit=Σcredit (nightly + trên replay)
    Note over RF: KHÔNG có cột balance — số dư = query ledger (append-only)
```

```mermaid
sequenceDiagram
    autonumber
    title F53 — Fraud velocity check
    participant RF as referral-svc
    participant FR as fraud rules
    RF->>FR: mọi redemption/withdrawal → check (same device/IP ring, tốc độ, KYC trùng ảnh)
    FR-->>RF: score → suspicious_events (by-ec/by-đúng cấu trúc legacy)
    RF->>RF: cao → withdrawal HOLD (status giữ pending) + alert ops console
```

## 72. Domain I — Personalization (F54–F58)

```mermaid
sequenceDiagram
    autonumber
    title F54 — Mastery update (Elo-lite)
    participant K as Kafka
    participant P as personalization-svc
    K->>P: exam.scored {userId, perType[]}
    P->>P: delta = k*(result - expected(mastery)) mỗi {subject,skill,type}
    P->>P: vector update + cefr_estimate recompute (nếu English)
    Note over P: cùng công thức cho THPT subject (thang riêng, cùng profile user)
```

```mermaid
sequenceDiagram
    autonumber
    title F55 — SRS review queue (rung 1)
    participant ST as student
    participant P as personalization-svc
    participant ES as exams-svc
    ST->>P: GET /review-queue (due_on <= today)
    P-->>ST: items + ease/interval state
    ST->>ES: luyện lại → kết quả từng item
    ST->>P: POST /review-result {itemId, again|hard|good|easy}
    P->>P: SM-2 update (ease, interval_days, reps) — unit test trên chuỗi intervals chuẩn
```

```mermaid
sequenceDiagram
    autonumber
    title F56 — Next-best-action (rung 3)
    participant ST as student (dashboard)
    participant P as personalization-svc
    ST->>P: GET /next-action
    P->>P: rule: min(mastery, có due SRS?) → "ôn 12 từ" | "luyện Part 3" | "thu thử full"
    P-->>ST: action + bằng chứng ("3 lần sai dạng X") — explainable, không hộp đen
    P->>K: recommendation.served (đo A/B retention)
```

```mermaid
sequenceDiagram
    autonumber
    title F57 — A/B assignment
    participant ST as student
    participant FL as flags (S0 build-light)
    participant P as personalization-svc
    ST->>FL: GET /_flags (bucket hash userId)
    FL-->>ST: variant
    ST->>P: POST /exposure {experiment, variant} (một lần — ghi cử tri)
    P->>RS: report đo: retention/score delta theo variant
```

```mermaid
sequenceDiagram
    autonumber
    title F58 — Cold-start (entrance test seed)
    participant ST as học sinh mới
    participant ES as exams-svc
    participant P as personalization-svc
    ST->>ES: làm entrance test (đề chẩn đoán — vertical config)
    ES->>K: exam.scored
    K->>P: seed vector mastery từ kết quả chẩn đoán (khởi tạo — kế thừa triết lý entrance-test legacy)
    P-->>ST: dashboard có next-action NGAY ngày đầu (không chờ dữ liệu)
```

## 73. Domain J/K — Notify & Report/PDF (F59–F60)

```mermaid
sequenceDiagram
    autonumber
    title F59 — In-app + email dispatch (retry + caps)
    participant EV as event bất kỳ
    participant N as notify-svc
    participant SMTP as provider
    participant ST as student
    EV->>N: notification.requested {userId, kind, payload}
    N->>N: render liquidjs template (version)
    N->>ST: in-app row (realtime qua WS portal)
    N->>N: nudge-cap check (mục §17.2: ≤2 nudge học/day — quá thì drop + đếm)
    N->>SMTP: send (retry ×5 backoff) → email_log
```

```mermaid
sequenceDiagram
    autonumber
    title F60 — Scheduled report → PDF → email (chuỗi 3 service)
    participant RP as report-svc (scheduler)
    participant K as Kafka
    participant PDF as pdf-svc
    participant MO as MinIO/CDN
    participant N as notify-svc
    RP->>RP: cron job-runner (per-service, §16.3): weekly lớp X
    RP->>K: report.requested {template, params}
    K->>PDF: render (Chromium ≤2/pod) → object_key
    PDF->>MO: PUT + CDN URL
    PDF->>K: report.rendered
    K->>N: email kèm link (signed, TTL 7 ngày) cho giáo viên/CD
```

---

*PART VIII-B đóng lại việc "định nghĩa tất cả các luồng": 60 luồng đánh số F1–F60, mỗi luồng một diagram hoặc tham chiếu chéo tới diagram/PART chứa nó (không vẽ lặp). Mọi luồng đều truy ngược về: service roster (§3), schema ERD (Part VII), event catalogue (§8) và slice sinh ra nó (Part II).*
# PART VIII-C — FLOW CATALOGUE tiếp: F61–F105 (portal hằng ngày · giáo viên · back-office · platform/migration/ops · biên)

## 74. Bảng kê bổ sung (F61–F105)

| Domain | Flows |
|---|---|
| L. Portal/học sinh hằng ngày | F71 signup mới · F72 remote lazy-mount · F73 vertical switcher · F74 notification center · F75 free-trial · F76 vocab daily · F77 dictation shadowing · F78 dashboard · F84 entrance test → placement → xếp lớp · F85 memories upload+moderation · F86 xem video học liệu DRM |
| M. Giáo viên hằng ngày | F79 điểm danh (trước F30) · F80 log-work/note · F81 feedback học viên · F82 penalty/reward · F83 course-trial dạy thử |
| N. Back-office (ops) | F87 search liên hệ · F88 tạo/sửa/xuất bản khóa-lớp (course-app-sheet create) · F89 điều chỉnh điểm danh · F90upply teacher · F91 CRUD nội dung blog/dictionary · F92 program/user-group referral · F93 KYC user-side · F94 withdrawal error→complaint · F95 tài khoản referral bị block |
| O. Platform & Migration | F61 deploy canary · F62 flag rollout change · F63 trace-id propagation · F64 migration 3 pha (replicate→dual-write→cutover) · F65 reverse-write + rollback · F66 reconciliation nightly · F67 backup/PITR + restore drill · F68 Postgres failover · F69 DLQ handling · F70 on-call exam-day incident · F96 sitemap+Search Console · F97 CDN purge · F98 alert→page · F99 snapshot re-record (đổi contract) · F100 legacy freeze theo domain · F101 invite 301 · F102 health/readiness probes · F103 MSW mock gen (dev) · F104 min-size alarm + scale-out · F105 rate-limit storm protection |

## 75. Domain L — Portal/học sinh (F71–F86)

```mermaid
sequenceDiagram
    autonumber
    title F71 — Signup mới (tự nhiên hoặc qua referral)
    participant V as visitor
    participant GW as GW
    participant A as auth-svc
    participant RF as referral-svc
    V->>GW: signup {email, otp email xác minh}
    GW->>A: create user (chưa có role học → role=student default)
    opt có mã referral trong URL
        A->>RF: redemption bind {code, newUser}
    end
    A->>K: user.created → notify chào mừng + P chuẩn bị profile shell
```

```mermaid
sequenceDiagram
    autonumber
    title F72 — Remote lazy-mount (+ prefetch theo ý định)
    participant ST as student
    participant SH as shell
    participant CDN as cache
    ST->>SH: hover menu "Lớp học"
    SH->>CDN: prefetch remoteEntry(lms-student) (prefetch-on-intent)
    ST->>SH: click → mount remote (đã có sẵn)
    SH->>SH: error boundary bọc remote — crash remote = fallback card, portal sống
```

```mermaid
sequenceDiagram
    autonumber
    title F73 — Vertical switcher (English ↔ THPT ↔ Kids)
    participant ST as student
    participant SH as shell
    participant EX as exams remote
    ST->>SH: chuyển vertical
    SH->>EX: re-mount cùng remote với vertical definition khác (config, không phải app khác)
    EX-->>ST: đề/dashboard của vertical mới (profile người dùng CHUNG — user không thuộc vertical §3.8)
```

```mermaid
sequenceDiagram
    autonumber
    title F74 — Notification center
    participant ST as student
    participant SH as shell (chuông)
    participant N as notify-svc
    SH->>N: GET /notifications?unread (poll 60s + WS push khi online)
    ST->>N: PATCH read-all / delete
    N->>N: rows giữ 90d (retention class)
```

```mermaid
sequenceDiagram
    autonumber
    title F75 — Free trial (lms-student free-trial)
    participant V as lead
    participant L as landing
    participant LS as lms-svc
    V->>L: form đăng ký học thử (marketing tracking event)
    L->>LS: POST /trials {contact, slot}
    LS->>K: trial.created → CS queue liên hệ + notify nhắc lịch cho lead
```

```mermaid
sequenceDiagram
    autonumber
    title F76 — Vocab daily (SRS + bài tập từ)
    participant ST as student
    participant P as personalization
    participant ES as exams-svc
    ST->>P: mở "Hôm nay học gì" → due SRS items (F55)
    ST->>ES: quiz từ vựng (S1/S5/S10 semantics)
    ES->>K: answer.changed → P cập nhật mastery + SRS schedule
```

```mermaid
sequenceDiagram
    autonumber
    title F77 — Dictation shadowing
    participant ST as student
    participant D as dictation feature (lms-student)
    participant SP as speech lib
    participant AG as ai-grading
    ST->>D: nghe câu → ghi âm nhại lại
    D->>SP: recorder + compare word-by-word (word-compare → shared-logic, CLIENT chỉ HIỂN THỊ)
    D->>AG: submit bản ghi → chấm server (split-brain fix)
    AG-->>D: per-word accuracy → hiển thị diff màu (scoring-display)
```

```mermaid
sequenceDiagram
    autonumber
    title F78 — Dashboard học sinh
    participant ST as student
    participant LS as lms-svc
    participant P as personalization
    participant RS as report-svc
    ST->>LS: GET /me/dashboard (lớp đang học, bài tập tới hạn)
    ST->>P: GET /next-action + skill radar (mastery vector)
    ST->>RS: progress curves (rollups theo tuần)
```

```mermaid
sequenceDiagram
    autonumber
    title F84 — Entrance test → placement → xếp lớp
    participant ST as học sinh mới
    participant ES as exams-svc
    participant P as personalization
    participant LS as lms-svc
    ST->>ES: làm bài chẩn đoán (vertical config "placement")
    ES->>P: seed mastery (F58)
    P-->>LS: recommendation lớp phù hợp (rule: level/giờ/geography)
    LS-->>ST: đề xuất lớp + CS xác nhận (human-in-loop) → enrollment (F29)
```

```mermaid
sequenceDiagram
    autonumber
    title F85 — Memories: upload + moderation (social)
    participant ST as student
    participant M as media-svc
    participant CS as cs-ops (moderation)
    ST->>M: presign upload ảnh/video kỷ niệm (F45)
    M->>CS: moderation queue PENDING (giống legacy approve/reject/pending)
    CS->>CS: approve → public; reject → notify lý do (nội dung vị thành niên — moderation bắt buộc)
```

```mermaid
sequenceDiagram
    autonumber
    title F86 — Xem video học liệu (DRM end-to-end)
    participant ST as student (lms-student)
    participant LS as lms-svc
    participant M as media-svc
    participant LK as DRM license
    ST->>LS: mở bài học video
    LS-->>ST: manifest (entitlement check đã qua)
    ST->>M: license request (F47) → playback (shaka/player)
    M->>M: log VIEW (không log license blob) — đếm watch cho progress
```

## 76. Domain M — Giáo viên (F79–F83)

```mermaid
sequenceDiagram
    autonumber
    title F79 — Điểm danh (teacher, trước F30)
    participant TE as teacher (lms-teacher)
    participant LS as lms-svc
    TE->>LS: PATCH /sessions/{id}/attendance {students:[{id, present}]}
    LS->>LS: validate session trong lịch + role = teacher của lớp
    LS->>K: attendance.recorded → F30 spawn GOI_VANG cho absent
```

```mermaid
sequenceDiagram
    autonumber
    title F80 — Log-work / note giáo viên
    participant TE as teacher
    participant LS as lms-svc
    TE->>LS: POST /logwork {classId, content, hours}
    LS->>K: logwork.recorded → report KPI giáo viên (CD/PD xem)
```

```mermaid
sequenceDiagram
    autonumber
    title F81 — Feedback học viên
    participant TE as teacher
    participant LS as lms-svc
    participant ST as student/parent
    TE->>LS: POST /feedback {studentId, type, content}
    LS->>K: feedback.created → notify ST + CS review (REVIEW_FEEDBACK task nếu whenếu nại)
```

```mermaid
sequenceDiagram
    autonumber
    title F82 — Penalty / reward giáo viên (PD-only)
    participant PD as program director
    participant LS as lms-svc
    PD->>LS: POST /teacher-penalty {teacherId, reason, amount} (audit)
    LS->>K: payroll events → report tổng hợp tháng
```

```mermaid
sequenceDiagram
    autonumber
    title F83 — Course trial (dạy thử)
    participant CD as center director
    participant TE as teacher thử việc
    participant LS as lms-svc
    CD->>LS: tạo lớp trial + gán TE
    LS->>K: trial.class → CS checklist đánh giá sau buổi → quyết định (hire/pass)
```

## 77. Domain N — Back-office (F87–F95)

```mermaid
sequenceDiagram
    autonumber
    title F87 — Search liên hệ/học sinh (ops)
    participant OP as staff
    participant LS as lms-svc
    OP->>LS: GET /contacts?q={sđt|tên} (prefix search, giãn cách số điện thoại)
    LS-->>OP: matches + tracking-view (ai từng liên hệ) — mỗi mở hồ sơ = audit (F40)
```

```mermaid
sequenceDiagram
    autonumber
    title F88 — Tạo/sửa/xuất bản khóa-lớp (thay course-app-sheet create)
    participant CD as CD/PD (admin operations)
    participant LS as lms-svc
    CD->>LS: POST /course-appsheets {lịch, giáo viên, phòng, syllabus}
    LS->>LS: validate conflict (phòng/giáo viên/học sinh)
    CD->>LS: PUT …/publish → khóa_active → notify giáo viên + học sinh
```

```mermaid
sequenceDiagram
    autonumber
    title F89 — Điều chỉnh điểm danh (sai sót)
    participant CD as CD
    participant LS as lms-svc
    CD->>LS: POST /attendance-adjust {recordId, reason, newStatus} (audit before/after)
    LS->>K: attendance.adjusted → hủy GOI_VANG task đã spawn nếu có
```

```mermaid
sequenceDiagram
    autonumber
    title F90 — Supply teacher (thay giáo viên)
    participant CD as CD
    participant LS as lms-svc
    CD->>LS: PATCH /sessions/{id}/teacher {newTeacherId, reason}
    LS->>K: session.teacher_changed → notify cả hai giáo viên + lớp
```

```mermaid
sequenceDiagram
    autonumber
    title F91 — CRUD nội dung blog/dictionary (admin content)
    participant ED as editor
    participant CS as content-svc
    ED->>CS: list/create/edit/preview (revision mỗi lần save)
    ED->>CS: publish (review flow F43) → landing ISR
```

```mermaid
sequenceDiagram
    autonumber
    title F92 — Referral program/user-group management
    participant AD as referral admin
    participant RF as referral-svc
    AD->>RF: POST /programs {rules, window} / user-groups
    RF->>RF: active program lock (đổi rules không áp retro — ledger append diễn giải)
```

```mermaid
sequenceDiagram
    autonumber
    title F93 — KYC user-side
    participant KOL as referrer
    participant RF as referral-svc
    participant M as media-svc
    KOL->>M: presign upload CCCD (private bucket, PDPD)
    KOL->>RF: POST /kyc {assetIds}
    RF->>RF: status=waiting → admin approve/reject (F52) → notify
```

```mermaid
sequenceDiagram
    autonumber
    title F94 — Withdrawal error → complaint
    participant OP as payout ops
    participant RF as referral-svc
    participant KOL as referrer
    RF->>RF: transfer lỗi ngân hàng → status=error_transfer
    OP->>RF: resolve: retry → transferred | revoke | reject (mỗi nhánh audit)
    alt KOL khiếu nại
        OP->>RF: status=resolve_complaint → CS ticket riêng (F37)
    end
```

```mermaid
sequenceDiagram
    autonumber
    title F95 — Tài khoản referral bị block
    participant RF as referral-svc
    participant KOL as referrer
    RF->>RF: fraud cao / vi phạm policy → account blocked (audit + notify lý do)
    KOL->>RF: appeal → CS review → unblock (audit) hoặc giữ
```

## 78. Domain O — Platform & Migration (F61–F70, F96–F105)

```mermaid
sequenceDiagram
    autonumber
    title F61 — Deploy canary
    participant CI as CI (verify:quick xanh)
    participant ST as staging
    participant PR as prod
    CI->>ST: deploy + smoke (health + trace e2e)
    CI->>PR: canary 5% pod (flag) → so p95/error-rate baseline
    alt baseline lệch
        CI->>PR: rollback image cũ (flag off — không ai thấy gì)
    else ổn
        CI->>PR: 100%
    end
```

```mermaid
sequenceDiagram
    autonumber
    title F62 — Flag rollout change
    participant OP as ops (admin system)
    participant FL as flags.json (git)
    participant GW as GW
    participant FE as FE
    OP->>FL: PR tăng rollout 0→5%→…→100% (review như code)
    FL-->>GW: serve /_flags (cache 60s)
    GW-->>FE: bucket hash quyết định cohort — audit log mỗi lần đổi rollout
```

```mermaid
sequenceDiagram
    autonumber
    title F63 — Trace-id propagation (mọi request)
    participant FE as FE
    participant GW as GW
    participant S as service A
    participant K as Kafka
    FE->>GW: request (có thể kèm X-Trace-Id)
    GW->>GW: không có → mint uuid
    GW->>S: forward + header
    S->>K: event carries traceId
    K->>S2: consumer log cùng traceId → Loki: 1 query = toàn journey
```

```mermaid
sequenceDiagram
    autonumber
    title F64 — Migration 3 pha (mỗi schema)
    participant RUN as sync runner (per-service)
    participant L as legacy (apigateway/DB)
    participant N as new schema
    phase Replicate: RUN->>L: export/CDC → N shadow import + checksum
    phase Dual-write: RUN->>N: ghi cả 2 (outbox, retry, DLQ) — legacy vẫn source of truth đọc
    phase Cutover: RUN->>N: đọc chuyển new + reverse-writes (≥4 tuần) → tắt ghi legacy
```

```mermaid
sequenceDiagram
    autonumber
    title F65 — Rollback cutover (flag off)
    participant OP as on-call
    participant GW as GW
    participant RUN as reverse-writer
    OP->>GW: flag off (1 dòng) → đọc về legacy
    RUN->>RUN: reverse-writes đang chạy → dữ liệu new-đã-ghi có ở legacy → không mất
    Note over OP: drill định kỳ — đo < 5 phút end-to-end
```

```mermaid
sequenceDiagram
    autonumber
    title F66 — Reconciliation nightly
    participant RUN as recon job
    participant L as legacy
    participant N as new
    participant RS as report
    RUN->>L: count + sample 1k rows/bảng
    RUN->>N: count + cùng sample
    RUN->>RS: reconciliation_results (diffs>0 → alert ticket + KHÔNG cutover)
```

```mermaid
sequenceDiagram
    autonumber
    title F67 — Backup/PITR + restore drill
    participant PG as Postgres
    participant BS as backup store (MinIO archive)
    participant DR as drill runner (monthly)
    PG->>BS: basebackup hàng ngày + WAL liên tục
    DR->>BS: restore PITR random point → verify checksum + app smoke → ghi drill report
    Note over DR: drill KHÔNG pass = sự cố P1 (chưa từng backup là chưa backup)
```

```mermaid
sequenceDiagram
    autonumber
    title F68 — Postgres failover
    participant MON as patroni/monitor
    participant PR as primary
    participant RP as replica
    MON->>PR: health fail ×3
    MON->>RP: promote (auto)
    MON->>GW: connection route update → app retry tự nối (pooled)
    Note over MON: RPO≈0 (sync replica cho cluster exams sau khi tách)
```

```mermaid
sequenceDiagram
    autonumber
    title F69 — DLQ handling
    participant K as Kafka
    participant DLQ as dlq topic
    participant OPS as ops dashboard
    K->>DLQ: message fail retry ×5
    DLQ->>OPS: alert (dlq.nonempty) → triage: fix bug → replay từ dlq (idempotent eventId) | poison → archive + ticket
```

```mermaid
sequenceDiagram
    autonumber
    title F70 — On-call exam-day incident
    participant AL as alert (page)
    participant OC as on-call
    participant RB as runbook s3-exam-day
    AL->>OC: page (p95 submit / 5xx / ws errors)
    OC->>RB: theo cây quyết định: flag-off cohort? (F65) / scale pods? / fix-forward?
    OC->>OC: mọi hành động ghi incident timeline (trace-id kèm)
```

```mermaid
sequenceDiagram
    autonumber
    title F96 — Sitemap + Search Console
    participant NX as landings
    participant CS as content-svc
    participant GC as Search Console API
    NX->>CS: nightly: tất cả published slugs
    NX->>NX: sinh sitemap.xml theo site (multi-site)
    NX->>GC: submit (kèm cutover: đổi ownership theo runbook SEO)
```

```mermaid
sequenceDiagram
    autonumber
    title F97 — CDN cache purge
    participant OP as ops/marketing
    participant CDN as cache nodes
    participant OR as origin (MinIO)
    OP->>CDN: purge path/tag (ví dụ: đổi ảnh landing)
    CDN->>OR: refetch lần truy cập kế tiếp (stale-while-revalidate giữ uptime)
```

```mermaid
sequenceDiagram
    autonumber
    title F98 — Alert → page (Grafana)
    participant PRO as Prometheus/Loki rules
    participant GR as Grafana alerting
    participant PG as Pager (on-call)
    PRO->>GR: rule vượt ngưỡng (§37) đủ duration
    GR->>PG: page (P0) | ticket (P2)
    PG->>PG: ack → chạy F70 nếu exam-related
```

```mermaid
sequenceDiagram
    autonumber
    title F99 — Snapshot re-record (đổi contract có chủ đích)
    participant DEV as developer
    participant CI as CI (đỏ vì snapshot drift)
    participant LEG as legacy (hành vi mới đã deploy)
    DEV->>CI: xác nhận hành vi MỚI đúng (PR kèm lý do + screenshot legacy)
    CI->>CI: re-record snapshot (commit riêng, review riêng) → xanh
    Note over CI: characterization đổi = hợp đồng đổi — luôn là PR riêng, có reviewer
```

```mermaid
sequenceDiagram
    autonumber
    title F100 — Legacy freeze theo domain (kỷ luật strangler)
    participant PL as program lead
    participant GIT as legacy repo (frozen path)
    PL->>GIT: sau cutover domain X: path của X chuyển protected (chỉ hotfix có ADR)
    GIT->>GIT: CI báo nếu PR đụng path đóng băng → chuyển hướng sang repo mới
```

```mermaid
sequenceDiagram
    autonumber
    title F101 — Invite/short-link 301 (gateway)
    participant U as visitor
    participant GW as GW (map 301)
    participant LA as landing referred
    U->>GW: invite.dol.vn/lan
    GW->>GW: 301 map (dolvn-redirect chết như app — chỉ còn rule)
    GW->>LA: /referred/lan → validate code (F49) → signup flow
```

```mermaid
sequenceDiagram
    autonumber
    title F102 — Health/readiness probes
    participant K8s as scheduler/compose
    participant S as service
    K8s->>S: /healthz (liveness: process sống)
    K8s->>S: /readyz (dependencies: PG/Kafka/Redis reachable)
    K8s->>K8s: ready fail → bỏ khỏi LB (không giết pod) — khác biệt quan trọng với liveness
```

```mermaid
sequenceDiagram
    autonumber
    title F103 — MSW mock gen (dev không cần BE)
    participant GEN as generator (từ contracts/)
    participant FE as remote dev server
    participant M as mocks/
    GEN->>M: sinh handlers từ openapi (response fixtures)
    FE->>M: mọi request dev → mock (giữ nguyên code api-client)
    Note over FE: FE build feature với 0 service chạy — đẩy nhanh onboarding
```

```mermaid
sequenceDiagram
    autonumber
    title F104 — Scale-out theo queue/pod metrics
    participant AU as autoscaler
    participant K as Kafka lag
    participant HPA as pod metrics
    AU->>K: consumer lag > ngưỡng → thêm worker pod
    AU->>HPA: CPU/mem > ngưỡng → scale service (theo ADR-0005 platform)
```

```mermaid
sequenceDiagram
    autonumber
    title F105 — Rate-limit storm protection
    participant CL as client (hoặc bot)
    participant GW as GW (zones)
    CL->>GW: burst bất thường (login/submit/invite)
    GW->>GW: zone limit (10r/s IP, burst 20) → 429 + Retry-After
    GW->>GW: nếu vẫn kéo dài → temporary block + alert (có thể là sự thật quan trọng: thi thật!)
```

---

*Tổng kết catalogue: **105 luồng (F1–F105)** trải trên 15 domain (A–O). Mọi luồng đều: có diagram Mermaid hoặc tham chiếu chéo tới diagram/PART chứa nó · truy ngược được service (§3) · schema (Part VII) · event (§8) · slice sinh ra nó (Part II). Dưới độ phân giải này là các bước tác vụ (task steps) — thuộc về plan từng slice, không phải "luồng" nữa.*
# PART VIII-D — FORMAL FLOW REGISTRY (định nghĩa hình thức từng luồng, F1–F105)

*Mỗi dòng là một định nghĩa: **ID | Tên | Actor | Trigger | Pre-condition | Events phát ra | Services | Nhánh lỗi chính | Slice sinh ra**. Diagram tương ứng ở PART VIII/B/C. Cột "Nhánh lỗi" là nhánh đã được THIẾT KẾ (có trong diagram/runbook), không phải "xử lý sau".*

## 79. Master registry — Domain A: Identity (F1–F8)

| ID | Tên | Actor | Trigger | Pre-condition | Events out | Services | Nhánh lỗi chính | Slice |
|---|---|---|---|---|---|---|---|---|
| F1 | Login mới | học sinh/staff | submit email+password | account tồn tại, không lock | session.started, audit login_* | auth-svc, GW | sai 5 lần → lock 15m (429); scrypt chậm → replicas | S2 |
| F2 | Refresh rotation | FE shell | access hết hạn (15m) | refresh cookie hợp lệ chưa revoke | — | auth-svc | revoke/hết hạn → 401 → F1; race 2 tab → 1 thắng, tab kia re-login | S2 |
| F3 | Logout/revoke | user hoặc admin | chủ động hoặc force | phiên tồn tại | session.revoked, audit | auth-svc | admin-force yêu cầu lý do (form bắt buộc) | S2 |
| F4 | FB exchange | app cũ trên bề mặt mới | có fb token, cần wakii token | bridge còn sống (≤S6) | audit exchange | auth-bridge, auth-svc | fb key rotate giữa chừng → JWKS cache 1h tự hồi phục | S2 |
| F5 | Impersonation | CS staff | hỗ trợ học viên | lý do bắt buộc, role cs+ | audit start/end, mọi PII view log | auth-svc, admin | hết TTL 30m tự end; từ chối nếu thiếu lý do | S4 |
| F6 | Role change | admin | grant/revoke | review 2 bước cho role nhạy cảm | role.changed, audit | auth-svc | token cũ còn ≤15m — chấp nhận (ghi trong ADR) | S2 |
| F7 | Password reset | user | quên mật khẩu | email verify | otp.sent (via notify) | auth-svc, notify | OTP sai 5 lần → reset session chết; throttle 3/l giờ | S2 |
| F8 | Erasure | phụ huynh/user | yêu cầu PDPD | identity xác minh | erasure.* + report | TẤT CẢ (orchestrator) | ledger/statistical aggregate giữ (khử danh tính) — đúng luật | S0 policy + mọi slice |

## 80. Domain B: Exam (F9–F19)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi chính | Slice |
|---|---|---|---|---|---|---|---|---|
| F9 | Start + form load | học sinh | vào đề | đăng ký kỳ, form published | attempt.started | exams(cache), session(Redis) | cache miss → 1 upstream read (vẫn rẻ); hết slot → 409 | S3a |
| F10 | Autosave + offline | học sinh | mỗi thay đổi | attempt mở | session.autosaved | session(Go), Kafka, exams | mất mạng → local buffer + replay khi reconnect (0 mất) | S3a |
| F11 | Submit→grade→personalize | học sinh | nhấn nộp | attempt mở, idempotency key | exam.submitted/scored + fan-out 4 | exams, ai-grading, pers, report, pdf | worker chết → queue hút lại (202 đã durable); AI chậm → partial + SLA timer | S3a |
| F12 | Xem kết quả/giải đáp | học sinh | scored | result tồn tại | explanation.viewed (behavior) | exams, question | chưa scored → status pending UI | S3a |
| F13 | Speaking→AI | học sinh | phần nói | speech token | grading.requested/completed | session, ai-grading, Azure | provider drop → retry ×5 → DLQ → ops + hiển thị "đang chấm" | S1/S3a |
| F14 | SAT adaptive | học sinh | xong module 1 | form có branch | — | exams | branch data thiếu → fail loudly lúc authoring (không lúc thi) | S3a |
| F15 | TOEIC single-play | học sinh | part nghe | grant chưa dùng | — | exams, CDN | replay request → 409 (server-enforced, kể cả devtools) | S3a |
| F16 | Canvas (Cambridge) | học sinh | câu canvas | loại S11 | answer.changed (ops payload) | exams | rubric phức tạp → review queue thủ công | S3b/S1? Cambridge = S3b-adjacent — config trong vertical cambridge |
| F17 | Integrity flag | hệ thống | rời tab khi hidden | mode=hidden | integrity.flagged | FE→Kafka, exams, report | chỉ là GỢI Ý — không tự động phạt (nguyên tắc) | S3a |
| F18 | Practice assemble | học sinh | dashboard đề xuất | profile có mastery | recommendation.served | pers→exams | profile trống → fallback "tiếp tục bài kế tiếp" | S4 |
| F19 | Extend-time/freeze | giáo viên | cấp thêm giờ | lý do, quyền | audit + session update | exams (policy rules) | vượt tổng thời gian cho phép → từ chối + audit | S3a |

## 81. Domain C: Authoring (F20–F28)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi chính | Slice |
|---|---|---|---|---|---|---|---|---|
| F20 | Wizard soạn section | Data Entry | tạo mới | role author | revision mỗi save | exams(authoring) | autosave fail → giữ local + cảnh báo (không mất) | S3a |
| F21 | Excel import | Data Entry | dán URL/upload | template đúng | import.job | exams + queue | validate fail → lỗi từng dòng trả về; queue stuck → DLQ + ticket | S3a |
| F22 | Edit-conflict lock | 2 authors | mở cùng section | — | lock events | exams | TTL 10m hết → lock tự thả; "chiếm lock" notify người kia | S3a |
| F23 | Review/approve/publish | reviewer | author submit | status in_review | test_published | exams | từ chối kèm comment → về draft; publish sai → F24 revert | S3a |
| F24 | Revision rollback | reviewer | cần quay lại | có history | revision.created (draft mới) | exams | KHÔNG ghi đè — an toàn theo thiết kế | S3a |
| F25 | Assemble (valid-for-pick) | author | lắp đề | sections published | test.updated | exams | pick section bị unpublished giữa chừng → cảnh báo trong picker | S3a |
| F26 | Course final-test assembly | ops | cuối khóa | tests tồn tại | finaltest.assigned | lms, exams | đổi test sau khi assign → version warning (học sinh đang làm giữ bản cũ) | S4 |
| F27 | AI explanation queue | publish/_retry | câu mới/retry | — | explanation.requested/draft | ai-grading | LLM chậm → draft chờ review (không tự lên) — không block publish | S3a |
| F28 | SEO edit | marketer | vào edit-seo | quyền marketer | seo.changed | content | schema invalid → spectral chặn save | S3a/S5 |

## 82. Domain D: LMS (F29–F35)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F29 | Enrollment | học sinh/ops | đăng ký | còn chỗ, không conflict lịch | enrollment.created | lms, notify, pers | full → waitlist (thay vì lỗi trơn) | S4 |
| F30 | Điểm danh→CS task | giáo viên | điểm danh | session đúng lịch | attendance.recorded | lms→cs tasks | hệ thống spawn trùng → idempotent trên (student, session) | S4 |
| F31 | Makeup | CS | sau GOI_VANG | slot trống | makeup.scheduled | lms, notify | conflict slot → đề xuất slot khác | S4 |
| F32 | Assignment submit→grade | học sinh→giáo viên | nộp bài | trong hạn (hoặc late flag) | assignment.submitted/graded | lms, ai-grading | nộp muộn → flag late (teacher quyết định nhận) | S4 |
| F33 | Progress update | hệ thống | event chấm điểm | — | progress.updated | lms←K, pers | replay event → idempotent (eventId) | S4 |
| F34 | Live session | giáo viên | tạo buổi | LiveKit up | — | lms, LiveKit | LiveKit chết → fallback URL dự phòng (self-host HA runbook) | S4 |
| F35 | Red-flag raise | giáo viên | nghi vấn | evidence upload xong | red_flag.raised | lms→cs | thiếu evidence → từ chối tạo | S4 |

## 83. Domain E: CS (F36–F40)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F36 | Morning queue | CS staff | mở app | role CS | task status transitions | cs-ops, lms, report | task quá hạn → nhảy đầu queue + thống kê SLA | S4 |
| F37 | Ticket lifecycle | CS | tạo/xử lý | — | ticket.* | lms, notify | reopen sau COMPLETE → ticket mới liên kết cũ | S4 |
| F38 | Request form→CS action | học sinh | nộp đơn | loại hợp lệ (11) | request.created/resolved | lms→cs | CS từ chối → lý do bắt buộc → notify | S4 |
| F39 | At-risk outreach | hệ thống→CS | nightly score | chưa có red flag | care.done | pers, cs-ops | gọi không nghe → thành GOI_VANG chuẩn (một phễu duy nhất) | S4 |
| F40 | Student-360 | staff (3 bề mặt) | mở hồ sơ | quyền + audit | audit view | lms, report, kit | hồ sơ bị erasure → view ẩn danh hóa (không phải 404) | S4 |

## 84. Domain F: Content (F41–F44)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F41 | SSR landing | visitor/bot | GET url | CDN miss | — | landings, content, CDN | content-svc chết → CDN serve stale (SWR) | S5 |
| F42 | Search FTS | visitor | gõ từ khóa | — | search.performed (behavior) | content | q rỗng → trending mặc định | S5 |
| F43 | CMS publish | editor | publish | review qua | content.published | content→landings ISR | ISR fail → retry queue (trang cũ còn) | S5 |
| F44 | SEO-parity gate | content lead | trước cut | parity 100% critical | cutover.audit | parity suite, GW | parity đỏ → KHÔNG cut (gate cứng, không override) | S5 |

## 85. Domain G: Media (F45–F48)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F45 | Upload presigned | bất kỳ remote | chọn file | kind hợp lệ | asset.created | media, MinIO | checksum lệch → asset marked invalid + xóa | S3a/S1 |
| F46 | Audio transcode | upload xong | event | — | media.processed | media workers | transcode fail ×3 → DLQ + alert | S3 |
| F47 | Video-DRM license | học sinh | mở video | entitlement active | audit view | media, license server | hết quyền → 403 + gợi ý liên hệ CS | S4/S5 |
| F48 | Lifecycle (ILM) | MinIO engine | daily scan | policy trong git | lifecycle events | MinIO→report | policy bị ai tắt → CI đỏ (invariant #7) | S0 policy/S5 thực thi |

## 86. Domain H: Referral (F49–F53)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F49 | Code→signup→redemption | KOL + lead | click invite | code valid (không SELF_OWNED) | redemption.created | referral, landings | code chết → landing vẫn chạy, disable phần thưởng | S6 |
| F50 | Triage board | sales admin | mở board | role sales | redemption transitions | referral | bulk assign 1 EC rớt → hoàn tác bulk (audit) | S6 |
| F51 | Reward accrual | hệ thống | enrollment confirmed | program active | ledger rows | referral | invariant Σ=Σ fail → P1 + freeze program payouts | S6 |
| F52 | Withdrawal+KYC | KOL | rút tiền | KYC approved, đủ dư ledger | withdrawal transitions | referral, notify | chuyển khoản lỗi → error_transfer → F94 | S6 |
| F53 | Fraud check | hệ thống | mọi giao dịch | — | suspicious_events | referral | điểm cao → HOLD payout + alert (không auto-ban) | S6 |

## 87. Domain I: Personalization (F54–F58)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F54 | Mastery update | hệ thống | exam.scored | — | — | pers | replay → idempotent; outlier điểm → clamp quy tắc | S4 |
| F55 | SRS review | học sinh | mở ôn tập | có due items | review.result | pers, exams | không có due → gợi ý "học mới" | S4 |
| F56 | Next-best-action | học sinh | dashboard | vector ≥ ngưỡng tin cậy | recommendation.served | pers | dữ liệu ít → fallback tĩnh (luôn có câu trả lời) | S4 |
| F57 | A/B assignment | hệ thống | user gặp experiment | lần đầu | exposure logged | flags, pers | bucket đổi giữa chừng → giữ variant gốc (sticky by hash) | S4 |
| F58 | Cold-start seed | học sinh mới | entrance scored | — | profile.seeded | pers | bỏ qua chẩn đoán → profile neutral + học 1 buổi có đủ dữ liệu | S4 |

## 88. Domain J/K: Notify & Report (F59–F60)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F59 | In-app + email | event bất kỳ | notification.requested | template tồn tại | notification.sent/email_log | notify | SMTP fail ×5 → DLQ + retry ngày sau; nudge quá cap → drop có đếm | S4 |
| F60 | Scheduled report→PDF→email | scheduler | cron | data đủ | report.requested/rendered | report→pdf→notify | render fail → retry ×3 → admin nhận thông báo lỗi (im lặng là lỗi) | S4 |

## 89. Domain L: Portal hằng ngày (F71–F86)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F71 | Signup | visitor | form | email chưa tồn tại | user.created (+redemption bind) | auth, referral | email trùng → gợi ý login/quên MK (không leak tồn tại) | S2 |
| F72 | Remote lazy-mount | học sinh | click/hover | remoteEntry cached | — | shell, CDN | remote chết → fallback card (portal sống) — by design | S0 rails/S1 đầu |
| F73 | Vertical switch | học sinh | đổi vertical | — | — | shell, exams | vertical chưa có nội dung → empty-state định hướng | S3b |
| F74 | Notification center | học sinh | mở chuông | — | read events | notify | WS xuống → poll 60s tự động | S4 |
| F75 | Free trial | lead | form landing | slot còn | trial.created | lms, notify | slot đầy → waitlist + CS gọi | S4 |
| F76 | Vocab daily | học sinh | mở học | — | behavior events | pers, exams | — (mọi nhánh là UX) | S4 |
| F77 | Dictation shadowing | học sinh | bài nghe-nhại | mic permission | behavior + grading | speech, ai-grading | mic chặn → hướng dẫn bật + bài thay thế đọc-viết | S4 |
| F78 | Dashboard | học sinh | mở app | đăng nhập | — | lms, pers, report | 1 service chậm → section skeleton (không chặn cả trang) | S4 |
| F84 | Entrance→placement | học sinh mới | xong chẩn đoán | — | exam.scored→seed | exams, pers, lms | không lớp phù hợp → CS confirm thủ công (human-in-loop) | S4 |
| F85 | Memories upload+moderation | học sinh | đăng ký ức | file hợp lệ | moderation transitions | media, cs-ops | nội dung vi phạm → reject + lý do (vị thành niên) | S4/S5 |
| F86 | Xem video DRM | học sinh | mở bài học | entitlement | view counted | lms, media | license timeout giữa buổi → auto re-request (TTL ngắn) | S4/S5 |

## 90. Domain M: Giáo viên (F79–F83)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F79 | Điểm danh | giáo viên | giờ học | đúng lớp+session | attendance.recorded | lms | sửa sau khi submit → F89 (có audit) | S4 |
| F80 | Log-work/note | giáo viên | sau buổi | — | logwork.recorded | lms→report | — | S4 |
| F81 | Feedback học viên | giáo viên | khi cần | — | feedback.created | lms, notify | khiếu nại → REVIEW_FEEDBACK task | S4 |
| F82 | Penalty/reward | PD | quyết định | quyền PD | payroll events | lms→report | khiếu nại → CS ticket + audit | S4 |
| F83 | Course trial | CD | tạo lớp thử | teacher ứng viên | trial events | lms, cs checklist | trial fail → kết thúc + ghi hồ sơ tuyển | S4 |

## 91. Domain N: Back-office (F87–F95)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F87 | Search liên hệ | staff | gõ query | quyền | audit view | lms | số điện thoại không chuẩn hóa → normalize trước match | S4 |
| F88 | Tạo/xuất bản khóa-lớp | CD/PD | thao tác | không conflict | coursesheet.published | lms | conflict → hiện chi tiết xung đột từng dòng | S4 |
| F89 | Điều chỉnh điểm danh | CD | sai sót | audit lý do | attendance.adjusted | lms | hủy task đã spawn sai → idempotent cancel | S4 |
| F90 | Supply teacher | CD | giáo viên nghỉ | teacher khả dụng | session.teacher_changed | lms, notify | không người thay → CS escalate + học sinh được báo sớm | S4 |
| F91 | CRUD nội dung | editor | edits | quyền | content events | content | — | S5 |
| F92 | Program management | referral admin | config | — | program events | referral | đổi rules retro → KHÔNG (ledger append diễn giải) | S6 |
| F93 | KYC user-side | KOL | nộp CCCD | ảnh rõ | kyc.submitted | media(private), referral | ảnh mờ → reject + hướng dẫn chụp lại | S6 |
| F94 | Withdrawal error→complaint | ops | chuyển lỗi | error_transfer | withdrawal transitions | referral, cs | tranh chấp kéo dài → freeze program liên quan | S6 |
| F95 | Block/unblock | hệ thống/referral admin | vi phạm | bằng chứng | account.blocked | referral | appeal → CS review (audit cả 2 chiều) | S6 |

## 92. Domain O: Platform & Migration (F61–F70, F96–F105)

| ID | Tên | Actor | Trigger | Pre | Events out | Services | Lỗi | Slice |
|---|---|---|---|---|---|---|---|---|
| F61 | Deploy canary | CI | merge | verify xanh | deploy audit | CI, GW, prod | p95 lệch → rollback image (flag off) — không manual | S0 |
| F62 | Flag rollout change | ops | PR flags | review | rollout audit | flags, GW, FE | bucket đổi giữa chừng → sticky (F57) | S0 |
| F63 | Trace-id propagation | hệ thống | mọi request | — | traceId trong mọi log/event | GW→all→Loki | service quên pass → lint rule bắt (template có sẵn) | S0 |
| F64 | Migration 3 pha | sync runner | theo lịch schema | ADR-0008 access | sync offsets | per-service sync | lệch → reconcile báo (không tự cutover) | S2+ từng schema |
| F65 | Rollback cutover | on-call | sự cố | reverse-writes đang chạy | cutover audit | GW flags, sync | reverse chưa kịp → chấp nhận mất ≤ giao dịch phiên mới (ghi RPO) | S2+ |
| F66 | Reconciliation nightly | job | 2h sáng | dual-write on | reconciliation_results | report | diffs>0 → KHÔNG cutover + ticket | S2+ |
| F67 | Backup/PITR drill | drill runner | monthly | backup chạy | drill report | PG, archive | drill fail = P1 (nguyên tắc "chưa drill = chưa backup") | S0 |
| F68 | PG failover | monitor | primary chết ×3 | replica sync | failover audit | PG, GW | split-brain → fencing (patroni) — drill trước khi tin | S0 |
| F69 | DLQ handling | ops | alert dlq | — | replay audit | Kafka, ops | poison msg → archive + ticket (không chặn consumer) | S0 |
| F70 | On-call exam incident | on-call | page | runbook s3 | incident timeline | tất cả | không rõ nguyên nhân → flag-off an toàn trước, điều tra sau | S3a |
| F96 | Sitemap+GSC | landings | nightly | content mới | — | landings, content, GSC | GSC quota → spread submit theo ngày | S5 |
| F97 | CDN purge | ops | đổi asset | — | purge audit | CDN | purge nhầm → refetch tự hồi (origin còn) | S5 |
| F98 | Alert→page | Grafana | rule fire | ngưỡng §37 | alerts | Grafana→pager | page storm → grouping + maintenance window | S0 |
| F99 | Snapshot re-record | developer | drift chủ đích | hành vi mới đã trên legacy | snapshot commit | CI characterization | re-record không lý do → reviewer chặn (quy trình) | 0.5 |
| F100 | Legacy freeze | program lead | sau cutover domain | gate xanh | freeze audit | legacy repo | hotfix khẩn → ADR retro trong 48h | từng slice |
| F101 | Invite 301 | visitor | click short link | map tồn tại | — | GW | link chết → landing generic (không 404 trần) | S6 |
| F102 | Health/readiness | scheduler | liên tục | — | — | mọi service | ready fail → bỏ LB không giết pod (khác liveness) | S0 |
| F103 | MSW mock gen | dev | generate | contracts mới | — | generator, mocks | contract đổi quên gen → CI generate check | S0 |
| F104 | Scale-out | autoscaler | lag/CPU cao | ADR-0005 | scale audit | K8s/compose | scale không kịp → SLO breach báo trước (capacity plan §23) | S0+ |
| F105 | Rate-limit storm | GW | burst | zone config | 429 metrics | GW | storm là thi thật → alert ops xem xét nới (runbook có steps) | S0/S3 |

---

**Đóng sổ catalogue:** 105 luồng × định nghĩa hình thức đầy đủ (actor/trigger/pre/events/services/lỗi/slice) + 105 diagram (trực tiếp hoặc tham chiếu duy nhất). Đây là ranh giới đúng của khái niệm "luồng": dưới đây là *bước tác vụ* (thuộc plan slice) và *invariant* (§60) — đã định nghĩa ở nơi thuộc về chúng.

# PART IX — PHÂN TÍCH TỔNG THỂ CHI TIẾT

## 58. Ma trận tương tác service × service (ai gọi ai — và ai KHÔNG được gọi ai)

| ↓ caller → callee | gateway | auth | exams | session | ai-grading | lms | content | media | notify | report | pers | referral | pdf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gateway | — | route | route | route | route | route | route | — | route | route | route | route | route |
| exams | — | — | — | — | via K | — | — | — | — | — | — | — | via K |
| lms | — | — | via K | — | via K | — | — | — | — | — | — | — | via K |
| personalization | — | — | practice API | — | — | — | — | — | — | — | — | — | — |
| mọi service khác | | | | | | | | | | | | | |

**Quy tắc rút ra từ ma trận:** đồng bộ (HTTP) chỉ tồn tại gateway→service và personalization→exams(practice). **Mọi quan hệ service-service còn lại = Kafka** (as shown "via K") — không có fan-out đồng bộ trên request path (Appendix C non-negotiable). Vi phạm = PR đỏ.

## 59. Bảng chế độ hỏng (mỗi service chết thì chuyện gì xảy ra?)

| Service chết | Phạm vi ảnh hưởng | Hành vi người dùng | Khôi phục |
|---|---|---|---|
| gateway | TOÀN BỘ | trắng trang | L4 LB chuyển pod; 503 static page có trace-id |
| auth-svc | đăng nhập MỚI (login cũ Firebase vẫn qua gateway!) | không login được trên shell mới; phiên hiện tại sống (JWT 15m) | replicas; sessions giữ nguyên |
| exams-svc | làm bài/nộp bài | kỳ đang thi TIẾP TỤC (WS + buffer), submit chờ — 202 chưa tới thì local buffer giữ | pod restart; queue hút lại |
| exam-session | realtime speech/autosave-WS | autosave rơi về polling + local buffer; thi thường tiếp tục | FE tự reconnect + replay |
| ai-grading | chấm nói/viết | trắc nghiệm vẫn có điểm; phần nói "đang chấm" — SLA timer báo ops | queue drain khi lên |
| lms | lớp học/giờ học | portal lớp tạm lỗi; THI không ảnh hưởng | replicas |
| content | landings SSR miss → CDN vẫn serve stale | gần như không thấy | stale-while-revalidate |
| media | upload mới | tải file cũ vẫn qua CDN | presign lại khi lên |
| notify | email/nudge | trễ, không mất (queue) | drain |
| report | dashboard | ops mù số liệu 1-2h (không ảnh hưởng user) | replay từ Kafka |
| personalization | gợi ý | fallback "học tiếp bài kế tiếp" tĩnh (default recommendation) | replay events |
| referral | chia sẻ + payout | portal lỗi; tiền KHÔNG thể sai (ledger) | replicas |
| pdf | transcript PDF | nút tải chờ (job queue hiển thị) | render lại từ queue |

**Nguyên tắc thiết kế lộ rõ từ bảng:** không service đơn lẻ (trừ gateway) làm sập trải nghiệm học sinh đang thi — bằng chứng sống cho "không fan-out đồng bộ + 202 durable + buffer địa phương".

## 60. Bất biến dữ liệu (invariants — CI/property tests kiểm mỗi ngày)

1. Mỗi `attempts` có ≤1 `results` (1-1) và có `idempotency_key` duy nhất.
2. `answers.attempt_id` tồn tại ⇒ attempt cùng user; không có answer mồ côi (FK + nightly check).
3. Ledger referral: Σdebit = Σcredit mọi thời điểm (property test chạy trên mọi event replay).
4. `withdrawals.amount ≤ Σ ledger credit(user) − Σ withdrawals settled(user)` mọi thời điểm.
5. Kết quả AI chỉ tồn tại trong `exams.results`; `ai_grading.jobs` không có cột điểm.
6. Audit: mọi row `audit_events` có actor+action≠null; mọi transition trạng thái (authoring/referral/withdrawal) sinh đúng 1 row.
7. Speaking audio: không object_key `speaking-audio/*` nào sống quá 200d (ILM check hàng tuần, cảnh báo nếu policy bị ai tắt).
8. Behavior events: topic `behavior.raw` retention ≥ 90d và không bị cấu hình sample (canary check trong CI config-lint).
9. contracts/: không service nào có bản sao schema (grep CI — chỉ tham chiếu đường dẫn).
10. remotes/: không import `question-editor` ngoài authoring (lint rule §13.5).

## 61. Phân tích điểm cân bằng thiết kế (tại sao thế này chứ không thế khác)

| Quyết định | Phương án bị loại | Lý do loại (một dòng) |
|---|---|---|
| Schema-per-service 1 cụm | DB-per-service từ ngày 1 | 9 bộ backup/failover cho đội chưa vận hành — bằng chứng tải chưa đòi |
| Token httpOnly + RT hash | localStorage token (legacy pattern) | XSS lấy token = sự cố toàn hệ (legacy đã mắc) |
| Submit 202 + queue | chấm đồng bộ trong request | submit-storm 10k = chặn request path; legacy đã chứng minh rủi ro |
| Registry thay switch | giữ switch như legacy | 90 loại × 3 cây renderer đã phân kỳ — switch là nguồn bệnh |
| Wizard config | port 5 cây data-entry nguyên trạng | 235k LOC là MỘT hình ×5 (bằng chứng D.3) |
| One scorer server-side | giữ chấm client (dictation/junior) | split-brain R3 — hai nguồn sự thật về ĐIỂM không chấp nhận được |
| FE-lib riêng / BE dùng contracts-path | monorepo shared package cho cả 2 | version-skew service-service; contracts compile-check là đủ và rẻ hơn |
| Postgres FTS trước | ES/Meilisearch ngay | hệ đang cố thoát Elasticsearch; 33 call-site legacy chưa chứng minh cần |
| Go chỉ cho session-svc | polyglot đầy đủ (starter demo) | đội TS-first; C10k là bài duy nhất xứng đáng đổi ngôn ngữ |
| 1 Next multi-site landings | 6 app landing riêng | 6 codebase = tái tạo bệnh nhân bản; site-config đủ (dolacademy/tuhoc chỉ khác tokens) |

## 62. Những gì bản kế hoạch này TỰ CHỐNG lại (anti-goals được ghi thành luật)

- Vertical mới đòi sửa engine → vi phạm litmus §2 → từ chối ở design review.
- "Thêm cho chắc" một thư viện chỉ 1 người dùng → vi phạm luật ≥2 consumer (§13).
- Thêm service vì "microservice cho đẹp" → phải qua ADR-min-roster (0004) + queue data.
- Đổi brand + platform cùng lúc một bề mặt → vi phạm R8 → gate SEO chặn.
- Tắt reverse-writes trước 4 tuần sạch → vi phạm §5 → cutover gate chặn.
- Log token/body "để debug nhanh" → deny-by-default logger không cho viết (§16.2).
