# WAVE P1 — Doltech Port Tranche 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the next 8 doltech surfaces into wakii with 1:1 UI/UX parity — TOEIC + SAT exam verticals, exercise-v2 engine, teacher workspace shell, kiosk public sheets, referral user portal, blog landing on content-svc, full AI mock-test runner.

**Architecture:** Vertical-as-config on the existing exams engine (`app/remotes/exams`); shared interactive-type library (`app/shared/question-exercise`) mirroring the proven `app/shared/question` pattern; admin sections under `app/admin`; public flows as shell routes. Every task reads doltech source as visual+behavior spec (paths inline). Backend reuse: exams-svc, content-svc, auth-svc. New services deferred to Tranche 2 decisions.

**Tech Stack:** React 19 + vite module federation, `@wakii/fe-shared/dol-theme` tokens (mandatory — no hardcoded colors), vitest, contract-first OpenAPI.

**Linear Issue:** WAVII-P1 (parent; subtasks created per task below)

**Port status baseline (2026-10-29):** P0 waves done — exam runner/state-machine/result, LMS dashboard + course detail, renderers 30/30, content-svc live (:8084), 23 containers, shell 197/197 + shared 226/226 tests green.

---

## File Structure (targets this tranche creates)

```
app/remotes/exams/src/verticals/toeic/      ← T1  Part 1–7 grid runner
app/remotes/exams/src/verticals/sat/        ← T2  module/section variants
app/shared/question-exercise/               ← T3  exercise-v2 engine + batch 1
app/admin/src/sections/teacher/             ← T4  teacher workspace shell
app/shell/src/pages/sheet/                  ← T5  kiosk public sheets
app/shell/src/pages/referral/ + components/referral/  ← T6
app/landings/                               ← T7  blog site on content-svc
app/remotes/ai-mock-test/src/{do-test,user-result}/   ← T8
```

---

### Task 1: TOEIC vertical — Part 1–7 grid runner

**Files:**
- Create: `app/remotes/exams/src/verticals/toeic/ToeicPartGrid.tsx`, `ToeicVertical.tsx`, `parts-model.ts`, `index.ts`
- Test: `app/remotes/exams/src/verticals/toeic/toeic.spec.tsx`

**Doltech spec (READ FIRST, replicate 1:1):** `libs/domains/toeic/src/lib/do-toeic-entrance-test/question-pages/{listening,reading}/` — Part 1–7 grid layout, Listening (Parts 1–4, audio-driven) / Reading (Parts 5–7) split; entrance variant pages `LoginPage, IntroductionTestPage, QuestionPage, FinishedTestPage` in same dir.

**Steps:**
- [ ] 1. Read the doltech spec dirs above; note: per-part question counts (P1: 6, P2: 25, P3: 39, P4: 30, P5: 30, P6: 16, P7: 54 → 100/100), part header labels, grid geometry.
- [ ] 2. Write failing test — vertical config + part model:

```ts
import { describe, expect, it } from 'vitest';
import { TOEIC_PARTS, partOfQuestion } from './parts-model';

describe('TOEIC vertical config', () => {
  it('has 7 parts, L 1–4 + R 5–7, 200 questions total', () => {
    expect(TOEIC_PARTS).toHaveLength(7);
    expect(TOEIC_PARTS.filter((p) => p.skill === 'listening').map((p) => p.count).reduce((a, b) => a + b)).toBe(100);
    expect(TOEIC_PARTS.filter((p) => p.skill === 'reading').map((p) => p.count).reduce((a, b) => a + b)).toBe(100);
  });
  it('maps question number → part (Q1→P1, Q100→P4 listening? no: Q100 is P4 end, Q101→P5)', () => {
    expect(partOfQuestion(1).id).toBe(1);
    expect(partOfQuestion(101).skill).toBe('reading');
  });
});
```
- [ ] 3. Run `cd app/remotes/exams && npx vitest run src/verticals/toeic` → FAIL (module missing).
- [ ] 4. Implement `parts-model.ts` (pure config) + `ToeicPartGrid.tsx` (grid of question chips per part, section headers "Part N" per doltech; reuse `QuestionRenderer` from `@wakii/fe-shared/question/renderers`; tokens from `@wakii/fe-shared/dol-theme` — chips 38×28 radius 10 like the shell palette).
- [ ] 5. Implement `ToeicVertical.tsx` — L/R split like doltech `DoTOEICFullTest`: Listening column renders audio placeholder + parts 1–4; Reading renders 2-pane via the shell's `ReadingTwoPane` pattern (import from `@wakii/fe-shared` if exported, else replicate locally per `ReadingTestSubmission.tsx`).
- [ ] 6. Register vertical in the exams remote vertical registry (`app/remotes/exams/src/verticals/` index — follow existing `thpt` folder pattern).
- [ ] 7. Tests green (`npx vitest run` in remote) + `npx tsc --noEmit`. Commit: `feat(exams): TOEIC vertical — Part 1-7 grid runner (doltech 1:1)`.

### Task 2: SAT vertical — module/section test variants

**Files:**
- Create: `app/remotes/exams/src/verticals/sat/SatVertical.tsx`, `variants-model.ts`, `index.ts`
- Test: `app/remotes/exams/src/verticals/sat/sat.spec.ts`

**Doltech spec:** `libs/modules/src/lib/sat/user-do-test/` — `do-test/DoSATFullTest.tsx` (full), `do-module-test`, `do-section-test`, `view-test-result`. Module = one subject block; Section = timed sub-section; auto-generated variants (from `admin/sat-auto` authoring).

**Steps:**
- [ ] 1. Read spec dir; extract the variant state semantics: FULL (all modules sequential), MODULE (single subject), SECTION (timed single section with own countdown).
- [ ] 2. Failing test on `variants-model.ts`: `variantPlan('full')` → modules [RW, RW, M1, M2] per doltech; `variantPlan('section', {sectionId})` → single-section plan with own durationSec.
- [ ] 3. RED → implement model → GREEN.
- [ ] 4. `SatVertical.tsx`: renders plan steps in the exam-runner chrome (reuse timer semantics — SAT is countdown per section; count-up fallback for practice) — delegate question rendering to `QuestionRenderer`.
- [ ] 5. Register vertical. Full remote tests + tsc. Commit: `feat(exams): SAT vertical — full/module/section variants (doltech 1:1)`.

### Task 3: exercise-v2 engine + interactive batch 1 (12 types)

**Files:**
- Create: `app/shared/question-exercise/` — `index.ts`, `src/registry.ts`, `src/ExerciseRenderer.tsx`, `src/types.ts`, `src/renderers/` (12 components: Dictation, DictationWithArrangement, GapFill, VocabMatchingText, VocabMatchingAudio, WordScramble, SentenceArrangement, CompletionSentenceArrangement, ErrorDetection, Repeating, SpeakingMiniMockSimple, VocabLabeling)
- Test: `src/exercise-renderers.spec.tsx`, `src/registry.spec.ts`

**Doltech spec:** `libs/domains/exercise-v2/src/lib/do-exercise/` — state machine (Loading → Introduction → Question → Break → Text → Conclusion, `MAX_REDO_ATTEMPT = 2`) + `question-pages/` (55 dirs; batch 1 = 12 above). Special tech: audio record placeholder (`SpeakingMiniMock*`, `Repeating` — render disabled mic UI, real MediaRecorder deferred), image annotation (`VocabLabeling` — absolute-position labels over image).

**Steps:**
- [ ] 1. Read spec: state machine + the 12 page dirs. Mirror the architecture of `app/shared/question/` (registry + props contract + fixtures + parity spec) — study it first.
- [ ] 2. Failing registry test (12 entries, semantic value contracts per type — e.g. dictation value = typed string, matching = pairs map).
- [ ] 3. Implement types + registry + 12 renderers (dol-theme tokens; dnd-kit for arrangement/scramble; disabled read-only mode required for review).
- [ ] 4. Fixtures (one per type from doltech shapes) + parity spec anchoring layout invariants (chip geometry, gap underline style).
- [ ] 5. `cd app/shared && pnpm vitest run` (226 baseline + yours) + tsc. Commit: `feat(question-exercise): exercise-v2 engine + interactive batch 1 (12 types, doltech 1:1)`.

### Task 4: Teacher workspace shell (`app/admin` first section)

**Files:**
- Create: `app/admin/src/sections/teacher/` — `TeacherWorkspace.tsx`, `TeacherHome.tsx`, `TeacherSider.tsx`, `fixture.ts`
- Test: `app/admin/src/sections/teacher/teacher.spec.tsx`

**Doltech spec:** `libs/modules/src/lib/course-app-sheet/container/AdminTeacherLayoutStateful.tsx` (HeaderTeacher + SidebarTeacher) + `teacher/detail/pages/home/` (TeacherHomeTemplate: 7-day schedule strip, tasks due, attendance due, tickets, final-test marking stats). Menus: `libs/modules/src/lib/app-menus/by-role/` (teacher tree).

**Steps:**
- [ ] 1. Read spec files; extract sider menu items (exact Vietnamese labels) + home widgets.
- [ ] 2. Failing test: sider renders N items with correct labels; home renders 5 widget sections from fixture.
- [ ] 3. Implement shell (geometry via `shellGeometry` 64/264, tokens) + home with fixture data (live-first hook pattern from `app/shell/src/api/lms.ts`).
- [ ] 4. Mount under `app/admin` router at `/teacher` (follow admin's existing routing convention; if admin has no router yet, create minimal one per shell pattern).
- [ ] 5. Tests + tsc. Commit: `feat(admin): teacher workspace shell + home (doltech 1:1)`.

### Task 5: Kiosk public sheets (`/sheet/*`)

**Files:**
- Create: `app/shell/src/pages/sheet/` — `SheetLoginPage.tsx`, `SheetStartPage.tsx`, `SheetOfflineInputPage.tsx`, `SheetResultPage.tsx`, `sheet-model.ts`
- Test: `app/shell/tests/sheet.test.tsx`

**Doltech spec:** `apps/lms-student/pages/sheet/{toeic,sat,final-test}/...` — kiosk flow: `login` (code) → `public` start → doing (reuse ExamRunner) → result; `offline-input` (paper-score entry). Auth: public routes (NO RequireAuth) with test-code gate.

**Steps:**
- [ ] 1. Read spec pages; note kiosk chrome (minimal header, no user menu).
- [ ] 2. Failing tests: route flow state machine login→start→result; offline-input validates numeric scores per part.
- [ ] 3. Implement 4 pages + model; doing state embeds ExamRunner (props per existing TestFlowPage usage).
- [ ] 4. Wire public routes in App.tsx (`/sheet/:type/:id/*` — OUTSIDE RequireAuth, kiosk gate inside).
- [ ] 5. Full shell suite + tsc. Commit: `feat(shell): kiosk public sheets /sheet/* (doltech 1:1)`.

### Task 6: Referral user portal (`/referral/*`)

**Files:**
- Create: `app/shell/src/pages/referral/` — `ReferralPortalPage.tsx`, `OverviewPage.tsx`, `RedemptionPage.tsx`, `ProfilePage.tsx`
- Create: `app/shell/src/components/referral/` — `ReferralSider.tsx`, `CodeTable.tsx`, `CreateCodeModal.tsx`, `WithdrawModal.tsx` (MoMo/bank form per `ModalCashRequest`), `RewardBalance.tsx`
- Test: `app/shell/tests/referral.test.tsx`

**Doltech spec:** `apps/referral-user/pages/` (`manage/referral-overview`, `manage/referral-redemption`, `manage/my-profile`, `onboarding`) + `libs/modules/src/lib/referral-user/{overview,redemption}/` + menu `referral-user-menu-items.tsx`. Note: this portal uses its OWN email/password auth in doltech — in wakii, reuse existing session auth for now; note the divergence.

**Steps:**
- [ ] 1. Read spec; extract menu (Referral overview / Redemption / My profile), table columns, modal forms.
- [ ] 2. Failing tests: sider items; code table renders fixture; withdraw modal MoMo↔bank toggle.
- [ ] 3. Implement pages + components with fixture data (live-first hook `GET /api/referral/v1/*` contract noted in code for the future referral-svc).
- [ ] 4. Wire routes `/referral`, `/referral/redemption`, `/referral/profile` (RequireAuth).
- [ ] 5. Tests + tsc. Commit: `feat(shell): referral user portal (doltech 1:1)`.

### Task 7: First landing site — blog on content-svc

**Files:**
- Create: `app/landings/` — Next.js app per repo conventions (check `app/` README first; if no Next app exists, scaffold minimal Pages-Router app with per-site config) — `sites/blog/` templates: `BlogListingPage.tsx`, `BlogDetailPage.tsx`, `components/` (LandingHeader, SharedFooter per `libs/ui/src/lib/figma/Layout/Landing/`), `lib/contentClient.ts` (fetch content-svc `/v1/pages`, `/v1/blogs`)
- Test: `app/landings/tests/blog.spec.tsx` (template render from seeded content shapes)

**Doltech spec:** `apps/landing-blog/templates/` + `libs/ui/src/lib/figma/Layout/Landing/` (PremadeLayout Listing variant, PremadeHeader per-track, SharedFooter) + SSR pattern (getServerSideProps + CDN cache headers + sitemap API route).

**Steps:**
- [ ] 1. Read spec; extract listing card layout, detail body sections, header/footer structure.
- [ ] 2. Scaffold app (pnpm workspace already aware via catalog; add to `pnpm-workspace.yaml` if needed — additive).
- [ ] 3. Failing test: listing renders 3 posts from fixture fetched via contentClient (mock fetch); detail renders sections.
- [ ] 4. Implement templates + contentClient hitting `http://localhost:8084/v1` (content-svc live) with fixture fallback; SEO meta from `urlInfo` (title/canonical).
- [ ] 5. Tests + tsc + `pnpm build` (if Next build configured). Commit: `feat(landings): blog site on content-svc (doltech 1:1)`.

### Task 8: AI mock-test full runner

**Files:**
- Create: `app/remotes/ai-mock-test/src/do-test/` — `AiMockTestRunner.tsx`, `start-check/StartCheckPage.tsx`, `progress/DoingPage.tsx`
- Create: `app/remotes/ai-mock-test/src/user-result/` — `ResultPollPage.tsx` (polls result-check endpoint w/ loading modal), `AiSpeakingResult.tsx`, `AiWritingResult.tsx` (BandBadge, per-criteria LR/TF/CC breakdown, WritingImprovementCard, VocabWordCard)
- Test: extend `app/remotes/ai-mock-test` tests (existing thin suite)

**Doltech spec:** `libs/domains/ai-mock-test/src/lib/do-test/{ai-writing-do-test,ai-speaking-do-test}/` + `user-result/` + student flow in lms-student (`course-ai-mock-test/[testId]/{start-check,start}` → `progress/[progressId]/{index,result}`). AI result view spec: `StudentVirtualExamMarkedFullMode|SingleMode.tsx` (shared visual language with virtual-exam results).

**Steps:**
- [ ] 1. Read spec; extract: start-check gating (device/mic for speaking), doing layouts (writing = Slate-like textarea + word count; speaking = question prompt + recorder placeholder), result polling semantics (`getAiMockTestProgressResultCheck` interval + `ModalLoadingMarking`).
- [ ] 2. Failing tests: start-check gating state; doing page value contracts (writing: string; speaking: recorded flag); result page renders band + criteria from fixture.
- [ ] 3. Implement pages; wire into existing `AiMockTestPage.tsx` flow (route states inside the remote — check existing remote router pattern).
- [ ] 4. Recorder = disabled placeholder UI (speech infra = Tranche 2 decision), word-count live.
- [ ] 5. Tests + tsc. Commit: `feat(ai-mock-test): full runner + AI result views (doltech 1:1)`.

---

## Tranche 2 (outline only — separate plans after Tranche 1 lands)
- exercise-v2 batches 2–5 (remaining 43 types) · landings 4 sites · teacher workspace deep sections (assignment correction, final-test marking) · eccs cs-ops console · kiosk remaining types · referral admin console · marking tools (entrance-v2, mid-final-test) · authoring data-entry modes
- Architectural decisions pending owner: realtime presence svc · billing-svc · media/DRM · RBAC · search index (PORT-MAP §F2)

## Self-Review
- Spec coverage: PORT-MAP §D WAVE P1 = {toeic grid ✓ T1, sat variants ✓ T2, exercise-v2 batch ✓ T3, teacher workspace ✓ T4, kiosk ✓ T5, referral portals ✓ T6 (user portal; admin console → Tranche 2), landings ✓ T7 (first site)}. §F gap "ai-mock-test domain" ✓ T8.
- Placeholders: recorder/audio are explicit disabled-UI placeholders with reason (speech infra decision pending) — intentional, documented, not filler.
- Type consistency: all tasks import `@wakii/fe-shared/question/renderers` (existing export), `@wakii/fe-shared/dol-theme` (existing), reuse ExamRunner props per TestFlowPage usage.
