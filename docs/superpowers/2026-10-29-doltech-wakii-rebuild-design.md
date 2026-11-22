# Wakii — Full-System Rebuild of Doltech on the Wakii Stack — Design

- **Date:** 2026-10-29 (v1.0)
- **Status:** Complete — joint evaluation, deep-read audit, rebrand decision (Wakii English), cross-cutting completeness review, and capacity assessment all incorporated; awaiting final owner sign-off
- **Program type:** Architectural (multi-quarter, whole-team)
- **Source repo:** `doltech` (legacy, stays frozen as strangler anchor) → **Target repo:** `wakii`

## 1. Context and Motivation

Doltech today is a pnpm + Turborepo monorepo: 35 Next.js apps (Pages Router, React 19) over ~2.29M lines of shared domain logic in `libs/` (domains, modules, ui, core), backed by a distributed BE the team also owns: a private API gateway (`apigateway.dol.vn`), Firebase Auth + RTDB, AWS AppSync (GraphQL), Directus + GraphCMS CMS, a GCP Cloud Run audio service, Kafka REST, FPT CDN + S3, and HubSpot.

The team has decided to rebuild the entire product — FE **and** BE — on `create-wakii-stack` (the wakii team's microservice + microfrontend starter: Module Federation shell + remotes, contract-first polyglot services, Postgres schema-per-service, Kafka + saga, nginx gateway, `@wakii/ui-kit`).

**Drivers (confirmed with the owner):**

1. Standardize the whole team on one stack (end dual-maintenance of a legacy system alongside the team's standard stack).
2. A genuinely new BE/FE architecture — real microservices, contract-first.

**Decisions taken during the evaluation:**

| Dimension | Decision |
|---|---|
| Ownership | Team owns ALL of FE and BE — no external negotiation |
| Capacity | Whole team, dedicated multi-quarter program; feature velocity on the legacy system is allowed to slow |
| Scope | ALL 35 apps (SEO landings included, via the stack's Next/Astro variant) + full BE replacement — no Firebase, no Directus, no AppSync, no managed duplicates |
| CDN | Self-hosted as well (MinIO + self-managed cache nodes) |
| Operations | Strangler pattern, zero downtime, 100% data migration |
| Approach | **Vertical slice** — each slice ships end-to-end (BE + FE + gateway + auth path) and is a safe stopping point |
| Product scope | **Wakii is a multi-subject education platform** (decided 2026-10-29): three first-class verticals — **Wakii English** (IELTS/TOEIC/SAT), **THPT** (k10/k12/g12/hsa, ~216k LOC of legacy modules), and **Cambridge Kids** (Starters/Movers/Flyers/KET/PET; heritage: entrance-test-junior + junior question types). All migrate to the new stack as config-driven verticals on one exam engine (§3.6) |

## 2. Non-goals

- Replacing SaaS integrations that are not infrastructure (HubSpot marketing automation) — stays as-is.
- A simultaneous big-bang cutover of any kind.
- Keeping any long-term adapter for Firebase/AppSync/Directus — all bridges are transitional and have a removal milestone (Slice 6).

## 3. Target Architecture

### 3.0 The master model — one lens for everything

Every decision in this document is an instance of one five-layer model with three cross-cutting axes:

```
┌────────────────────────────────────────────────────────────────┐
│ SURFACES   portal · remotes · workspaces · admin · landings    │ what people see
├────────────────────────────────────────────────────────────────┤
│ SHARED     ui-kit (npm) · kits (≥2 consumers) · logic · theme  │ common parts
├────────────────────────────────────────────────────────────────┤
│ CONTRACTS  OpenAPI + schemas — the single source of truth      │ the promises
├────────────────────────────────────────────────────────────────┤
│ SERVICES   domain engines, each owning its schema + data       │ where logic lives
├────────────────────────────────────────────────────────────────┤
│ PLATFORM   gateway · Kafka · Postgres · Redis · MinIO/CDN      │ dumb foundation
└────────────────────────────────────────────────────────────────┘
Cross-cutting axes:
  EVENTS       — every change is an event; read-models & personalization are projections
  DEFINITIONS  — engines know nothing about verticals; a vertical is a declaration (5 already fit)
  EVIDENCE     — everything starts small and graduates on measurement (schema→cluster,
                 Node→Go, FTS→ClickHouse, component→shared, service split)
```

**Applying the model to anything new** (a vertical, service, component, report, feature) — six questions:
1. **Engine or definition?** Shared behavior = engine code; per-flavor = declaration/config. (The litmus: adding a sixth vertical must cost a package, zero engine edits.)
2. **Which layer?** Platform has no business knowledge; services own logic; contracts own truth; shared owns cross-remote parts; surfaces own experience.
3. **Who consumes it?** ≥2 real consumers → `shared`; 1 → stays internal (promotion is by evidence, §13).
4. **Whose data?** One schema, one owner; cross-service = events/API; assign its retention class (§12.6).
5. **What events does it emit?** Every projection that needs it (reporting, personalization) subscribes — never cross-schema queries.
6. **What evidence upgrades it?** Define the threshold when the small version graduates (load, consumers, profiling).

The model retrodicts this whole design: vertical-as-config (§3.6/3.8) is DEFINITIONS over the exams engine; the three surface kinds (§3.9) are the SURFACES layer; schema-per-service and the split policy (§12) are SERVICES + EVIDENCE; characterization tests (Slice 0.5) are CONTRACTS locked before porting; the personalization loop (§17) is EVENTS as a product.

### 3.1 Frontend: 35 apps → 1 portal + ~10 domain remotes + 1 admin SPA

| Current cluster (35 apps) | Target on the wakii stack |
|---|---|
| entrance-test ×5, final-test ×3, mid-final-test, online-test-v2, course-exercise ×2 (12 apps) | **1 remote `exams`** — one codebase; test type (TOEIC/SAT/junior/…) is configuration, not a fork. This eliminates the existing ×5 clone problem at the root |
| lms ×9 (student, teacher, toeic, grammar, mental-model, eccs, course-management, ai-mock-test, v2) | **Portal shell + remotes `lms-student` / `lms-teacher` + workspaces `authoring` / `cs-ops`** (§3.9) — role decides routing, not separate apps |
| landing ×6 + marketing + blog (SEO-critical) | **Next/Astro variant** of the stack — SSR retained, deployed behind the same gateway |
| referral-admin/user, sale-admin, email-template, qr, dolvn-redirect (7 edge apps) | **Admin SPA** of the stack (or small remotes), consolidated |

### 3.2 Backend replacement map

| Current | Replaced by | Notes / difficulty |
|---|---|---|
| Firebase Auth + Cloud Functions | `auth-svc` | Hardest workstream of the program: user export incl. scrypt password hashes, token bridge between both systems during transition |
| Firebase RTDB (realtime) | WS gateway on Kafka + Redis | Deep-read correction: RTDB is barely used in the exam core — session sync is 60s polling autosave; realtime surface = speech audio streaming + presence |
| `apigateway.dol.vn` | Stack's nginx gateway (JWT presence-check) | External URLs stay identical during transition so legacy apps cannot tell the difference |
| AWS AppSync (GraphQL) | Contract-first services (OpenAPI) | Good news: the GraphQL surface is tiny (~5 files import `graphql-request`); most traffic is REST via apisauce/axios |
| Directus + GraphCMS | `content-svc`, self-built (Postgres + admin UI) | A real mini-CMS for blog/dictionary/grammar content — estimated 1–2 quarters |
| audio-service (GCP Cloud Run) | A service in the stack | Straight move |
| `kafka-rest.dolenglish.vn` | Native Kafka (KRaft) of the stack | Kafka culture already exists |
| LiveKit | **Keep, self-hosted** | Self-sovereign software, not managed SaaS |
| FPT CDN + S3 | **Self-hosted `storage-svc`** (MinIO + own cache nodes) | Per owner's decision; see risk R1 |

### 3.3 Service roster & language policy

**Language policy: TypeScript-first (Node) for every service; Go only where the workload proves it (connection density, CPU-bound loops). Java Spring and .NET from the starter's polyglot demo are deliberately NOT adopted — a two-language program is operable by this team; a five-language program is not.**

| Service | Language | Job | Slice | Replaces |
|---|---|---|---|---|
| `auth-svc` | Node/TS | login, sessions, scrypt hash migration, roles | S2 | Firebase Auth + Cloud Functions |
| `auth-bridge` † | Node/TS | Firebase ↔ auth-svc token federation | S2 → removed S6 | — (transitional) |
| `exams-svc` | Node/TS (Go scoring workers ONLY if profiling shows CPU-bound batches) | question banks, attempts, answers, results, the ONE authoritative scorer | S3 | legacy apigateway services + AppSync |
| `exam-session-svc` | **Go** | WS gateway for 10k concurrent connections: speech streaming, presence, session sync; autosave buffering via Kafka | S3 | today: 60s polling autosave + ad-hoc speech WS |
| `ai-grading-svc` | Node/TS (async workers) | AI scoring of speaking/writing/essays + AI explanations: Kafka in → pluggable provider adapters (Azure Speech, LLM APIs) → result events; issues SHORT-LIVED speech tokens to browsers (never long-lived keys) | S1 | legacy: AI services behind apigateway + Cloud Run audio-service + browser-direct Azure SDK |
| `lms-svc` | Node/TS | courses, syllabus, classes, enrollments, progress; **LiveKit orchestration** (rooms + short-lived tokens for live sessions — 16 legacy call sites) | S4 | legacy LMS services |
| `content-svc` | Node/TS | self-built mini-CMS: blog, dictionary, grammar, SEO metadata; **owns search** (Postgres FTS first; dedicated engine only on evidence — legacy uses Elasticsearch, 33 call sites) | S5 | Directus + GraphCMS |
| `notify-svc` | Node/TS | in-app notifications + email dispatch (templates via liquidjs; events in → email/notify out; audit trail) | S4 | legacy BE notification paths + `email-template` app |
| `report-svc` | Node/TS | **owns the reporting read-model** (CQRS read side): subscribes to all domain events, maintains denormalized marts + daily/hourly rollups, serves dashboard/report APIs, schedules recurring reports (→ pdf-svc → notify-svc). **Starts consuming events in Slice 1** so history accumulates before the first dashboard ships | S1 (ingest) → S4+ (dashboards) | legacy scattered statistics pages (lms-eccs `statistic/`, marketing, course-management) on chart.js |
| `personalization-svc` | Node/TS | **the differentiation layer**: event-sourced learner profiles (mastery estimates **per subject**/skill/question type/topic — the subject dimension carries both verticals), spaced-repetition review scheduler, next-best-action engine, recommendation APIs for practice/dashboard/nudges; LLM via the shared provider-adapter pattern | S4 flagship; feeds from S1 events | — (new; the moat is the data loop) |
| `media-svc` | Node/TS (Go transcode workers if needed) | MinIO management, audio jobs | S3/S6 | GCP Cloud Run audio-service |
| `pdf-svc` | Node/TS (orchestrating headless Chromium) | transcripts, score reports, certificates — async jobs on Kafka | S3 | legacy client-side react-pdf |
| `referral-svc` + edge batch | Node/TS | referrals, rewards, edge domains | S6 | legacy referral services |

Platform components (not services): nginx gateway, Kafka, PostgreSQL, Redis, MinIO + cache nodes.

Gate for introducing Go to any Node service: a profiling-backed trigger (C10k-class connection density or CPU-bound batches), never preference. Frontend, services, contracts, tooling otherwise share one language — TypeScript — so types flow from `contracts/` to every consumer unchanged.

### 3.4 Service audiences & security zones

| Zone | Services | Serves | FE surface |
|---|---|---|---|
| **Foundation** (all audiences) | auth-svc, media-svc | every logged-in actor | shell + all remotes |
| **Learner-facing** | exams-svc, exam-session-svc, personalization-svc, lms-svc (student side), content-svc (public reads), referral-svc (user side) | students & public visitors | portal, remotes, Next landings (anonymous) |
| **Staff-facing** | report-svc, lms-svc (teacher/ops side), referral-svc (admin side) | teachers, CS, ops, leadership | `app/admin` SPA + `lms-teacher` remote |
| **Background workers** (no direct callers) | ai-grading-svc, pdf-svc, notify-svc, auth-bridge † | — consume Kafka, emit events | — |

Gateway zones enforce this: **public** (landings/content reads, anonymous, CDN-cacheable, strict rate limits), **authenticated** (portal/remotes, JWT presence-check), **staff** (admin routes, role check — incl. the impersonation audit gate, §16.5). Exam-day SLA tiers follow the same map: P0 = exams, exam-session, auth, media (speech) · P1 = lms, notify · P2 = report, pdf.

### 3.5 The submit → grade → personalize flow (end-to-end happy path)

1. **`remotes/exams`**: student presses submit → the RTK store locks the attempt read-only, flushes the redux-persist draft buffer, and sends ONE request with an **idempotency key** (double-click/retry can never double-submit). UI immediately shows a "grading" state — it never blocks on the network for the score.
2. **Gateway**: authenticated zone — JWT presence-check, submit-storm rate limit → `exams-svc`.
3. **`exams-svc`**: accepts durably (final answers persisted, attempt closed), deduplicates by key, emits `exam.submitted` via outbox → returns **202 + a result handle**, not a score. Scoring is async by design — the submit storm (10k in minutes) lands in Kafka, not in request latency.
4. **Scoring splits in two**:
   - *Objective* (18 IELTS types etc.): exams-svc workers run the ONE authoritative scorer — deterministic, seconds.
   - *Subjective* (speaking audio refs, writing): `grading.requested` → **`ai-grading-svc`** (provider adapters: Azure Speech per audio, LLM for writing) → `grading.completed` events back. Typical: 1–5 minutes.
   - exams-svc merges progressively → `exam.scored`.
5. **Fan-out on events**: `report-svc` (marts/rollups), **`personalization-svc` (the data loop closes here — mastery estimates, SRS, weakness signals)**, `pdf-svc` (transcript render → MinIO → CDN), `notify-svc` (result-ready nudge), read-model (history).
6. **FE gets the result**: status endpoint (pending → partial → scored) via generated clients, or WS push if connected; progressive display is natural ("Listening 350/495 ✓ · Speaking: grading…").

Failure contract: the 202 means the submission is DURABLE — a student never re-submits because of a worker crash; retries + DLQ handle scoring failures, the status endpoint is the single truth, and trace-id makes the "I lost my answers" complaint one query (§16.2). If an AI provider degrades, partial results ship and the subjective part stays visibly pending under an SLA timer that pages ops.

Contrast with today: submit currently blocks on synchronous scoring and carries up to 1 minute of autosave loss risk; the new contract is durable-accept + async + progressive — same user-facing speed for objective scores, no loss window, resilient to storms.

### 3.6 Multi-vertical exam structure (THPT · SAT · IELTS · TOEIC · Cambridge Kids on ONE engine)

**Separate the ENGINE from the VERTICAL.** The engine is vertical-agnostic; each vertical (THPT, SAT, IELTS, TOEIC — and any future one) is a *definition package* plugging into it. A new vertical must cost a package, zero engine edits — that is the litmus test of this structure.

```
app/remotes/exams/src/
├── engine/                # session state machine, timer, navigation, autosave/submit,
│                          # proctoring signals — knows NOTHING about any exam brand
├── question-types/        # plugin registry + shared plugins (single/multi-choice, fill-in,
│                          # drag-drop, matching, true-false, essay, speaking-record…)
│                          # a plugin = JSON schema (validation) + renderer + scorer rule
└── verticals/             # ONE definition package per vertical:
    ├── ielts/             #   sections, enabled plugins, timing, navigation rules
    ├── toeic/             #   2 parts one paper, no return, audio plays once
    ├── sat/               #   adaptive module config + embedded calculator
    ├── thpt/              #   subjects (toán/lý/văn…) as sub-configs; T/F-with-reasoning;
    │                      #   math formula rendering (mathlive/katex)
    └── cambridge/         #   Starters · Movers · Flyers · KET · PET as sub-configs;
                           #   picture-interactive types; shields scoring; kid UI theme
services/exams-svc/src/domain/scoring/
├── engine/                # rule evaluation (rule-engine heritage)
└── transforms/            # toeic-990.ts · ielts-band.ts · sat-1600.ts · thpt-10.ts
                           # · yle-shields.ts (Starters/Movers/Flyers 1–5 shields/skill)
                           # · ket-pet-scale.ts (Cambridge English Scale + Pass/Merit/Distinction)
contracts/exams/schemas/question/   # per-type JSON schemas — shared truth FE + BE + validators
```

Three engine capabilities make all five verticals fit:

1. **Test structure as a tree with branching** (section → part → question): covers TOEIC's linear paper, IELTS's separate skill sessions, THPT's multi-subject, AND SAT's *adaptive modules* (module-2 difficulty selected by module-1 performance) without engine changes.
2. **Question-type plugin registry**: vertical-specific types (IELTS Matching Heading, SAT grid-in + Desmos, THPT đúng/sai+kết luận with dual input) register as plugins; plugins never know which vertical uses them.
3. **Configurable scoring pipeline**: one authoritative scorer; per-vertical raw→scaled transforms; AI scoring (IELTS speaking/writing) is just a scorer plugin that calls `ai-grading-svc`.

Hard parts named honestly (each is engine work done ONCE, not per-vertical): SAT adaptive branching + embedded calculator; IELTS 4 separate skill sessions with recorded speaking; TOEIC single-play audio with no-return; THPT multi-subject definitions, formula rendering, and the dual-input true/false-with-reasoning type; **Cambridge Kids** picture-interactive types (point-to-picture, draw-a-line, colouring — canvas-based answers, not text), a kid-grade UI theme (large touch targets, audio-first, minimal reading), shields scoring — and the strictest PDPD tier yet: YLE test-takers can be 6–8 years old.

### 3.7 Frontend architecture — the complete picture

**Four surface types** (runtime choice per §11.5): `shell` + `remotes` (Vite/MFE), `app/admin` (Vite SPA), `app/landings` (Next SSR). One design system (`@wakii/ui-kit` from npm), one state contract (§14), one client contract (generated from `contracts/`).

**Shell is the experience brain**: owns auth/session (RTK + httpOnly cookie), navigation, the vertical switcher (English · THPT · Cambridge Kids mount the same remotes with different definitions), analytics injection (consent-gated, one point — §16.4), and one error boundary PER REMOTE — a crashing remote degrades to a fallback card; it never takes the portal down.

**Remote isolation rules (enforced by lint + review, not hope)**:
1. Remotes never fetch backends directly — only via `app/shared` generated clients.
2. Remotes never import each other — only `@wakii/ui-kit`, `app/shared`, their own code.
3. Each remote deploys independently (versioned `remoteEntry`); the shell loads them lazily per vertical and prefetches on intent (hover/menu open).

**Layout & navigation ownership**:
- **Shell owns the chrome**: global navbar (Wakii logo, vertical switcher, notification bell, user menu), the page frame, and mobile navigation. Only the shell can guarantee consistent chrome across all verticals — and it owns the session state the navbar displays.
- **Remotes declare, shell renders**: each remote exports its nav entries (label, icon, route) via its `routes/` definition; the shell aggregates them into the navbar. The shell never hardcodes a remote's menu, and a remote never renders the navbar.
- **Remotes own their local layout** inside the mounted area: exams' section tabs/timer/answer-sheet sidebar, lms-student's course sidebar — portal chrome stays out.
- **Layout PRIMITIVES live in `@wakii/ui-kit`** (PageHeader, NavItem, Sidebar, tabs) — composition lives in shell/remotes. Never a forked navbar.
- **Chrome modes via contract**: the shell exposes `full | minimal | hidden`. Exam-taking mode requests `hidden` (full-screen, navigation-away becomes an integrity signal — §16.6); dashboards use `minimal`.
- **Admin SPA and Next landings own their entire layouts** — they are separate surfaces with their own headers/sidebars, sharing only tokens and primitives.

**Theming — three layers**: `@wakii/ui-kit` tokens = the Wakii brand; a vertical theme = a token override package (Cambridge Kids ships its own: larger touch targets, audio-first flows — §3.6); landing sites (dolacademy, tuhoc) are site configs. No component forks for theming — tokens only.

**Performance at 10k concurrent (FE side)**: remoteEntry + assets served from the self-hosted CDN with long-cache immutable hashing; per-remote bundle budget enforced by `verify:quick` (a remote over budget fails CI); fonts/icons split; the exam engine's heaviest assets (audio players, Desmos/math, canvas types) load per-section, not at login.

**Dev experience**: every remote runs standalone against MSW mocks generated from contracts (§11.2) — FE builds features with zero BE running; Storybook lives upstream in the ui-kit repo; `pnpm gen:feature` scaffolds inside a remote.

**FE observability**: Sentry per surface with the gateway trace-id attached by the shared fetch wrapper — a student's error report correlates to the same trace as the BE logs (§16.2).

### 3.8 Vertical classification model (THPT · Cambridge · IELTS · SAT · TOEIC)

Classification is **multi-dimensional metadata on the vertical definition — never code branching**. Every vertical package (§3.6) carries:

```yaml
vertical: cambridge/ket        # package path
subject: english               # english | math | physics | literature | multi (THPT)
ageBand: 11-15                 # kids 6-12 | teens | adult — drives UI theme + portal grouping
purpose: international-cert    # intl-cert | vn-entry | vn-graduation | aptitude | skills
cefr: A2                       # pre-A1…C2 — null for non-English (SAT math, THPT toán)
scale: ket-pet-scale           # scoring transform (§3.6)
structure: 3-papers            # tree template id
integrity: standard            # standard | proctored-fullscreen
```

| Vertical | Subject | Age | Purpose | CEFR/scale | Structure |
|---|---|---|---|---|---|
| Starters/Movers/Flyers | English | 6–12 | YLE cert | pre-A1→A2 | 3 skills, canvas-heavy |
| KET / PET | English | 11–15 | A2/B1 cert | A2 / B1 | 3 papers |
| IELTS | English | 16+ | Academic intl | B1–C2 (band 4–9) | 4 separate skill sessions |
| TOEIC | English | adult | Career | 10–990 | 2 parts, one paper, no-return |
| SAT | English+Math | 16–18 | US admission | 400–1600 | adaptive modules + calculator |
| THPT k10/k12/g12/hsa | **multi** | 15–18 | entry / graduation / aptitude | thang 10 / quy đổi | per-subject definitions |

Two modeling rules that keep this clean:

1. **A USER is never "in" a vertical.** Users have a profile + goals + enrollments that point at verticals. A student can move KET→IELTS or take THPT toán + IELTS simultaneously. Vertical is a property of the TEST, not of the person — putting users in vertical silos would break the personalization loop.
2. **CEFR is the bridge across English verticals** (Starters pre-A1 … PET B1 … IELTS B1–C2): `personalization-svc` tracks mastery on the CEFR scale, so a learner's path is CONTINUOUS across verticals — "em xong PET (B1), sẵn sàng luyện IELTS 5.5" is one query, not a migration. Non-English subjects track their own scale on the same profile (subject dimension, §3.3).

### 3.8.1 Sub-item catalog (the levels BELOW vertical — data config, not code)

Sub-items are simply deeper levels of the §3.6 structure tree: `vertical → subject → paper/module → part → question-type`. Personalization targets **part** granularity. Summary per vertical (authoritative source = the legacy question banks + characterization, not this table):

- **IELTS**: Listening P1–4 · Reading 3 passages × ~13 type forms (the 18 inventoried types) · Writing T1 chart/T2 essay · Speaking P1–3
- **TOEIC LR**: 4 parts (Photographs, Q-Response, Conversations, Talks / Incomplete Sentences, Text Completion, Reading single+multi) — 200 Q, 5–495/skill; confirm TOEIC SW scope
- **SAT digital**: RW (54 Q: Crafts&Structure, Information&Ideas, Standard English, Expression of Ideas) + Math (44 Q: Algebra, Advanced Math, PS/Data, Geometry/Trig + grid-in, Desmos) — ×2 adaptive modules
- **KET/PET**: R&W (KET 7 parts / PET Reading 5 + Writing 3 incl. 100-word essay) · Listening (5/4 parts) · Speaking paired (2/4 parts), Cambridge Scale
- **YLE**: 3 papers, shields 1–5/skill; Starters answer-by-canvas
- **THPT**: k10 (Toán+Văn, +Ngoại ngữ HN — **per-province variants**), g12 (Toán, Văn, Ngoại ngữ + 1 elective; new true/false format since 2025), hsa (Toán, Văn, KHTN, KHXH, Ngoại ngữ) — **regional sub-config is a THPT-specific dimension; province list = Open Question**

What the classification powers: portal vertical-switcher grouped by ageBand (a parent of an 8-year-old sees Cambridge, not SAT), personalization paths, landing/marketing segmentation, and reporting cohorts along any dimension.

### 3.9 Internal surfaces — three kinds, not one admin (rewritten after the 4-agent admin deep-read)

The deep-read of ~800 admin pages overturned the first draft ("one admin SPA, 8 areas"). Internal work splits into **workspaces**, **one product**, and **true back-office**:

**A. Workspaces — remotes in their own right** (dedicated role, queue-centric daily UX that would die inside a generic admin):

| Remote | Team | Absorbs | Deep-read facts |
|---|---|---|---|
| `authoring` | Data Entry | online-test-v2 `admin`/`admin-global`/`admin-china` (already ONE component set parameterized by `MarketEnum` — vertical-as-config in the wild), course-data-entry test assembly, assessment QA previews, marking views | 22+ Slate per-type editors; autosave + edit-conflict tracking + revisions + Excel bulk import + AI-explanation queue; hand-picked assembly (no random pools). Governance gap to FIX: the author self-publishes — no reviewer role exists today |
| `cs-ops` | CS staff | `lms-eccs` (235p) + the ECCS core of `marketing` (124p — misnamed; it IS the CS-care admin) | A queue-centric care system: goi-vang / red-flag (evidence + edit-locks) / tickets / 11 request types / makeup-scheduling state machines; tasks backend-generated with deadlines; per-CS KPI leaderboard |
| `lms-teacher` | teachers | already a remote | the assignment-correction queue already embeds teacher pages — becomes native |

**B. The Referral product** — real money, spanning user + internal surfaces: `referral-user` portal (public: personal codes, wallet, withdrawal — user-facing, NOT admin), `referral-admin` console (KYC approval, withdrawal lifecycle `pending→transferred→received/complaint`, fraud monitoring — money governance, audit-grade), `referral-sales` console (ex-`sale-admin`, misnamed: redemption triage `need-contact→contacted→assigned→expired`). Backed by `referral-svc`; every money mutation lands in audit tables.

**C. Back-office — one `app/admin` SPA with areas:** `operations` (CD/PD course ops — today ONE implementation wearing two near-identical role shells, ~245 pages of pure duplication; merged here, plus student-360° and statistics), `content` (Directus replacement + memories moderation), `support` (impersonation, student-data requests), `system` (flags, experiments).

Rules kept + new from the deep-read: gateway staff zone replaces today's weak client-side localStorage role gates; every write audit-logged; PII views logged; bulk-first UX; vi/en from day 1. New facts: the video-DRM license proxy (`video-cert` / `video-license-key` API routes) is `media-svc` scope; `HUBSPOT_API_KEY` has NO consumer in code (HubSpot is deep-link only — rotate and drop the key); `police` and `ec-cs-uef` are duplicate shells (a company flag) — both die in the merge. From the student-page read: online-test-v2's blog/dictionary/samples/SEO trees are a CMS feeding the landing apps — they move to CONTENT authoring (content-svc + landings), not the exam authoring workspace.

**Applying the design to online-test-v2 (the collapse plan):** keep the entity model (`Test → TestSection → QuestionGroup → Question` + revisions + market — it is sound), kill the ~670 copy-pasted page trees, add the missing governance. Order: (1) Slice 0.5 characterizes v2's three living contracts — `setup/save|publish|discard` semantics, section/question schemas, and `valid-for-pick` (the seed of `contracts/exams` authoring API); (2) merge admin-global/admin-china into admin FIRST (else every migration edit triples) and make the `_app.tsx` glob ACL config-driven BEFORE any route change; (3) build the `authoring` workspace as ONE page set at `authoring/[vertical]/[subject]/[skill]/[mode]` driven by vertical definitions — prove it with the two extremes first (ielts = richest rich-text, g12-math = formulas) and add the review/approve step; (4) CMS trees move with Slice 5 content; playground/checkUrl/dead index retire; v2 freezes at S6.

The per-type creation-flow read confirms the collapse: EVERY type already implements the same `StepHeader` wizard (basicInfo → import? → content | selectExisting → preview → publishFor), so one config-driven wizard covers the shell — `steps[]` + `contentEditor: flat | section | speaking | writing | assembler` + an api map. Four things are genuinely NOT unifiable (they stay as engine capabilities, not configs): speaking's avatar-audio prompt model and writing's sample-response model vs MCQ; the entity GRAPHS (SAT's three-tier section→module→full vs g12's flat vs TOEIC's book wrappers); per-type API services with market routing; collaboration locking and publish-target semantics (publishFor vs assign-to-user vs listed/ordering). Unify in this order: BasicInfo / PublishFor / Preview / SEO / history first (literal clones today) — and reconcile the DRIFTED step-factory copies before merging (k10's import-validation vs g12's queue-polling have silently diverged — same-looking steps, different behavior).

## 4. Slice Roadmap

Every slice must ship to real users and be a safe stopping point. Numbers are effort order, not calendar promises.

| # | Slice | Content | Exit gate |
|---|---|---|---|
| 0 | Bootstrap the factory | Scaffold via `create-wakii-stack` (pruned); parallel gateway (no traffic yet); CI/CD + `verify:quick` + gitleaks; **ui-kit gap analysis vs the 1,422 antd imports**; CDN topology decision | One PR merged, deployed and verified green on the new rail |
| 0.5 | Characterization tests (parallel track, starts immediately) | Tests locking legacy behavior (scoring rules, edge cases), starting at `libs/domains/online-test` — written against the OLD repo, valuable even if the program stops | Test suite green enough to act as the oracle for the exams slice |
| 1 | Greenfield domain | `ai-mock-test` remote + `ai-grading-svc` born on the new stack — proves the whole rail (contracts, Kafka async jobs, speech WS, PDF report) with zero migration risk | Real users, baseline metrics captured |
| 2 | Identity | `auth-svc` + Firebase token federation; 100% user migration (scrypt hashes); all later slices assume the new auth | Old and new logins work simultaneously, zero disruption |
| 3 | Exams — split **3a English vertical** (~500k LOC domains) then **3b THPT vertical** (k10/k12/g12/hsa, ~216k LOC; THPT question types incl. true/false-with-reasoning join the same type system) | Remote `exams` + scoring services (ONE authoritative server-side scorer); dual-write of exam data starts EARLY (longest soak); speech WS on Kafka + Redis | First real exam fully on the new stack |
| 4 | LMS | Portal shell + lms remotes; learning content migrates | Teachers and students work in the portal on the same day |
| 5 | Content & landings | `content-svc` (mini-CMS) + 6 landings on Next/Astro; **SEO-parity diff suite** must be green before each cutover | Organic traffic/index metrics do not dip after cutover |
| 6 | Edge & teardown | Admin apps, email, qr; **decommission Firebase/AppSync/Directus/old gateway/old CDN** | Legacy cloud bill goes to zero |

## 5. Data Migration & Contract Strategy

**Contract-first from day one.** `contracts/` (OpenAPI + spectral CI) is the single source of truth; legacy and new apps both consume it through the gateway throughout the transition — the "never move both ends of a contract at once" rule.

Each domain migrates in three phases, with the legacy system always the stable anchor:

1. **Replicate** — sync Firebase/AppSync/Directus → Postgres (export/CDC). Legacy remains the source of truth.
2. **Dual-write** — write both systems via the outbox pattern on Kafka (saga + DLQ already in the stack); periodic reconciliation via checksums; legacy stays authoritative for reads.
3. **Domain cutover** — reads switch to the new system; reverse-writes to legacy continue for at least 4 weeks (default; per-domain tuning allowed) as a safety net; then legacy writes are turned off. Every cutover has a rehearsed, data-copy-backed rollback plan.

Auth bridge: the gateway accepts both Firebase and `auth-svc` tokens (session mapping table) for the duration, so no application ever has to jump systems mid-air.

## 6. Testing Strategy

- **Characterization tests** (Slice 0.5, on the old repo, starts today): lock legacy behavior as the oracle for rewrites.
- **New stack:** the wakii standard — unit + contract tests (spectral, schema compatibility) + MSW presets for FE + smoke e2e per slice; `verify:quick` is the one-command gate; CI blocks merge on red.
- **SEO landings:** automated parity suite (rendered HTML diff, meta tags, sitemap, redirect map) must pass before each landing cutover.
- **Exams:** load testing shaped like real exam-day traffic spikes; saga/DLQ rollback drills before touching a real exam.

## 7. Milestones

| ~Month | Event | Business meaning |
|---|---|---|
| 3 | Factory green + characterization baseline | Go/no-go for Slice 1 |
| 6 | Greenfield domain live + auth-svc federated | First proof with real users |
| 12 | **First real exam 100% on the new stack** | The program's biggest checkpoint |
| 18–24 | LMS portal live + landings cut over | The 35 apps begin collapsing into 1 portal |
| 24–36 | Edge apps done; legacy infra shut down | Legacy cloud bill at zero — the "clean sweep" goal |

Honest envelope: 18–36 months depending on team size, given ~2.5M LOC of FE, an entire BE, and the zero-downtime constraint.

## 8. Risks & Mitigations (ranked by burn potential)

| # | Risk | Mitigation |
|---|---|---|
| R1 | **Self-hosted CDN** loses the provider's global edge network; bandwidth and DDoS protection become our problem | Slice 0 decides topology: start with MinIO + 1–2 cache nodes in Vietnam, measure real cache-hit/bandwidth, scale incrementally. Infrastructure can grow without a big bang |
| R2 | Auth migration (scrypt hashes, session bridge) — hardest workstream | Token federation + rehearsals on data copies + N-week rollback window |
| R3 | Exam-session contract: 60s autosave + resume semantics, exact time math (incl. `GAP_TIME_DURING_TEST=2`), and the client/server SCORING SPLIT-BRAIN (IELTS types scored server-side, dictation/junior client-side) | Golden-master tests on `prepareDataForSubmit()`; declare ONE authoritative scorer (server-side); dual-run one real exam cycle |
| R4 | `@wakii/ui-kit` gaps vs 1,422 antd imports | Gap analysis in Slice 0; missing components get contributed back into ui-kit (same team — wins both ways) |
| R5 | Real exams must never fail | Exam cutover only immediately AFTER an exam cycle (never before); freeze windows around exam seasons |
| R6 | Team ramp on polyglot BE (Node/Spring/Go/.NET) | Slice 1 uses a Node service (most familiar); Go enters at Slice 3 once the rail is proven |
| R7 | Program cancelled mid-way | Slice model: everything already shipped retains standalone value; no all-in milestone exists |
| R8 | **Rebrand × replatform collision** (DOL → Wakii English): changing brand AND platform on the same surface at the same time doubles SEO/UX risk | Sequencing rule: a surface changes platform OR brand, never both in one cutover; 301 map + Search Console migration run as its own rehearsed step |
| R9 | **Student data = PII, often minors** — Vietnam PDPD (Decree 13/2023) consent, retention, deletion duties apply to every migration copy | Data inventory per schema at Slice 0; retention policy written before the first replicate phase; deletion requests honored across primary + shadow copies |

## 9. Open Questions

1. CDN POP topology and bandwidth budget (must close in Slice 0).
2. ~~Exact greenfield domain for Slice 1~~ — **DECIDED: `ai-mock-test` remote + `ai-grading-svc`**.
3. Team-size assumption behind the 18–36-month envelope (validate at Slice 0 exit).
4. Whether `dolvn-redirect`, `qr`, and `email-template` migrate at all or simply retire (decide at Slice 6 intake; `email-template` now leans toward `notify-svc` templates).
5. Search engine: Postgres FTS vs dedicated (Meilisearch/Elasticsearch) — legacy has 33 Elasticsearch call sites; decide at Slice 5 intake on measured content volume.
6. Billing/invoicing destination: legacy admin shows invoices (71 call sites) but no FE payment gateway — confirm whether payment processing stays in legacy BE permanently or moves behind the gateway.
7. Brand rollout: domain strategy and vertical naming (platform `Wakii` · `Wakii English` · THPT vertical name) and timeline — must NOT coincide with any platform cutover (R8).
8. i18n scope: `admin-china` hints at non-Vietnamese operators — does Wakii English need multi-language admin from day 1?

Raised in the final clarification round (owner input pending):

9. Real team size & skill mix (BE-capable vs FE-only; prior self-hosted ops experience) — unlocks the capacity model and the minimum-viable roster decision.
10. Production orchestration platform for the new stack: docker compose on VMs vs Kubernetes vs undecided — the deployment story for 13 services + Kafka/Postgres/Redis/MinIO is currently unspecified in this doc.
11. Monthly budget envelope for self-hosted ops (CDN bandwidth, MinIO nodes, LLM/speech API spend) — gates the CDN topology decision.
12. Location and availability of the LEGACY BE source (services behind apigateway, incl. the server-side IELTS scoring implementation) — porting the scoring engine without it means reverse-engineering from behavior; sizes Slice 3.
13. Real current data volumes (active students, attempts/year, audio GB, Firebase/AppSync/Directus store sizes) — validates or corrects the growth-model assumptions in §12.3.
14. Exam calendar & safe windows (which months are green for the exams cutover, this year and next).
15. On-call staffing: does the team have a production on-call tradition, or must it be built alongside the self-hosted infra?
16. Business deadlines (school-year cycles, contracts, funding milestones) that constrain slice dates.

## 10. Success Criteria

- All user-facing product runs on the wakii stack (1 portal + remotes + Next/Astro landings).
- Firebase, AppSync, Directus, the old gateway, and the vendor CDN are fully decommissioned; their bills are zero.
- Zero-downtime throughout; 100% of mandatory data (accounts, exam history, learning records) migrated.
- The new system carries tests from day one (`verify:quick` green) — the 0-test debt is not recreated.

## 11. Target Repo Structure

New repo (working name `wakii`, per the rebrand decision in §15). Scaffolded from `create-wakii-stack` + prune; consumes `@wakii/ui-kit` from npm.

**Legend:** `S#` = slice that creates/populates the item · `†` = transitional — carries a removal milestone (slice 6).

```
wakii/
│
├── contracts/                          # OpenAPI — THE source of truth; spectral CI blocks merge
│   ├── auth/            # S2 — login, sessions, token exchange
│   │   └── openapi.yaml + schemas/
│   ├── exams/           # S3 — scoring, exam sessions, results
│   │   └── openapi.yaml + schemas/
│   ├── lms/             # S4 — courses, syllabus, classes, progress
│   ├── content/         # S5 — blog, dictionary, grammar content
│   ├── pdf/             # S3 — render jobs, template registry, signed retrieval
│   └── media/           # S3/S6 — audio jobs, file upload/download
│
├── platform/                           # infra composition — zero business logic
│   ├── gateway/
│   │   ├── nginx.conf                # JWT presence-check, /remotes/* registry
│   │   └── routes/                   # per-domain routes; URLs MIRROR legacy apigateway
│   ├── compose/
│   │   ├── docker-compose.yml        # local: all services + Kafka + Postgres + MinIO — one command
│   │   └── docker-compose.{staging,prod}.yml
│   ├── kafka/
│   │   ├── topics.yaml               # replaces legacy kafka-rest
│   │   └── kafka-init/               # anti-topic-race init job (from the stack)
│   ├── storage/
│   │   ├── minio/                    # buckets + lifecycle policies (replaces FPT S3)
│   │   └── cache-nodes/              # SELF-HOSTED CDN — nginx cache per POP (topology: S0 decision)
│   └── redis/                        # ephemeral state: WS presence, rate limits,
│                                      #   speech-stream sessions, hot autosave buffer
│
├── services/                           # BE — schema-per-service; cross-service = Kafka/API only
│   ├── auth-svc/                      # node   S2 — replaces Firebase Auth; scrypt hash migration
│   │   └── sync/ †                    #   dual-write worker, removed in S6
│   ├── exams-svc/                     # node   S3 — scoring engine + exam data (longest dual-write soak)
│   │   └── sync/ †                    #   RTDB/AppSync → Postgres
│   ├── exam-session-svc/              # node   S3 — WS on Kafka + Redis: speech streaming, presence,
│   │                                  #   session sync (today only 60s polling autosave exists)
│   ├── lms-svc/                       # node   S4 — courses, syllabus, classes, progress
│   ├── content-svc/                   # node   S5 — self-built mini-CMS; replaces Directus + GraphCMS
│   │   └── sync/ †                    #   Directus/GraphCMS content import
│   ├── media-svc/                     # node   S3/S6 — audio processing (moved off Cloud Run) + MinIO mgmt
│   ├── pdf-svc/                       # node   S3 — server-side PDF generation (Playwright/Chromium):
│   │   └── templates/                 #   transcripts, score reports, certificates — async render jobs
│   │                                  #   on Kafka → output to MinIO → served via self-hosted CDN
│   ├── ai-grading-svc/                # node   S1 — async AI scoring (speaking/writing/essay) + AI
│   │                                  #   explanations; Kafka in → provider adapters → result events;
│   │                                  #   short-lived speech tokens to browsers (no long-lived keys)
│   ├── notify-svc/                    # node   S4 — in-app notifications + email dispatch (liquidjs
│   │                                  #   templates); events in → email/notify out; audit trail
│   ├── report-svc/                    # node   S1(ingest)→S4(dashboards) — CQRS read side: Kafka
│   │                                  #   events → denormalized marts + rollups → dashboard/report
│   │                                  #   APIs; recurring reports compose pdf-svc + notify-svc
│   ├── personalization-svc/           # node   S4 flagship — learner profiles (event-sourced),
│   │                                  #   SRS review scheduler, next-best-action, recommendations;
│   │                                  #   the differentiation layer — see §17
│   ├── referral-svc/ …                # node   S6 — edge domains batch
│   └── auth-bridge/ †                 # node   S2 — Firebase ↔ auth-svc token federation; removed in S6
│
├── app/                                # FE — @wakii/ui-kit FROM NPM; no local ui-kit copy
│   ├── shared/                        # S0 — generated API clients (from contracts/, never hand-written),
│   │                                  #      types, utils, @wakii/shared-logic (ported pure TS from
│   │                                  #      legacy libs/utils), Tailwind theme tokens, icon assets
│   ├── shell/                         # S1 — PORTAL: Module Federation host — login, nav, routing, session
│   ├── remotes/
│   │   ├── ai-mock-test/              # S1 — greenfield; proves the whole rail, zero migration
│   │   ├── exams/                     # S3 — 12 legacy apps → ONE remote; test type = config
│   │   │   └── configs/               #      toeic.ts, sat.ts, junior.ts, ielts.ts …
│   │   ├── lms-student/               # S4 — absorbs lms-student/toeic/grammar/mental-model…
│   │   ├── lms-teacher/               # S4
│   │   ├── authoring/                 # S3 — Data Entry workspace: 22 Slate editors, test
│   │   │                              #   assembly, assessment QA; market-parameterized (§3.9)
│   │   ├── cs-ops/                    # S4 — CS staff queue: goi-vang/red-flag/ticket/KPIs
│   │   └── referral/                  # S6 — referral PRODUCT: user portal + 2 consoles
│   ├── admin/                         # S6 — internal SPA: sale-admin, referral-admin/user, email, qr
│   └── landings/                      # S5 — Next/Astro variant; SSR/SEO preserved
│       ├── blog/   ├── dictionary/   ├── grammar/   └── dolacademy/
│
├── create-wakii/                       # internal scaffolder (prune manifest from create-wakii-stack)
│                                       #   pnpm gen:service / gen:app / gen:feature --json
├── docs/
│   ├── adr/                            # decision records: self-hosted CDN, scrypt, WS-Kafka,
│   │                                   #   no-local-ui-kit, schema-per-service…
│   ├── superpowers/specs/              # this file + per-slice specs
│   └── runbooks/                       # per-domain cutover + rollback, CDN/Kafka ops, exam-day on-call
├── scripts/
│   ├── verify/                         # `pnpm verify:quick` — one command, CI gate
│   ├── reconciliation/                 # dual-write checksum comparison + reports
│   └── seo-parity/                     # rendered-HTML/meta/sitemap/redirect diffs — gate for S5
├── pnpm-workspace.yaml                 # contracts, platform, services/*, app/*
└── package.json                        # verify:quick, gen:*, compose commands
```

### 11.1 Anatomy of a service — every folder under `services/` has this shape

```
services/<name>/
├── src/
│   ├── api/            # handlers implementing ../../contracts/<domain>/openapi.yaml
│   ├── domain/         # business logic — pure, unit-tested, no IO
│   ├── db/             # repository layer + migrations — THIS service's schema only
│   └── events/         # Kafka producers/consumers; the outbox pattern lives here
├── sync/ †             # transitional dual-write for THIS service's data only
├── Dockerfile
└── package.json        # own tests; wired into verify:quick
```

Two rules keep services honest: the contract is referenced **by path, never copied** (drift is structurally impossible), and each DB schema is owned **exclusively** by its service — no other service's migration ever touches it.

Stateless renderers (e.g. `pdf-svc`) additionally carry a versioned `templates/` folder — a template change is a code change: reviewed, versioned, and rolled back like any other commit.

### 11.2 Anatomy of a remote — every folder under `app/remotes/` has this shape

```
app/remotes/<name>/
├── src/
│   ├── features/       # pnpm gen:feature output — self-contained feature folders
│   ├── routes/         # routes registered into the shell's navigation
│   └── module-federation.config.ts   # what this remote exposes
├── mocks/              # MSW presets generated from contracts — develop without a backend
└── package.json
```

Remotes never call a backend directly: they import clients from `app/shared` (generated) and mount through the shell — so every remote runs standalone in dev via mocks and inside the portal in prod.

### 11.3 Structural principles (worth more than the tree itself)

1. **`contracts/` precedes all code** — both `services/` and `app/shared/` generate clients from it; nobody hand-writes an API client. This is what enforces "never move both ends of a contract at once".
2. **Each service owns its schema; cross-service is Kafka/API only — no shared tables.** Every service carries its own transitional `sync/` dual-write worker (rather than one central migration tool) because data ownership is per-service.
3. **Whatever is temporary must be loud**: `auth-bridge/` and the `sync/` workers are named and carry removal milestones (slice 6) — to prevent temporary bridges becoming permanent.
4. **The legacy `doltech` repo is NOT restructured** — it freezes as the strangler anchor, hosts the characterization tests (slice 0.5), and retires in slice 6. Two repos exist throughout the program: old to run + lock behavior, new to build.
5. **No local ui-kit copy** — `@wakii/ui-kit` is installed from npm like any dependency. Product-specific gaps are contributed back **upstream to the ui-kit's own repository**, never parked as a fork inside this repo.

### 11.4 Current → target mapping

| Current (doltech, legacy) | Target (wakii) |
|---|---|
| `libs/domains/online-test`, entrance/final-test logic | `services/exams-svc` + `app/remotes/exams` |
| `libs/modules/*` (103 modules) | dissolved into remotes/services by domain |
| `libs/ui` (design tokens, widgets) | consumed via `@wakii/ui-kit` (npm); gaps contributed back **upstream to the ui-kit repo** |
| `libs/custom-icon` | `app/shared` icon assets (candidates to move upstream into ui-kit) |
| `libs/core` (api/auth/routing/storage) | `app/shared` + `services/auth-svc` + `platform/*` |
| `apps/lms-*` (9) | `app/shell` + `app/remotes/lms-student` / `lms-teacher` |
| `apps/landing-*` (6, SEO) | `app/landings/*` (Next/Astro) |
| `apps/sale-admin`, `referral-*`, `email-template`, `qr` | `app/admin` |
| `apigateway.dol.vn` | `platform/gateway` |
| `kafka-rest.dolenglish.vn` | `platform/kafka` |
| Firebase Auth + RTDB | `services/auth-svc` + `services/exam-session-svc` |
| Directus + GraphCMS | `services/content-svc` |
| audio-service (Cloud Run) | `services/media-svc` |
| FE-side PDF (`libs/utils/pdf.tsx` + react-pdf, `view-transcript`, `sat-score-evaluation` modules) | `services/pdf-svc` — server-side rendering: consistent fonts/output, no client jank, batch capability |
| FPT CDN + S3 | `platform/storage` (MinIO + cache nodes) |



### 11.5 FE runtime per cluster — Vite vs Next.js (evidence-based)

Decision rule: **needs search-indexable URLs or social previews → Next.js; behind login / internal tool → Vite.** Signals measured across all 35 apps (2026-10-29): 19 apps carry login/forbidden auth pages (zero SEO value); SEO activity (next-seo usage) concentrates in exactly 6 landing apps (2–32 usages each). Notably NO app ships robots.txt/sitemap today — SEO infrastructure is a gap the rebuild fixes, not a constraint to preserve.

| Runtime | Apps (current) | Target |
|---|---|---|
| **Vite (MFE)** | online-test-v2, entrance-test ×5, final-test ×3, mid-final-test, course-exercise-v2, lms ×9 (student, teacher, toeic, grammar, mental-model, eccs, course-management, ai-mock-test, v2), marketing | `shell` + remotes `exams`, `lms-student`, `lms-teacher`, `ai-mock-test` |
| **Vite (admin SPA)** | sale-admin, referral-admin, referral-user (dashboard), qr, email-template (dev tool) | `app/admin` |
| **Next.js (SSR/SSG)** | landing-blog, landing-blog-detail, landing-dictionary, landing-grammar, landing-dolacademy (32 next-seo usages — also the largest app at 26k LOC), landing-tuhoc (12) | `app/landings` — ONE multi-site Next codebase (blog/dictionary/grammar patterns shared; dolacademy + tuhoc as site configs) |
| **Not an app** | dolvn-redirect (301 map → gateway rules), online-test (empty shell → delete), course-exercise (playground → retire) | — |

Notes: referral-user's public invite pages need Open Graph previews → gateway edge meta-injection or a thin prerender; its authenticated dashboard is Vite. Astro stays an option for pure-content sections; Next.js is the default for team familiarity. Next landings deploy behind the same gateway but do NOT join Module Federation.

## 12. Data Architecture

**Scale targets (owner-stated): 10,000 concurrent users; large data growth (attempts/answers grow unbounded).**

**One PostgreSQL cluster, one schema per service — isolation enforced by privileges, not by convention.**

- Each service connects with its own DB role scoped to its schema only; other services cannot even read it. Cross-service data access = Kafka events or service APIs; cross-schema JOINs are structurally impossible.
- Migrations live inside the owning service (`services/<name>/src/db/`); there is no central migration repo.

### 12.1 Schema map (initial)

| Schema | Owner | Holds | Legacy source |
|---|---|---|---|
| `auth` | auth-svc | users, credentials (scrypt hashes), sessions, roles | One-time Firebase Auth export (hashes included) + token bridge — NOT dual-write |
| `exams` | exams-svc | question banks, test forms, attempts, answers, results, scoring runs | AppSync + legacy apigateway services |
| `lms` | lms-svc | courses, syllabus, classes, enrollments, progress | legacy LMS services |
| `content` | content-svc | posts, dictionary entries, grammar pages, SEO metadata | Directus + GraphCMS export |
| `media` | media-svc | asset metadata (files in MinIO), audio jobs | audio-service + CDN metadata |
| `referral` | referral-svc | referrals, rewards | legacy referral services |
| `pdf` | pdf-svc | render job records (small) | — (new) |
| `ai_grading` | ai-grading-svc | grading job records, provider runs, cost/latency tracking (RESULTS live in `exams`, not here) | — (new) |
| `notify` | notify-svc | notifications, email delivery log, template registry | legacy notification data |
| `personalization` | personalization-svc | learner profiles (mastery estimates per skill/type/topic), SRS review schedules, next-best-action states, A/B experiment assignments | — (new; built from events, rebuildable) |

`exam-session-svc` and `auth-bridge` are deliberately SCHEMA-LESS: their state is Redis + Kafka only — nothing durable to own.

### 12.2 Deliberately NOT in Postgres

1. **Transient realtime state** (speech-stream sessions, WS presence; live autosave if upgraded) → **Redis** (`platform/redis`). Deep-read correction: the legacy exam session does NOT run on Firebase RTDB — sync is 60-second polling autosave + server-side resume; websockets today appear only for speech audio. Redis/WS therefore serve speech, presence, and any deliberate autosave upgrade — not a forced RTDB rewrite.
2. **Files** → MinIO; Postgres stores metadata only.
3. **Cross-service reporting** → never a cross-schema query: services publish events; **`report-svc` builds the read-model from Kafka** (§3.3). Starts on a Postgres `reporting` cluster of its own (denormalized marts + pre-computed daily/hourly rollups — dashboard queries stay aggregate-bounded); graduates to ClickHouse only when event volume or query complexity outruns Postgres. At 10k concurrent this separation is mandatory, not optional.

### 12.3 Data growth playbook (what activates, and when)

Growth sources ranked: `attempts/answers` (unbounded — every student × exam × question), **media/audio (the real byte driver: ~5MB per speaking answer)**, AI grading runs + cost records, notifications log. Content and users grow slowly — not first-order problems.

| Level | Trigger | Action |
|---|---|---|
| 0 — day 1 | always | Monthly partitions on `attempts`/`answers`/`results` (partition pruning keeps queries on hot months); Kafka-smoothed batch writes; pgbouncer; Redis TTLs everywhere |
| 1 — routine | partition ages past its read window (exam cycle closed + result final) | Detach → export (Parquet) → **MinIO cold bucket** → drop from Postgres. Ancient-transcript lookups served from the reporting read-model or on-demand restore |
| 2 — read pressure | result-season read spikes | Read replicas (already sized); analytics NEVER scans OLTP — Kafka-fed read-model only |
| 3 — write pressure | exam-day bursts saturating the shared cluster | `exams` graduates to its own cluster (§12.5) — move-and-repoint, no redesign |
| 4 — true scale-out | single-shard Postgres genuinely insufficient (low billions of hot rows — far beyond program horizon) | Sharding by exam-cycle via Citus or app-level — deliberately NOT designed for now; every earlier level exists to delay this |

Back-of-envelope sizing: ~100k students/year × 20 attempts × 100 answers ≈ 200M rows ≈ 150–250 GB/year with indices — with Level 1 archival the HOT table stays ≈ current year, comfortably single-node NVMe territory for years. Audio at ~5TB/year dwarfs it — which is why MinIO lifecycle policies (hot cache nodes → warm bucket → archive/delete per retention) and R9's PDPD retention duties (some minors' data must be DELETED, not archived) are part of this playbook, not an afterthought.

Monitored from day 1: partition sizes, index bloat, replication lag, MinIO bucket usage, Kafka topic disk — alerting thresholds defined in the Slice 0 runbook.

Rule of consistency: **anti-join across tiers** — Postgres holds the working set (hot), read-model holds the queryable past (warm), MinIO holds the immutable archive (cold). Nothing is ever in two tiers at once after cutover of a partition.

### 12.4 Access paths & latency budget — why retrieval speed is independent of total data size

Every access pattern gets its own path whose cost depends on the ACTIVE working set, never on historical volume:

| Access pattern | Path | Latency budget | Grows with |
|---|---|---|---|
| Loading an active test form | exams-svc in-memory cache (pre-warmed) | < 50 ms | number of ACTIVE forms (tiny) — not the question bank |
| Autosave during an exam | FE redux-persist buffer → WS/Kafka → batch write | instant locally; server async | session count only |
| Live session state | Redis (in-memory) | < 5 ms | concurrent sessions, not history |
| Fresh result / transcript | Postgres read replica + hot-month partition (pruning) | < 200 ms | current month's partition only |
| Student's full attempt history | Kafka-fed read-model (denormalized, one indexed query) | < 200 ms | that student's rows (bounded) |
| Content / dictionary / blog | CDN edge cache | ~ms at edge | nothing — hit ratio only |
| Ancient transcript lookup | Read-model first; MinIO + on-demand restore as fallback | seconds (rare by design) | archive size (irrelevant to OLTP) |
| Admin reports & analytics | Read-model only — never OLTP | query-shaped | — |

Mechanics that keep the hot partitions fast as months accumulate: partition pruning (plans touch one month), partial/covering indexes on hot partitions, per-partition REINDEX after close (never locks a giant table), per-partition autovacuum tuning, replica scale-out for read spikes.

Degradation signals watched from day 1 (Slice 0 runbook): p95/p99 per path above, partition scan ratios, cache hit ratios, replica lag. Response ladder when a budget slips: re-partition (e.g., weekly during exam seasons) → add replicas → index/read-model tuning → dedicated search engine (Open Q5) → Level 3/4 of the growth playbook.

### 12.5 Physical split policy (driven by the 10k-concurrent + growth targets)

Start with **one cluster + schema-per-service + pgbouncer + read replicas**, then split on evidence, not upfront:

| Trigger | First candidate | Action |
|---|---|---|
| Write bursts (10k concurrent × autosave/submit waves) | `exams` | Move to its own cluster; time-partition `attempts`/`answers` by month; archive closed exam cycles to object storage |
| Read-heavy traffic (landings during exam-result seasons) | `content` | Read replicas + CDN-first caching before any split |
| Failure blast radius (auth outage must not follow exams load) | `auth` | Small dedicated cluster — cheap insurance |
| Reporting scans | never on OLTP | Event-fed read-model on a separate store |

Rules that make splits painless: services already share nothing (no cross-schema FK/JOIN), so a split is move-and-repoint, not a redesign. Kafka buffers autosave bursts (batch writes), so the DB sees smoothed load. Connection budget: 10k concurrent users ≈ hundreds of pooled DB connections via pgbouncer — never user-count connections.

### 12.6 Data retention policy (defaults; finalized with legal at Slice 0)

Retention is a property of the data CLASS, defined per schema before the first replicate, enforced by engine-level lifecycles — never by someone remembering to clean up.

| Class | Hot (Postgres) | Warm (read-model) | Cold (MinIO) | Hard delete |
|---|---|---|---|---|
| Attempts / answers | 12–24 months (partition detach) | rebuilt on demand | Parquet archive (years) | per policy / erasure |
| Results / transcripts | 12–24 months | served here | PDF archive | — |
| **Speaking audio (PII — minors' voices)** | never in Postgres | — | warm 12 months | **deleted after grading + appeal window** (default 6–12 months) |
| AI grading runs | 12–24 months detail | cost rollups kept | — | detail deleted |
| Email / notify logs | 90 days detail | aggregates kept | — | detail deleted |
| Accounts | until deletion request | — | — | **right-to-erasure honored** (PDPD) |
| Exam-integrity signals | 24 months | — | — | — |
| Content (blog/dictionary) | indefinite — not behavioral PII | — | — | — |
| Raw telemetry | 12 months | aggregates only | — | raw deleted |

Enforcement mechanics: Postgres = partition detach jobs (per-service job runners, §16.3); MinIO = ILM lifecycle rules (hot→warm→archive→expiry at the engine level); Kafka = per-topic time/size retention + compaction for keyed topics; Redis = TTL on every key, no exceptions; read-models = freely deletable (rebuildable from events).

**Erasure of minors' data (PDPD, R9)**: a deletion request must reach every tier. Live rows: deleted. Read-model: rebuilt. Immutable Parquet archives: **crypto-shredding** — archives are encrypted per data-class keys; erasure destroys the key, rendering the archive unreadable without rewriting it. Legal holds (appeals, disputes) set a hold flag that overrides every lifecycle above until released.

Numbers above are engineering defaults for Slice 0 sign-off with legal — not final legal advice.

## 13. Shared Code Map — what lives where

Three destinations, one promotion rule: **a component enters `app/shared` only when a second remote actually imports it — never by anticipation.** (Exception: items already multi-consumer today, listed with evidence.)

### 13.1 Upstream `@wakii/ui-kit` (npm) — generic design components
`table`, `filter`, `banner`, `lottie-animate`, `dnd-kit-sortable`, `react-selectable`, `voice-recorder` (291-line hook, clean and framework-agnostic), `layouts`. Generic = zero product domain knowledge inside.

### 13.2 `app/shared` — product-flavored, cross-remote (evidence: multi-consumer today)
- `shared/clients` — generated from `contracts/`, never hand-written
- `shared/logic` — `@wakii/shared-logic`: the ~85% of legacy `libs/utils` that is pure TS (`word-compare`, `score-util`, `sentence`, `sat-score-evaluation`…) after pruning browser-bound and service-layer files
- `shared/ui` — the rich-text suite `slatePlugins` (284 files, ~13k lines, **zero antd imports** — the strongest porting candidate in the UI layer), `audio-visualizer`, `voice-recognition` (re-specified from the legacy HOC)
- `shared/kits/question` — question rendering primitives (consumed today by exams + LMS practice + course-exercise-v2); the exams domain owns the contract, consumers import the kit
- `shared/theme` — Tailwind tokens (from legacy `theme` + `figma-*`), icon assets
- `shared/state` — cross-remote RTK slices + the redux-persist config (per-remote slices stay co-located in their remote — see §14)

### 13.3 Stays in its remote or moves to a service
- `virtual-exam` UI, test-section flows, transcript/explanation views → `remotes/exams`
- teacher/ops tooling → `remotes/lms-*` / `app/admin`
- `rule-engine` (near-framework-free — the port blueprint), `question-data-model`, scoring → `services/exams-svc`
- directus/hubspot/avatar/employee "utils" (service layer in disguise) → services or generated clients

Anti-goal: nothing is promoted to shared because two remotes *might* use it. Premature sharing under conflicting needs is how the current `libs/modules` (103 modules, cross-imported) became unmaintainable.

### 13.4 Newly promoted to shared — after the admin/authoring deep-reads (2026-10-29)

Each entry has ≥2 REAL consumers today (evidence from the deep-reads), satisfying the promotion rule:

| Kit | Contents | Consumers (evidence) |
|---|---|---|
| `shared/kits/authoring-wizard` | The `StepHeader` wizard shell + step registry (basicInfo → import? → content | selectExisting → preview → publishFor), 15s-autosave hook, **edit-conflict / single-user collaboration locking** (`useTrackUserEditConflict`, `useSingleUserResourceCollaborationTracking`), revision-history viewer, Excel/Sheet import (validate → import → queue-poll) — **unified only AFTER the k10/g12 drift is reconciled** | every authoring vertical (g12 ×13 subjects, k10, k12, hsa, sat, toeic-books, ielts S/W) + the content CMS flows |
| `shared/kits/seo` | SEO listing + the edit-seo editor (Info/Schema/Google/Social/Review) + `seo-info-landing` flows | authoring's marketer trees (per type AND per university for hsa) + content authoring (blogs/dictionary/grammar) — one parameterized surface, today duplicated as `ExamTestSEOManagementListing` copies |
| `shared/kits/assembly` | Generic "pick existing tests/entities" picker (list → filter → select → attach) over the exams contract | SAT full-test assembly, TOEIC books (select-test), final/entrance test-detail steps — three hand-rolled copies of the same pattern today |
| `shared/kits/student-360` | The student 360° profile view (overview, courses, feedback, notes, exam results, premium history) | `operations` (course-management), `cs-ops` (marketing/eccs 22-page version), `lms-teacher` — three surfaces render overlapping variants today |
| `shared/lib/cross-app-router` *(transitional)* | `useCrossAppRouter` / `useNewTabRouter` env-root routing | all legacy apps during the strangler; retires into native shell routing as slices land |

Deliberately NOT promoted (fails the rule or is engine territory, §3.6): the speaking avatar-audio and writing sample-response editors (engine capabilities), per-type content step components (authoring-internal until a second consumer appears), CS task modals (cs-ops only), the question-type renderers (already covered by `shared/kits/question`).

### 13.5 The FE library map (owner decision, 2026-10-29: **`@wakii/question` and `@wakii/question-editor` are the two most important packages**; this map is FE-ONLY)

The question system splits into TWO first-class packages along its natural seam — the student runtime never ships authoring editors, and the Data Entry workspace never ships student renderers alone:

**`@wakii/question` — the question vocabulary (student-facing):**
- `question/schema` — FE types DERIVED from `contracts/exams/schemas/question` (the single source of truth — services reference contracts by path per §11.1; this entry re-exports them for FE consumption)
- `question/renderer` — student-facing renderers per type (consumes ui-kit; includes canvas/point-draw-colour for Cambridge, formula rendering for THPT/SAT)
- `question/scoring-display` — how correctness/explanations render per type. The AUTHORITATIVE scorer stays in exams-svc — this only displays results
- Consumers: exams remote, lms practice, results/solution views, MSW fixtures

**`@wakii/question-editor` — the authoring side (Data Entry workspace):**
- The 22 Slate-based per-type editors (single/multi answer, matching heading, flow-chart gap-fill, drag in/out, table completion…), blank/passage editing forms, per-type preview (WYSIWYG via `question/renderer`)
- Born with the authoring workspace (S3); absorbs the legacy editors AFTER the k10/g12 drift reconciliation
- Consumers: the `authoring` remote (+ content where blanks/passage editing appears)

**Dependency rule (one direction, enforced by lint):** `question-editor` → `question`, never the reverse. The exams remote never imports `question-editor`; the authoring remote ships both.

The rest of the FE library family (each passes the ≥2-consumer rule; birth slice noted):

| Package | Purpose | Born | Consumers |
|---|---|---|---|
| `@wakii/api-client` | generated from `contracts/` — never hand-written | S0 (generator) | every FE surface |
| `@wakii/shared-logic` | pure TS ported from legacy utils (~85%) — also serves characterization tests on the legacy repo | **S0.5** | FE surfaces + tests |
| `@wakii/auth-client` | session/token handling over httpOnly cookie + WS auth | S1 | shell, remotes, admin |
| `@wakii/editor-kit` | the Slate rich-text suite (284 files, 0 antd) — passages, blanks, blog editing | S1+ | authoring, content, exams |
| `@wakii/question` | the vocabulary — schema/renderer/scoring-display (above) | **S3** (schema seeds from S0.5 characterization) | exams, lms, results views, fixtures |
| `@wakii/question-editor` | the 22 authoring editors (above) | **S3** | authoring workspace, content |
| `@wakii/test-kit` | test-structure tree types (section→part→question, adaptive branches), timer/navigation rules, WS session client (protocol defined in `contracts/`) | S3 | exams remote, exam-session-svc's FE side |
| `@wakii/speech` | recorder + pronunciation assessment + WS speech-stream client | S3 | exams, dictation, ai-grading tests |
| `@wakii/seo` | SEO listing + edit-seo editor + parity-check helpers | S4–S5 | authoring marketer, content, landings |

**Boundary rule (owner decision): FE-only.** Backend sharing happens through exactly two mechanisms, never through this package family: (1) `contracts/` referenced by path — the single source of truth every service compiles against; (2) `create-wakii` generator templates — logging setup, event scaffolding, service boilerplate come from the scaffolder, not from shared npm packages. Nothing in this table is published for or imported by a service.

Not libraries (sprawl guard): per-type content step components, CS task modals, surface-specific layouts — they stay internal until a second consumer appears. `@wakii/ui-kit` remains the only DESIGN library, upstream on npm; question is DOMAIN, not design — it lives in this repo as a workspace package (publishable later if the platform opens to other operators).

## 14. Frontend State Management — Redux Toolkit + redux-persist (owner decision)

Decision (owner, 2026-10-29): client state = **Redux Toolkit**; persistence = **redux-persist**. This replaces the legacy MobX/MST layer (32 `types.model` stores) — legacy stores map to RTK slices, and server data moves out of stores entirely into TanStack Query caches (the stack's standard). **RTK Query is deliberately NOT used** — it would duplicate TanStack Query's server-cache role; two server-cache libraries is the dependency-pairing mistake this program exists to eliminate.

### 14.1 Rules of engagement

1. **Division of state**: server state (questions, results, courses, content) → TanStack Query with clients generated from `contracts/`. Client/session state (UI, exam draft buffer, navigation) → RTK slices. A slice that starts mirroring server data is a bug.
2. **One Redux store, owned by the shell; remotes register slices.** Each remote exposes its slice(s); the shell composes them at mount. No per-remote stores — cross-remote state stays coherent and persistence runs exactly once.
3. **redux-persist uses a whitelist, never a blacklist**: persist UI preferences, exam draft buffer, last routing. **Never tokens or PII** — the JWT lives in an httpOnly cookie set by auth-svc/gateway; localStorage tokens were the legacy system's mistake and are not repeated.
4. **Version + migrations from day 1**: `persistReducer` carries `version` and `migrate`; a version bump without a migration fails CI. A persisted-state crash on deploy is its own incident class.
5. **Next.js landings**: persistence is client-only; landings default to no Redux at all — server-rendered content with minimal hydration.
6. **Exam draft buffer synergy**: the persisted draft slice doubles as the local offline buffer — flush to `exams-svc` on reconnect/interval. The server stays the single source of truth (today's 60s-autosave contract, improved, not replaced).

## 15. Rebrand — Wakii English

Owner decision (2026-10-29, revised same day): the rebuilt product is **Wakii** — a multi-subject education platform. **Wakii English is the first vertical, not the whole brand**; the THPT vertical (k10/k12/g12/hsa) is equally first-class.

- **Brand architecture**: platform brand `Wakii` + verticals (`Wakii English`, THPT, Cambridge Kids — final vertical naming per Open Question 7). One portal shell, one stack; verticals are content/config inside the same remotes.
- **Identity scope**: product name, portal shell, landings, email templates (`notify-svc`), assets; `@wakii/*` package scope aligns with the team's npm scope. Repo working name: **`wakii`**.
- **Convergence bonus**: `@wakii/ui-kit` tokens ARE the Wakii brand — the rebrand and the stack migration converge on the same design system instead of fighting each other.
- **Sequencing rule (hard, see R8)**: a surface changes platform OR brand in a cutover — never both at once. Rebrand of a legacy surface (if any) happens via skin-only changes; brand switch to Wakii English lands on the NEW stack surfaces as they cut over.
- **SEO migration is its own workstream**: site-wide 301 map (old → new domains/paths), Search Console domain migration, canonical hygiene — rehearsed like any cutover, gated by the SEO-parity suite.

## 16. Cross-cutting concerns (closed in the 2026-10-29 completeness review)

1. **Feature flags — the strangler's steering wheel**: per-user routing between legacy and new surfaces during migration. Default: gateway + shell config with user-bucketing (build-light); upgrade to a dedicated flag service only if bucket count explodes. Without this the strangler pattern cannot steer — Slice 0 delivers it.
2. **Observability & logging** (self-hosted, Grafana-stack):
   - **Pipeline**: services emit structured JSON to stdout → Promtail → **Loki** (labels-only index; compressed chunks on MinIO) → Grafana for query; Prometheus for metrics; OpenTelemetry trace-id generated at the gateway and propagated through every service; Sentry for FE errors.
   - **Redaction at the source — the anti-curlirize rule**: one deny-by-default logging setup everywhere — BE services get it from the `create-wakii` service template, FE from a shared wrapper — `Authorization` headers, tokens, request bodies, and PII fields are structurally unloggable (allowlist of fields only). The legacy system actively leaks tokens into container logs today (`api.config.ts:74-80`); this exists so that class of bug cannot be written again.
   - **Logs ≠ audit trail**: operational logs are ephemeral (30–90 days hot in Loki, then dropped — they carry PII, §12.6 applies). Evidence-grade events (impersonation, auth events, admin mutations, exam integrity flags) go to durable **audit tables in Postgres**, not Loki.
   - **Exam-day forensics is the payoff**: a student's "I lost my answers" report becomes one query — trace-id → gateway → exams-svc → Kafka → DLQ — instead of an afternoon of grepping five systems.
   - **Volume at 10k concurrent**: ~2k RPS × ~2 lines ≈ 100–150 GB/day raw, 10–15× compressed on MinIO — access logs sampled, errors never sampled. Alerting on log patterns (error-rate spikes, DLQ growth, redaction-canary hits) via Grafana alerts, wired into the on-call runbook.
3. **Scheduler**: periodic jobs (reports, reminders, cleanup) run as per-service job runners (Kafka-delayed/consumer-based); no central cron server to become a SPOF.
4. **Analytics layer**: legacy ships GTM/pixel/CustomerIO across ~93 files — the shell loads analytics behind a consent gate, one injection point instead of 35 apps' scattered tags.
5. **Impersonation** (12 legacy call sites): admin support tool ships in `app/admin` with a mandatory audit trail (who impersonated whom, when) — non-negotiable for a system holding minors' data.
6. **Exam integrity signals** (16 legacy call sites of visibilitychange/fullscreen logic): client signals belong to `remotes/exams`, but they are hints, not proof — server-side integrity events (submit patterns, timing anomalies) land in `exams-svc`.
7. **Media asset migration**: the byte-copy of the legacy S3/CDN library into MinIO is its own batch job with checksums — scheduled in Slice 5/6, bandwidth-budgeted alongside the CDN topology decision (Open Question 1).
8. **Confirmed non-gaps** (checked, deliberately out of scope): no FE payment gateway, no push/FCM (notifications are in-app + email), no PWA/mobile app scope.

## 17. Personalization — the differentiation layer (owner decision, 2026-10-29)

**The moat is the data loop, not the AI.** Competitors can buy LLM calls; they cannot buy the loop: *attempt → precise scoring (own engine) → AI feedback on speaking/writing → adaptive practice → measurable progress → better profile*. Every event already flows through our Kafka; personalization closes that loop into product surface.

### 17.1 Feature ladder (cheap → ambitious, each rides an existing slice)

| Rung | Feature | Built on |
|---|---|---|
| 1 | **Adaptive vocab/grammar review** — spaced repetition resurfacing what THIS student forgets | legacy `vocab`/`dictation` domains + SRS scheduler in personalization-svc |
| 2 | **Weakness-driven practice** — auto-assembled practice sets targeting the student's weakest question types | read-model aggregates + the `rule-engine` heritage (near-framework-free — the port blueprint) |
| 3 | **Personalized dashboard & next-best-action** — "hôm nay luyện Listening Part 3", skill radar, streaks, goals | report-svc marts + lms-student remote |
| 4 | **Adaptive AI mock test** — difficulty/question selection by ability estimate; personalized band prediction | ai-mock-test (S1) + ai-grading-svc; deepened post-S3 |
| 5 | **AI study plan & personalized explanations** — weekly LLM plan grounded in the learner profile; explanations referencing the student's own mistake patterns | personalization-svc + LLM adapter |
| 6 | **Personalized nudges** — notify-svc sends the right nudge at the student's best engagement time | notify-svc + engagement events |

### 17.2 Architecture & principles

- `personalization-svc` (service #13) consumes the same domain events as report-svc; its Postgres `personalization` schema holds **event-sourced, rebuildable learner profiles** — mastery estimates per skill/question-type/topic, SRS schedules, experiment assignments. Recommendations are cached; profile is the source of truth.
- **Cold start = the entrance test** — the legacy entrance-test system becomes the onboarding diagnostic that seeds a new student's profile on day one (reuse, not rebuild).
- **Transparency is part of the differentiation** (and PDPD R9 compliance): students/parents can view and reset their personalization profile; behavioral data follows §12.6 retention; nothing personal ships without the consent-gated analytics layer (§16.4).
- **Every rung ships behind feature flags with A/B measurement** (§16.1) — personalization claims must be earned by retention/score deltas, not asserted.
- LLM work goes through the **shared provider-adapter** (same as ai-grading-svc) — no service talks to a provider directly.

Non-goal: real-time bidding-style "recommendation magic". The ladder above is deliberately measurable and explainable — for parents paying for a teenager's education, "hệ thống nói con tôi yếu Part 3 và đây là 3 tuần bằng chứng" is the differentiator, not a black box.

### 17.3 Learner-behavior analytics — suggested approach

- **Event taxonomy defined at S1, versioned in `contracts/`** — behavior cannot be backfilled, so the schema ships with the first slice: `attempt_started / answered / answer_changed / skipped / section_moved / explanation_viewed / audio_replayed / speaking_retried / session_started|paused|resumed|ended / nudge_received|opened|ignored`. Raw behavior events are never sampled away — they are the asset.
- **Metrics that matter (no vanity metrics)**: learning — time-to-mastery per skill, error-persistence rate (same mistake type recurring), retrieval success (SRS), score velocity (points per hour of practice); engagement — D7/D30 learning retention, streak survival, session completion rate, dropout points.
- **At-risk early warning = the highest commercial value**: fading session frequency, shorter sessions, skipped reviews, rising skip-rate → flag to the teacher/CS workflow (the lms-eccs heritage) + a well-timed nudge. Retention is revenue.
- **Item analytics loop — the defensible one**: response data feeds question difficulty/discrimination estimates and distractor analysis (which wrong options attract which misconception). The team owns the question bank AND the scoring engine — a feedback loop competitors renting a platform cannot build.
- **Explainable models only**: Elo/IRT-lite ability estimates per skill, cohort progress curves, "what successful learners do differently" — parents buy evidence, not black-box magic (consistent with §17.2).
- **Ethics guardrails**: behavioral profiling of minors is PDPD-sensitive — consent-gated (§16.4), transparent and resettable (§17.2), nudge frequency caps, no engineered-addiction patterns; retention per §12.6.

## Appendix A — Current-state evidence (from the 2026-10-29 audit)

- 35 apps; `libs/` ≈ 2.29M LOC (domains 10.8k files, modules 10.2k, ui 4.5k, core 134).
- 0 test files in the entire repo; 22,160 `any` usages in libs.
- App cloning: `entrance-test-sat-student` vs `-toeic-student` differ by ~9 diff lines across 11–12 files.
- Duplicate-purpose dependencies in active use: moment(263)/dayjs(8), react-dnd(35)/@dnd-kit(181), framer-motion(4)/motion(58), Slate(568)/Lexical(66); react-query v3 with 2,811 imports.
- Secrets committed: `secret-data/graphcms-token.json` (live access token), AWS AppSync / HubSpot / Desmos keys in `environment.example.ts` and `environment.integration.ts` — must be rotated regardless of this program.
- Deep-read findings (2026-10-29, agent sweep): more committed secrets — Auth0 M2M `clientSecret` for prod+dev (`m2mTokenUtil.ts:31,42`), GraphCMS bearer JWT (`gcms.config.ts:5-8`); access tokens logged to server stdout (`m2mTokenUtil.ts:231,305`); axios-curlirize serializes full `Authorization` headers + request bodies into logs on every SSR request (`api.config.ts:74-80`) → active log leakage in production. `libs/core` scored 4/10: 460-line copy-paste `bootstrapAuthManager`, 2,585-line untyped `api.urls.ts`, empty catches, `isBrowser` SSR bug, `encrypt-page-data` is just `encodeURIComponent`.
- Exam engine: scoring is already server-side for the 18 IELTS question types (dictation/junior score client-side — split-brain); session sync = 60s polling autosave, NO Firebase RTDB in the exam core; portability ≈ 10-15% pure / 45-50% partial / 35-40% UI-only; zero tests in exam modules; golden-master target: `prepareDataForSubmit()`. `rule-engine/` is the only near-framework-free module — the blueprint for the server-side port.
- App reality: `online-test-v2` is NOT student-facing — 670/680 pages are the content-authoring back office, with per-type trees (g12 × 13 subjects, k10, sat-one-type, toeic × 4 skills, ielts, hsa) that are ~90% copy-paste across type × subject × skill — one config-driven schema collapses them. Students take tests in the entrance/final/lms apps via `libs/domains` do-* components. The blogs/dictionary/samples/SEO trees inside v2 are a CMS serving the landing apps (→ content authoring). `landing-dolacademy` is the single largest app (26k LOC); no `apps/lms` exists (7 verticals + lms-v2 hybrid); `course-exercise` is a playground. Exam-family domains ≈ 500k LOC — Slice 3 is the monster slice.
- THPT/K12 footprint (confirmed CORE scope 2026-10-29): modules `k10` 38.5k LOC, `k12` 56.4k, `g12` 37.6k, `hsa` 47.2k, `entrance-test-junior` 36.5k ≈ **216k LOC** — roughly half the size of the English exam cluster; dedicated K12 Slate editor plugin (`editor/k12/BlankPlugin`); math tooling present (mathlive, mathjs, asciimath-to-latex — small in-code footprint, verify at port time). K12 modules have NOT been deep-read like the English exam core — extend characterization tests (Slice 0.5) into `k12` before Slice 3b. Cambridge Kids vertical (Starters/Movers/Flyers/KET/PET) confirmed the same day — heritage: `entrance-test-junior` (36.5k LOC) + the junior/exercise question types already inventoried (`describe-the-picture`, conversation); YLE shields scoring and picture-interactive answer types (canvas: point/draw/colour) are new engine work (§3.6).
- Admin deep-read (2026-10-29, 4 agents, ~800 pages): "marketing" is misnamed (it is the CS-care admin); "sale-admin" is misnamed (it is the referral sales console); referral is a full product with real-money withdrawal lifecycle + fraud monitoring; lms-eccs is a queue-centric care system deserving its own remote (`cs-ops`); authoring (22 Slate editors, autosave/conflict/revisions) is the Data Entry team's workspace (`authoring` remote) with a governance gap — author self-publishes, no reviewer role; CD/PD course trees are ~245 pages of role-shell duplication; role gates on some pages are client-side localStorage only; a video-DRM license proxy exists (→ media-svc); `HUBSPOT_API_KEY` has no consumer (deep-link integration only). See §3.9 for the rewritten surface map.
- `libs/utils` portability corrected: ~85% portable with dependency pruning (not 100%) — audio/scroll/file utils are browser-API-bound, editor utils are Slate-AST-bound, ~14% are service-layer files (axios/directus/hubspot). `libs/ui/slatePlugins` (284 files, ~13k lines) has ZERO antd imports — the strongest porting candidate in the UI layer.
- BE surface (from FE code): `apigateway.dol.vn`, `kafka-rest.dolenglish.vn`, Firebase Auth+RTDB, Directus, GraphCMS, AppSync, GCP Cloud Run audio, FPT CDN/S3, HubSpot.

## Appendix B — No-regret actions (valuable even if this program never runs)

1. Rotate the committed credentials and move to build-time env injection.
2. Start characterization tests on `libs/domains/online-test`.
3. Init git for this working copy (history/audit currently impossible without it).

## Appendix C — Capacity & scale assessment (per service, at the 10k-concurrent target)

Load model (exam-day worst case): 10k concurrent users; start-of-exam herd (logins + form fetch + WS connects within ~60s); sustained autosave ≈ 170 writes/s; submit storm ≈ 10k scoring runs within minutes; speech sections ≈ 1–2k WS streams.

| Service | Verdict | Scale method | Primary bottleneck |
|---|---|---|---|
| gateway (nginx) | ✅ trivial at 10k conn | horizontal behind L4/DNS | config discipline |
| auth-svc | ✅ (⚠️ scrypt CPU on login storms ≈ 100ms/login) | horizontal; JWT presence-check happens AT the gateway, so auth-svc only sees login/refresh | scrypt cost params |
| auth-bridge † | ✅ light | horizontal, rate-limited | — |
| exams-svc | ✅ (⚠️ two storms) | horizontal; in-memory cache of ACTIVE test forms (start-herd killer); submit → Kafka queue, async scoring with progress UX; Go scoring workers only on profiling evidence | Postgres `exams` — monthly partitioning + Kafka-smoothed batch writes are mandatory, not optional |
| ai-grading-svc | ✅ queue-bound | Kafka consumer group scaled on queue lag; provider latency (seconds) dominates, not CPU; results always async via events | LLM/speech provider rate limits & cost |
| exam-session-svc (Go) | ✅ purpose-built | horizontal, no stickiness (presence in Redis, Kafka backplane); 10k goroutine conns is small Go | connect storms (rate-limit handshakes), fd limits |
| lms-svc | ✅ standard | horizontal + read replicas | classroom-hours shaped load, mild |
| content-svc | ✅ easiest | CDN-first; ~90%+ reads never reach the service | cache hit ratio |
| media-svc | ✅ ONLY with presigned-direct pattern | service issues presigned URLs; MinIO serves bytes; transcode = Kafka consumer group scaled on queue depth | ⚠️ if bytes ever proxy through Node, this verdict flips — enforce in code review |
| pdf-svc | ✅ queue-bound | Kafka jobs; cap Chromium concurrency per pod (2–4 renders; ~100–300MB each); autoscale on queue lag; output to MinIO/CDN (render once, serve many) | CPU + memory per render |
| notify-svc | ✅ light | horizontal; email delivery retries via queue | SMTP provider rate limits |
| report-svc | ✅ read-heavy, isolated by design | own Postgres `reporting` cluster (never shares OLTP); rollups keep dashboard queries aggregate-bounded; ClickHouse graduation path on evidence | dashboard query complexity — capped by pre-computation |

Result-day math: 10k transcripts × ~3s render = ~8.3 CPU-hours → 30 workers finish in ~17 min. Submit storm: 10k × ~0.5s scoring = ~83 CPU-minutes → 12–16 workers clear it in ~6–7 min behind the queue.

System tiers (all horizontal, single-region VN): Postgres (primary + replicas + pgbouncer; write path pre-smoothed by Kafka), Kafka KRaft ×3 (1–5k msg/s peak is small for Kafka), Redis (presence ~thousands ops/s; 1 + replica), MinIO + cache nodes (byte-heavy tier = audio; origin bandwidth is the cost driver — R1).

The two real exam-day stress points: (1) start-herd — mitigation: pre-warmed active-form cache + staggered WS reconnect + gateway rate limits; (2) submit storm — mitigation: async scoring queue + progress UX + idempotent submit keys. Everything else is steady load these services absorb by horizontal replication.

Non-negotiables from day 1 (without them, "scales horizontally" becomes wishful): presigned-direct for all byte paths, monthly partitions on attempts/answers, pgbouncer transaction pooling, Kafka-first writes for burst paths, no cross-service synchronous fan-out on the request path.

## Appendix D — Legacy → Wakii Code Map (5-agent classification sweep, 2026-10-29)

Every folder classified: `libs/modules` (103+1) · `libs/domains` (25, ~712k LOC) · `libs/ui` (46) · `libs/utils` (~90 files). Full per-item tables live in the agent reports; this is the master digest.

### D.1 Destination digest

| Destination | Receives (biggest items) |
|---|---|
| `remotes/exams` | student-do-test engine 18.5k · test-section 23.7k · toeic do-*/preview ~32k · exercise-v2 attempt runtime 67k · entrance-test flows 89k · final-test taking · virtual-exam student · sat do-test · ielts-sample-student · police session-check |
| `remotes/authoring` | test-section authoring core · toeic data-entry+marketer 67k · exercise-v2 data-entry 78k · k10/k12/g12/hsa/sat/ielts data-entry · grammar/vocab/roadmap/mental-model data-entry · book-preview · syllabus UI · course/* course-domain maps |
| `remotes/cs-ops` | eccs 67k · toeic ec-cs 11k · entrance-test CS evidence · impersonate · memories moderation · feedback utils |
| `remotes/lms-student` / `lms-teacher` | course 42k · dictation + vocab view + roadmap student + material · assignment teacher · teacher 8.6k · marking UIs · offline-course shells |
| `remotes/referral` | referral 25k + referral-user 13.7k + referral-sale-admin 2.8k + account/rewards/my-rewards/rewards (**three duplicated reward UIs → one**) |
| `app/admin` | content: admin-blog-management 16k, dictionary mgmt 31k, dol-info, seo-redirect, url-management, syllabus-* 15k · operations: center-director 52.5k, marketing shell, teacher-management 12k · system: app-menus (403 importers!), management |
| `app/landings` | 18 landing modules + landing-grammar/ielts/home/practice-test landings |
| Services | exams-svc: toeic/sat/final-test/entrance API layers · content-svc: cms (24 LOC, 40 importers — hidden Directus coupling), grammar constants · media-svc: material assets, video-DRM, memories uploads · ai-grading-svc: toeic scoring rules, final-test marking engine, ai-assignment · notify-svc: email templates · report-svc: sat statistics, course-student-api (45 sites) · personalization-svc: **vocab progress api (39 sites), roadmap recommendation** |
| FE-LIBs | `@wakii/question`: question-data-model, ielts-test question-utils (87 sites), online-test domain (kit material), located-passage, paraphrasing, toeic/sat shared rendering · `question-editor`: editor+editor-save-data+question-group+ai, exercise-v2's 54 page editors · `editor-kit`: slatePlugins, text-area-highlight, docx-to-editor · `test-kit`: view-* family (5), NavTop/timer/test-shell · `speech`: voice-*, audio utils, dictation audio · `seo`: seo module (98 sites), landing-grammar meta · `shared-logic`: utils pure set + hocs/hooks generics |
| UPSTREAM `@wakii/ui-kit` | 7-group PR list: figma primitives (Button/Card/Modal/Typography v3…) · standard/* full set · filter+table · dnd-kit-sortable + react-selectable · audio-visualizer/banner/lottie/Timer · voice-recorder hooks · animations keyframes |
| RETIRE | dictation-landing v1 · full-test shell · landing-ielts-knownledge (1 file, typo) · syllabus-code 2.7k (0 importers) · reading (2 enums) · examples · mockSwiper · antd moment pickers · theme less + *.less · layouts shells · soundService (hardcoded CDN URLs) · k12 BlankPlugin (0 importers) · online-test-figma duplicate · utils constants.ts 89KB + enum/ dumping grounds (dissolved per domain, never ported whole) |
| STAYS-LEGACY → retire | exercise v1 21.9k (mined into @wakii/question, then die) · V1 editor tree · legacy hocs |

### D.2 The question-type passport (the @wakii/question spec seed)

**Scale: ~115 enum keys / ~90 conceptually distinct types** — IELTS family 18(+V2+vocab=27) · exercise-v2 ~52 · K10 28 · K12 15+3 math · entrance-quiz 7 · G12 3 · HSA 6 · SAT 2 (MC + fill-in as plain text — no bubble grid exists).

**Schema seed already in code**: `AbstractQuestion` (uuid/type/marked) + four mixins — `WithMultipleOption` (options/correctOptions/userAnswers[]) · `WithBlankCorrectAnswers` (blankId-keyed) · `WithBlanks` (Slate editorValue + BlankItem{x,y}) · `WithSpots` (image coordinates). The canonical schema = **~10 answer semantics** × rendering variants, not 90 models: single-choice · multi-choice · 3-way TF · select-per-statement (matching family, 4 near-dupes) · text-blank (≥8 divergent shapes to unify) · select-into-blank · drag-pair(±image) · ordered-list (6 enums to unify) · record-audio+AI · categorize · dual-mode sentence-building. exercise-v2 uses a SEPARATE ProgressModel universe — its 55 page types + 54 mirror editors fold in as rendering variants.

**UI side**: dispatch is a plain `switch` (editor AND runtime) → replace with a **registry map**. Renderer trees exist as **3 diverged copies** → one. Mobile = 10 dedicated variants + desktop fallback → new tree decides responsive-first per type. Editors: V1+V2 coexist; FLOW_CHART_COMPLEX stuck on V1. **Confirmed all-new engine work: canvas types (none exist), TF-with-reasoning (none exist), grid-in bubbles.** Math = MathInput(mathlive) + slate math marks — clear port path.

### D.3 Migration order constraints (the dependency truth)

1. **Cross-import hubs fall first**: course-app-sheet (126k LOC, **1,067 imports** — decompose along its existing cs/center-director/program-director/teacher subfolders, never migrate whole) · k12 689 · g12 520 · center-director 483 · eccs 407 · app-menus 403 · cms 40-imports-on-24-LOC.
2. **The grade-bank quintet (sat/k12/k10/g12/hsa ≈ 235k) is ONE shape stamped 5×** (landing+marketer+data-entry+do-test) — extract the shared test-bank core first or the SPLIT work repeats ×5.
3. **FE-LIBs must exist before remotes**: extracting question/editor-kit/test-kit is what BREAKS the domain cycles (grammar↔landing-grammar, offline-course↔lms-student, entrance-test→6 domains).
4. **`rule-engine` is a blueprint, not a running system** (0 external imports) — port the idea server-side, do not migrate behavior.
5. toeic and sat each re-implement data-entry/ec-cs/preview/course-app-sheet (~6 parallel modules) — the one-authoring + one-cs-ops remote design absorbs this duplication by construction.
