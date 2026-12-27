// team-chat.db schema migrations — tách khỏi team-db.mjs (max-lines 600 cho .mjs).
// Move-only, không đổi nội dung SQL (cutover DB-only CEO 10/11).

export const MIGRATIONS = [
  {
    version: 1,
    sql: `
CREATE TABLE rooms (
  id         TEXT PRIMARY KEY,
  worktree   TEXT,
  status     TEXT NOT NULL DEFAULT 'open',
  feature    TEXT, repo TEXT,
  meta       TEXT DEFAULT '{}',
  created_at INTEGER
);
CREATE INDEX idx_rooms_wt ON rooms(worktree) WHERE status='open';

CREATE TABLE messages (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  room    TEXT NOT NULL REFERENCES rooms(id),
  sender  TEXT NOT NULL,
  role    TEXT NOT NULL,
  kind    TEXT DEFAULT 'text',
  payload TEXT NOT NULL,
  ts      INTEGER NOT NULL
);
CREATE INDEX idx_msg_room_ts ON messages(room, ts);

CREATE TABLE workers (
  pane     TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  room     TEXT NOT NULL,
  provider TEXT DEFAULT 'claude',
  agent    TEXT,
  worktree TEXT, task TEXT, run TEXT, dispatch TEXT,
  hired_at INTEGER
);
CREATE INDEX idx_workers_room ON workers(room);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, room TEXT, pane TEXT,
  payload TEXT, ts INTEGER
);
CREATE INDEX idx_events_room_ts ON events(room, ts);

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL, pane TEXT, session TEXT,
  kind TEXT, payload TEXT, ts INTEGER
);
CREATE UNIQUE INDEX idx_ledger_session ON ledger(room, session) WHERE session <> '';

CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER);
`
  },
  {
    // v2 (cutover DB-only 10/11): REG đầy đủ sống trong workers — endedAt của
    // pre-flight stale + meta cho field không cột hoá (repo, extra REG entry).
    version: 2,
    sql: `
ALTER TABLE workers ADD COLUMN ended_at INTEGER;
ALTER TABLE workers ADD COLUMN meta TEXT DEFAULT '{}';
`
  },
  {
    // v3 (DB-only 10/11): dedup event của emit_event qua DB — eid sha1 trong
    // event_id (dedup trong DB); import cũ fill từ payload id.
    version: 3,
    sql: `
ALTER TABLE events ADD COLUMN event_id TEXT;
CREATE UNIQUE INDEX idx_events_eid ON events(event_id) WHERE event_id <> '';
`
  },
  {
    // v4 (CEO 10/11): room PHẢI có worktree — xoá room floating (general giữ lại
    // bằng cách bind worktree active nếu có, không thì xoá luôn).
    version: 4,
    sql: `
DELETE FROM messages WHERE room IN (SELECT id FROM rooms WHERE worktree IS NULL OR worktree = '');
DELETE FROM rooms WHERE worktree IS NULL OR worktree = '';
`
  },
  {
    // v5 (slice 1 AUTONOMY, spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
    // mục 3): bảng tickets — 1 issue task source = 1 ticket. provider = task
    // source kind (linear/jira/github-issues/github-projects — generic từ đầu);
    // UNIQUE(provider, issue_id) = dedupe cấp DB (poll chèn trùng → OR IGNORE
    // no-op); idx_tickets_active phục vụ check maxConcurrent (chưa terminal).
    version: 5,
    sql: `
CREATE TABLE tickets (
  id            TEXT PRIMARY KEY,
  room          TEXT NOT NULL REFERENCES rooms(id),
  provider      TEXT NOT NULL DEFAULT 'linear',
  issue_id      TEXT NOT NULL,
  identifier    TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued','planning','building','review','pr_open','done','blocked')),
  dispatch_id   TEXT,
  worktree      TEXT,
  pr_url        TEXT,
  pr_state      TEXT,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_tickets_provider_issue ON tickets(provider, issue_id);
CREATE INDEX idx_tickets_room_status ON tickets(room, status);
CREATE INDEX idx_tickets_active ON tickets(room, status) WHERE status IN ('queued','planning','building','review');
`
  },
  {
    // v6 (CEO 14/11 fix spam room): cột notified trên tickets — tin 🎟 đăng đúng
    // 1 lần/ticket qua claim nguyên tử ở DB (UPDATE ... WHERE notified = 0),
    // sống qua restart + đúng khi nhiều host cùng mở DB (set in-memory mất khi
    // restart và các host không thấy set của nhau → spam ×27-32).
    version: 6,
    sql: `
ALTER TABLE tickets ADD COLUMN notified INTEGER NOT NULL DEFAULT 0;
`
  },
  {
    // v7 (HOI-41 slice 1): cột depends_on trên tickets — dependency graph dạng
    // TEXT comma-separated identifier ("HOI-40,HOI-42"); ticket blocked tự mở
    // thành planning khi TẤT CẢ tiền nhiệm done (logic hoá sẵn trong router).
    // Idempotent qua schema_migrations (chạy đúng 1 lần/DB).
    version: 7,
    sql: `
ALTER TABLE tickets ADD COLUMN depends_on TEXT;
`
  },
  {
    // v8 (HOI-43): cột issue_url trên tickets — link issue nguồn cho tin briefing
    // room (nullable, ticket cũ để null → briefing bỏ dòng link).
    version: 8,
    sql: `
ALTER TABLE tickets ADD COLUMN issue_url TEXT;
`
  },
  {
    // v9 (HOI-45 recycle bin, renumber từ v7 nhánh cũ — KHÔNG trùng tip v7/v8):
    // status 'canceled' + cột cancel_reason. CHECK là constraint tạo bảng →
    // phải rebuild tickets (copy nguyên dữ liệu, KHÔNG xoá gì); rebuild mang
    // đủ cột tip đã thêm (depends_on v7, issue_url v8) vì DROP TABLE mất cột;
    // index drop theo bảng → tạo lại đủ 3. DB preview của nhánh cũ đã đánh
    // dấu version 7 kiểu cũ sẽ bỏ sót depends_on — preview thải bỏ, chấp nhận.
    version: 9,
    sql: `
CREATE TABLE tickets_v9 (
  id            TEXT PRIMARY KEY,
  room          TEXT NOT NULL REFERENCES rooms(id),
  provider      TEXT NOT NULL DEFAULT 'linear',
  issue_id      TEXT NOT NULL,
  identifier    TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued','planning','building','review','pr_open','done','blocked','canceled')),
  dispatch_id   TEXT,
  worktree      TEXT,
  pr_url        TEXT,
  pr_state      TEXT,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  depends_on    TEXT,
  issue_url     TEXT,
  cancel_reason TEXT,
  notified      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
INSERT INTO tickets_v9
  (id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree,
   pr_url, pr_state, attempts, last_error, depends_on, issue_url, notified, created_at, updated_at)
SELECT id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree,
   pr_url, pr_state, attempts, last_error, depends_on, issue_url, notified, created_at, updated_at
FROM tickets;
DROP TABLE tickets;
ALTER TABLE tickets_v9 RENAME TO tickets;
CREATE UNIQUE INDEX idx_tickets_provider_issue ON tickets(provider, issue_id);
CREATE INDEX idx_tickets_room_status ON tickets(room, status);
CREATE INDEX idx_tickets_active ON tickets(room, status) WHERE status IN ('queued','planning','building','review');
`
  },
  {
    // v10 (HOI-53 mục 2 — queue priority): cột priority trên tickets — số
    // priority Linear (0 none, 1 urgent, 2 high, 3 medium, 4 low). Chỉ dùng
    // cho THỨ TỰ nhặt (ORDER BY rank + created_at) — KHÔNG đổi claim logic.
    version: 10,
    sql: `
ALTER TABLE tickets ADD COLUMN priority INTEGER;
`
  },
  {
    // v11 (HOI-55 slice D): cột archived_at — done ticket "xoá" thành archive
    // (UPDATE archived_at = <ts>), KHÔNG xoá dữ liệu; mọi view mặc định lọc
    // archived_at = 0, lệnh xem lịch sử --archived mới thấy. Idempotent qua
    // schema_migrations; DB prod đang chạy → default 0 không đụng row cũ.
    version: 11,
    sql: `
ALTER TABLE tickets ADD COLUMN archived_at INTEGER NOT NULL DEFAULT 0;
`
  },
  {
    // v12 (HOI-56): bảng gates — plan-gate DB cứng. Worker `team-chat plan` tạo
    // row pending; captain `team-orch gate-resolve --plan` duyệt → approved.
    // Hook PreToolUse (plan-gate-db-hook) đọc theo worktree trước khi cho ghi
    // file code. IF NOT EXISTS: bin team-chat tạo table trước migration (bin
    // chạy tay trước khi plugin init) — migration chỉ ghi dấu version.
    version: 12,
    sql: `
CREATE TABLE IF NOT EXISTS gates (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL DEFAULT 'plan',
  worktree   TEXT NOT NULL,
  pane       TEXT,
  task       TEXT,
  room       TEXT,
  status     TEXT NOT NULL DEFAULT 'pending',
  plan       TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_gates_worktree ON gates(worktree, created_at);
`
  },
  {
    // v13 (HOI-76): TIMELINE ticket — trigger chốt mọi đổi status của tickets
    // vào events (kind='ticket.timeline') bất kể writer nào (cron/watchdog/bin/
    // bot) — hết query SQL tay khi hỏi "ticket X đến đâu". WHEN chặn no-op
    // (status mới = cũ). json_object: JSON1 có sẵn trong sqlite bundle.
    // Giữ đồng bộ 1:1 với migration v13 của plugin (lib/team-db.mjs).
    version: 13,
    sql: `
CREATE TRIGGER IF NOT EXISTS trg_tickets_status_timeline
AFTER UPDATE OF status ON tickets
WHEN COALESCE(OLD.status, '') <> COALESCE(NEW.status, '')
BEGIN
  INSERT INTO events (kind, room, pane, payload, ts)
  VALUES (
    'ticket.timeline',
    NEW.room,
    NEW.dispatch_id,
    json_object('ticket', NEW.identifier, 'stage', COALESCE(NEW.status, ''), 'from', COALESCE(OLD.status, '')),
    CAST(strftime('%s', 'now') AS INTEGER) * 1000
  );
END;
CREATE INDEX IF NOT EXISTS idx_events_kind_ts ON events(kind, ts);
`
  },
  {
    // v14 (BO-004 Bot Registry): bảng company_bot_registry — botId canonical
    // liên kết identity Bots system qua identity_ref UNIQUE (con trỏ, KHÔNG
    // nhân bản SOUL/MEMORY). company_audit_events: audit trail bắt buộc cho
    // MỌI mutation registry (plan §7.1) — writer phải đi qua service
    // company-bot-registry.ts, không ghi table trực tiếp. Idempotent qua
    // schema_migrations như các migration trước.
    version: 14,
    sql: `
CREATE TABLE company_bot_registry (
  bot_id       TEXT PRIMARY KEY,
  identity_ref TEXT NOT NULL UNIQUE,
  source       TEXT NOT NULL CHECK (source IN ('native','adopted')),
  status       TEXT NOT NULL DEFAULT 'active'
               CHECK (status IN ('active','inactive','suspended','retired')),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);

CREATE TABLE company_audit_events (
  event_id     TEXT PRIMARY KEY,
  actor        TEXT NOT NULL,
  action       TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id   TEXT NOT NULL,
  before_json  TEXT,
  after_json   TEXT,
  created_at   INTEGER NOT NULL
);
CREATE INDEX idx_audit_subject
  ON company_audit_events(subject_type, subject_id, created_at);
`
  },
  {
    // v15 (BO-005 Department + Position Registry): company_departments — đơn vị
    // tổ chức tách khỏi Bot Identity (plan §3.2); code UNIQUE định danh ngắn,
    // head_bot_id nullable trỏ company_bot_registry (không auto-gán), parent
    // self-ref (service chặn cycle A→B→A). company_positions — chức danh thuộc
    // department (FK), level CHECK 4 cấp; KHÔNG có responsibilities/
    // requiredSkillIds (cần Skill Catalog BO-010), chỉ charter_ref nullable.
    // Membership/Assignment là BO-006 — KHÔNG tạo bảng ở đây (plan §7.2).
    // Mutation chỉ qua service company-org-service.ts /
    // company-position-service.ts, mỗi mutation ghi audit (pattern BO-004).
    version: 15,
    sql: `
CREATE TABLE company_departments (
  department_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  head_bot_id TEXT,
  parent_department_id TEXT REFERENCES company_departments(department_id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE company_positions (
  position_id TEXT PRIMARY KEY,
  department_id TEXT NOT NULL REFERENCES company_departments(department_id),
  title TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('executive','head','lead','specialist')),
  charter_ref TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_company_positions_dept ON company_positions(department_id);
`
  },
  {
    // v16 (BO-006 Membership + Position Assignment): company_memberships — bot
    // thuộc department (plan §3.3); company_position_assignments — bot giữ
    // chức danh, department_id PHẢI khớp position.department_id (service
    // chặn, FK chỉ trỏ bảng cha). Home department đơn: tối đa 1 membership
    // primary active per bot — invariant enforce ở service (addMembership),
    // không express được bằng CHECK. endMembership/endPositionAssignment chỉ
    // set status=inactive + valid_to (KHÔNG xoá — history giữ nguyên).
    // Mutation chỉ qua service company-org-service.ts /
    // company-position-service.ts, mỗi mutation ghi audit (pattern BO-004).
    version: 16,
    sql: `
CREATE TABLE company_memberships (
  membership_id   TEXT PRIMARY KEY,
  bot_id          TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  department_id   TEXT NOT NULL REFERENCES company_departments(department_id),
  membership_type TEXT NOT NULL CHECK (membership_type IN ('primary','secondary')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  valid_from      INTEGER NOT NULL,
  valid_to        INTEGER,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_company_memberships_bot ON company_memberships(bot_id);
CREATE INDEX idx_company_memberships_dept ON company_memberships(department_id);

CREATE TABLE company_position_assignments (
  assignment_id   TEXT PRIMARY KEY,
  bot_id          TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  position_id     TEXT NOT NULL REFERENCES company_positions(position_id),
  department_id   TEXT NOT NULL REFERENCES company_departments(department_id),
  assignment_type TEXT NOT NULL CHECK (assignment_type IN ('primary','secondary')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  valid_from      INTEGER NOT NULL,
  valid_to        INTEGER,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_company_position_assignments_bot ON company_position_assignments(bot_id);
CREATE INDEX idx_company_position_assignments_position ON company_position_assignments(position_id);
`
  },
  // v17 (BO-003 DispatchIntent): snapshot quyết định authorize cho MỘI dispatch
  // ticket (cả 2 đường headless spawn + bot hand-off — đều đi qua cron loop spawn
  // branch, plan §16.3 authorize → intent → claim → run). actor/target_bot_id
  // NULLABLE: đường headless cron không có bot identity (system); ticket_id TEXT
  // (plan shape) = String(ticket.id); resource_scope + dependency_snapshot = JSON
  // string. Mutation chỉ qua company-dispatch-service.ts (mỗi mutation + audit
  // ATOMIC). Denied ≠ blocked attempts-cap: intent denied không đổi ticket
  // eligibility (retry khi dependency thay đổi).
  {
    version: 17,
    sql: `
CREATE TABLE dispatch_intents (
  id                  TEXT PRIMARY KEY,
  actor_bot_id        TEXT,
  target_bot_id       TEXT,
  project_id          TEXT,
  squad_id            TEXT,
  ticket_id           TEXT NOT NULL,
  action              TEXT NOT NULL,
  resource_scope      TEXT NOT NULL,
  policy_version      TEXT NOT NULL,
  dependency_snapshot TEXT NOT NULL,
  approval_id         TEXT,
  status              TEXT NOT NULL DEFAULT 'proposed'
                      CHECK (status IN ('proposed','authorized','claimed','running',
                                        'completed','denied','expired','failed')),
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL
);
CREATE INDEX idx_dispatch_intents_ticket
  ON dispatch_intents(ticket_id, created_at);
`
  },
  // v18 (BO-010A BotSkill): bảng đính kèm skill ↔ bot + provenance. skill_id
  // TEXT KHÔNG FK về bảng catalog — catalog là kv `company.skill.<name>`
  // (toggle discover/use, plan §14.4), validate tên ở service
  // (SKILL_NAME + tồn tại catalog/provider root ở lớp backfill). source =
  // nguồn khai báo claim; confidence 'verified' CHỈ khi có evidence_ref
  // (rule §14.3 — service ép về 'unverified' khi evidence rỗng). proficiency
  // + evidence_ref NULLABLE: lifecycle proficiency là phase sau (plan §1587
  // "chưa có lifecycle đủ rõ" — không bịa giá trị mặc định). KHÔNG status
  // column: revoke = DELETE hẳn. Mutation chỉ qua company-bot-skill.ts (mỗi
  // mutation + audit 'bot_skill' ATOMIC).
  {
    version: 18,
    sql: `
CREATE TABLE company_bot_skills (
  bot_id       TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  skill_id     TEXT NOT NULL,
  source       TEXT NOT NULL CHECK (source IN ('native','legacy-roster','owner')),
  confidence   TEXT NOT NULL CHECK (confidence IN ('unverified','verified')),
  proficiency  TEXT,
  evidence_ref TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (bot_id, skill_id)
);
CREATE INDEX idx_company_bot_skills_skill ON company_bot_skills(skill_id);
`
  },
  // v19 BO-010B — Capability Registry (plan §5.2, §7.2): action là danh từ
  // định danh nên UNIQUE; description nullable (plan không yêu cầu — không
  // bịa). Mutation chỉ qua company-capability.ts (mỗi mutation + audit
  // 'capability' ATOMIC). Kit mirror byte-identical — KHÔNG rehash (lib/
  // ngoài kitHash).
  {
    version: 19,
    sql: `
CREATE TABLE company_capabilities (
  capability_id TEXT PRIMARY KEY,
  action        TEXT NOT NULL UNIQUE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('repo','worktree','branch','environment','ticket','secret','policy')),
  risk_tier     TEXT NOT NULL CHECK (risk_tier IN ('R0','R1','R2','R3','R4')),
  description   TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_company_capabilities_tier ON company_capabilities(risk_tier);
`
  },
  // v20 BO-011 — Permission Grant + Approval (plan §7.2, §17.2): scope = JSON
  // dims (projectId/repository/branchPattern/environment/pathPrefixes);
  // bot_id/capability_id là CỘT (§7.2 table shape), FK đảm bảo bot + capability
  // tồn tại. Self-grant + separation-of-duty enforce ở SERVICE (§17.4), không
  // express được bằng CHECK. expires_at NULL = không hết hạn — authorize check
  // read-time, không lazy-update. company_approvals: decision pending →
  // approved/denied MỘT LẦN (service chặn re-decide); approver NULLABLE đến khi
  // quyết. Mutation chỉ qua company-permission-grant.ts / company-approval.ts
  // (mỗi mutation + audit ATOMIC). Kit mirror byte-identical — KHÔNG rehash.
  {
    version: 20,
    sql: `
CREATE TABLE company_permission_grants (
  grant_id       TEXT PRIMARY KEY,
  bot_id         TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  capability_id  TEXT NOT NULL REFERENCES company_capabilities(capability_id),
  scope          TEXT NOT NULL,
  granted_by     TEXT NOT NULL,
  reason         TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  expires_at     INTEGER,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX idx_company_permission_grants_bot ON company_permission_grants(bot_id);
CREATE INDEX idx_company_permission_grants_capability ON company_permission_grants(capability_id);

CREATE TABLE company_approvals (
  approval_id  TEXT PRIMARY KEY,
  requester    TEXT NOT NULL,
  action       TEXT NOT NULL,
  resource     TEXT NOT NULL,
  decision     TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','approved','denied')),
  approver     TEXT,
  reason       TEXT,
  evidence_ref TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_company_approvals_requester ON company_approvals(requester);
`
  },
  // v21 BO-012 — Project/Squad Registry (plan §6.1): squad tạm thời theo
  // project. project_id TEXT THUẦN KHÔNG FK — chưa có bảng project (§12.6
  // open question), caller chịu trách nhiệm scope khi dispatch. lead_bot_id
  // nullable (pattern headBotId BO-005), FK company_bot_registry. Squad KHÔNG
  // cap số bot (§11 — workload là BO-013); add member chốt ở SERVICE (§3.3):
  // assignment phải tồn tại + cùng bot + active. squad closed → roster đóng
  // băng (addSquadMember throw). remove/close chỉ status flip + valid_to —
  // KHÔNG DELETE (history §22.1). Mutation chỉ qua company-squad.ts (mỗi
  // mutation + audit ATOMIC). Kit mirror byte-identical — KHÔNG rehash.
  {
    version: 21,
    sql: `
CREATE TABLE company_squads (
  squad_id    TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL,
  lead_bot_id TEXT REFERENCES company_bot_registry(bot_id),
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_company_squads_project ON company_squads(project_id);

CREATE TABLE company_squad_members (
  membership_id  TEXT PRIMARY KEY,
  squad_id       TEXT NOT NULL REFERENCES company_squads(squad_id),
  bot_id         TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  assignment_id  TEXT NOT NULL REFERENCES company_position_assignments(assignment_id),
  responsibility TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  valid_from     INTEGER NOT NULL,
  valid_to       INTEGER,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX idx_company_squad_members_bot ON company_squad_members(bot_id);
CREATE INDEX idx_company_squad_members_squad ON company_squad_members(squad_id);
`
  },
  // v22 BO-014 — CEO goal-to-delivery (plan §9.1/§9.2): goal lifecycle
  // draft→clarifying→planned→executing→verifying→done + cancelled. Status
  // flip chỉ ở SERVICE (company-goal.ts) — actor fence CEO/Captain ở service,
  // schema chỉ CHECK 7 giá trị. project_id/squad_id không FK (pattern v21 —
  // chưa có bảng project). Decision log KHÔNG bảng mới — dùng
  // company_audit_events subject_type='decision' (§9.2). IF NOT EXISTS để
  // migration idempotent, KHÔNG ALTER bảng cũ. Kit mirror byte-identical.
  {
    version: 22,
    sql: `
CREATE TABLE IF NOT EXISTS company_goals (
  goal_id                 TEXT PRIMARY KEY,
  owner_outcome           TEXT NOT NULL,
  clarified_goal          TEXT,
  success_measures_json   TEXT NOT NULL DEFAULT '[]',
  priority                INTEGER NOT NULL,
  status                  TEXT NOT NULL CHECK (status IN ('draft','clarifying','planned','executing','verifying','done','cancelled')),
  owner_bot_id            TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  ceo_bot_id              TEXT NOT NULL REFERENCES company_bot_registry(bot_id),
  captain_bot_id          TEXT REFERENCES company_bot_registry(bot_id),
  project_id              TEXT,
  squad_id                TEXT,
  acceptance_criteria_json TEXT NOT NULL DEFAULT '[]',
  dependencies_json       TEXT NOT NULL DEFAULT '[]',
  created_at              INTEGER NOT NULL,
  updated_at              INTEGER NOT NULL,
  completed_at            INTEGER
);
CREATE INDEX IF NOT EXISTS idx_company_goals_status ON company_goals(status);
CREATE INDEX IF NOT EXISTS idx_company_goals_owner ON company_goals(owner_bot_id);
CREATE INDEX IF NOT EXISTS idx_company_goals_captain ON company_goals(captain_bot_id);
CREATE INDEX IF NOT EXISTS idx_company_goals_project ON company_goals(project_id);
CREATE INDEX IF NOT EXISTS idx_company_goals_squad ON company_goals(squad_id);
CREATE INDEX IF NOT EXISTS idx_company_goals_correlation ON company_goals(goal_id);
`
  },
  // v23 BO-015 — Performance + company memory + learning loop (plan §3.2, §9,
  // §27.1–27.3): 4 bảng registry thuần — performance records (metrics BẮT
  // BUỘC denominator/timeWindow/source/evidenceRef; rank theo rate KHÔNG raw
  // count §9), knowledge artifacts (versioning + freshness + access scope
  // §27.2; contentRef là reference KHÔNG nội dung §27.3), risks (mở lại
  // placeholder openRisks BO-014), learning entries (correlationId
  // traceability P5 line 614). bot_id không FK registry — record có thể giữ
  // bot đã rời công ty (history §22.1). Mutation chỉ qua company-performance.ts
  // + company-knowledge.ts (mỗi mutation + audit ATOMIC). Knowledge Service
  // KHÔNG có API ghi policy/approvals (fence §27.2). IF NOT EXISTS idempotent.
  // Kit mirror byte-identical.
  {
    version: 23,
    sql: `
CREATE TABLE IF NOT EXISTS company_performance_records (
  performance_id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL,
  period TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  denominator REAL NOT NULL,
  time_window TEXT NOT NULL,
  source TEXT NOT NULL,
  evidence_ref TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS company_knowledge_artifacts (
  artifact_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  owner_bot_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft','published','superseded','archived')),
  freshness_days INTEGER NOT NULL,
  access_scope TEXT NOT NULL,
  content_ref TEXT NOT NULL,
  superseded_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS company_risks (
  risk_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical','high','medium','low')),
  status TEXT NOT NULL CHECK (status IN ('open','mitigated','closed')),
  linked_goal_id TEXT,
  linked_project_id TEXT,
  owner_bot_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE TABLE IF NOT EXISTS company_learning_entries (
  learning_id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL,
  correlation_id TEXT,
  topic TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','failure','lesson')),
  summary TEXT NOT NULL,
  evidence_ref TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_perf_bot_period ON company_performance_records(bot_id, period);
CREATE INDEX IF NOT EXISTS idx_perf_metric ON company_performance_records(metric);
CREATE INDEX IF NOT EXISTS idx_company_knowledge_artifacts_kind ON company_knowledge_artifacts(kind);
CREATE INDEX IF NOT EXISTS idx_company_knowledge_artifacts_status ON company_knowledge_artifacts(status);
CREATE INDEX IF NOT EXISTS idx_company_knowledge_artifacts_owner_bot_id ON company_knowledge_artifacts(owner_bot_id);
CREATE INDEX IF NOT EXISTS idx_company_knowledge_artifacts_access_scope ON company_knowledge_artifacts(access_scope);
CREATE INDEX IF NOT EXISTS idx_company_risks_status ON company_risks(status);
CREATE INDEX IF NOT EXISTS idx_company_risks_severity ON company_risks(severity);
CREATE INDEX IF NOT EXISTS idx_learning_correlation ON company_learning_entries(correlation_id);
`
  },
  {
    // v24 (P3.2 queue Wakii): DROP commands — command queue dead code
    // (takeCommands/enqueueCommand 0 caller ngoài test, hàm đã xóa).
    version: 24,
    sql: `
DROP TABLE IF EXISTS commands;
`
  },
  {
    // v25 (P3.1 queue Wakii, B chốt retire autonomy-cron): DROP tickets +
    // timeline trigger — nguồn sự thật ticket = portal DAG (orchestration.db),
    // room tickets workflow retired (team-chat bin bỏ claim/tickets/depends/
    // timeline; autonomy-cron-run.sh xoá).
    version: 25,
    sql: `
DROP TRIGGER IF EXISTS trg_tickets_status_timeline;
DROP INDEX IF EXISTS idx_tickets_provider_issue;
DROP INDEX IF EXISTS idx_tickets_room_status;
DROP INDEX IF EXISTS idx_tickets_active;
DROP TABLE IF EXISTS tickets;
`
  }
]
