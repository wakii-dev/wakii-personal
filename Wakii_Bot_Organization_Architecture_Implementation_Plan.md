# WAKII — Bot Organization & AI Software Company OS

**Kiến trúc mục tiêu · Đối chiếu code hiện tại · Implementation Plan**  
Repository: `github.com/wakii-dev/wakii-personal`  
Branch được xem xét: `wakii-dev`  
Trạng thái: Architecture proposal / implementation planning  
Ngày: 06-12-2026

---

## 0. Tóm tắt điều hành

Wakii đã có nền tảng multi-agent execution gồm Captain, specialist workers, Team Chat, ticket lifecycle, orchestration, worktrees, autonomy loop và quality gates. Bước phát triển tiếp theo không phải viết lại agent runtime mà là bổ sung lớp **Company OS** để quản lý tổ chức, nhân sự AI, chức danh, năng lực, quyền hạn và phân bổ nhân lực.

Ba quyết định đã chốt:

1. **Cơ cấu tổ chức:** Department-based — tổ chức theo phòng ban chuyên môn.
2. **Mô hình nhân sự:** Hybrid — một Bot có thể đảm nhiệm nhiều Position.
3. **Điều hành:** Tạo CEO Bot mới; giữ Captain hiện tại làm Chief of Staff.

Kiến trúc cần giữ ranh giới giữa:

- Bot Identity
- Department Membership
- Position Assignment
- Project Squad Assignment
- Team Chat Seat

**Kết luận quan trọng từ source review:**

- Company Roster hiện đã là danh mục nhân sự cấp công ty, nhưng `id` của member chưa phải `botId`.
- `groupId` là assignment theo nhóm, chưa đủ để làm Department domain hoàn chỉnh.
- Bot Seat là alias/con trỏ đến Bot Identity, không phải quan hệ nhân sự.
- CEO Profile hiện tại là cơ chế rút trích chỉ thị Owner từ lịch sử room, không phải CEO Agent độc lập.

Đây là nền móng tốt nhưng chưa đủ để vận hành Company OS.

### Nguyên tắc thiết kế

- Không tạo Bot Identity mới chỉ vì có thêm chức danh hoặc dự án.
- Bot Identity là nguồn sự thật về danh tính và SOUL/MEMORY; Company OS quản lý tổ chức và assignment.
- Skill, Capability và Permission là ba khái niệm độc lập.
- Department quản lý chuyên môn lâu dài; Project Squad là nhóm nhân sự linh hoạt theo dự án; Room chỉ là không gian giao tiếp.
- CEO quyết định mục tiêu và điều hành trong phạm vi Owner ủy quyền; Captain phối hợp và theo dõi thực thi.
- Dependency không xác định, quyền thiếu hoặc approval chưa có không được diễn giải thành trạng thái được phép.
- Company OS không thay thế Ticket DB, Orchestration hoặc Execution Engine hiện tại.

---

## 1. Quyết định tổ chức và mô hình điều hành

### 1.1. Sơ đồ tổ chức

```text
OWNER / FOUNDER
      |
      v
CEO BOT  — chịu trách nhiệm kết quả toàn công ty
      |
      v
CAPTAIN / CHIEF OF STAFF — điều phối hoạt động liên phòng ban
      |
      +-- Executive Office
      +-- Product Department
      +-- Engineering Department (CTO / Technical Leadership)
      +-- Quality Assurance Department
      +-- DevOps & Infrastructure Department
      +-- Research Department
      +-- Support & Maintenance Department

Project Squads: được thành lập từ nhân sự của các Department theo từng dự án.
```

Sơ đồ mô tả reporting và coordination, không có nghĩa mọi Department Head phải báo cáo vận hành hằng ngày qua Captain. Department Head vẫn chịu trách nhiệm chuyên môn; Project Lead chịu trách nhiệm delivery trong phạm vi dự án.

### 1.2. Department charter

| Department              | Trách nhiệm                                                      | Position tiêu biểu                                                      | Đầu ra                                                   |
| ----------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| Executive Office        | Mục tiêu, điều hành, phối hợp, quyết định và báo cáo cấp công ty | CEO, Chief of Staff/Captain, Operations Coordinator                     | Company goals, decisions, operating review               |
| Product                 | Khám phá vấn đề, yêu cầu, phạm vi, ưu tiên và trải nghiệm        | Product Manager, Business Analyst, System Analyst, UX Designer          | PRD, user stories, acceptance criteria, UX flows         |
| Engineering             | Kiến trúc, thiết kế kỹ thuật, lập trình và tích hợp              | CTO, Architect, Tech Lead, FE, BE, Fullstack, DBA, Integration Engineer | Architecture, code, API, database, build artifacts       |
| Quality Assurance       | Kiểm thử độc lập, xác minh tiêu chí, regression và chất lượng    | QA Lead, Test Engineer, Automation Tester, Reviewer, Warden             | Test plans, test evidence, defects, verification result  |
| DevOps & Infrastructure | CI/CD, môi trường, triển khai, reliability và observability      | DevOps, SRE, Release Engineer, Infrastructure Engineer                  | Pipeline, deployment, monitoring, release evidence       |
| Research                | Nghiên cứu kỹ thuật, công nghệ, giải pháp và rủi ro              | Scout, Technical Researcher, Security Researcher                        | Research briefs, feasibility analysis, technical options |
| Support & Maintenance   | Tiếp nhận sự cố, bảo trì, tài liệu và hỗ trợ sau release         | Support Engineer, Maintenance Engineer, Technical Writer                | Incident records, fixes, runbooks, documentation         |

Ở giai đoạn đầu, không nhất thiết mỗi Department phải có một Bot Head riêng. Một Bot có thể kiêm nhiệm Department Head và một Position chuyên môn nếu năng lực và quyền hạn được cấp rõ. Không nên tạo thêm nhiều chức danh C-level nếu chưa có nhu cầu thực tế.

---

## 2. Đối chiếu repository Wakii hiện tại

**Phạm vi kiểm tra:** các file nguồn trọng yếu trên nhánh `wakii-dev` đã truy xuất trực tiếp. Đây là focused source review, không phải full repository audit; chưa chạy test suite hoặc xác minh runtime production. Các kết luận bên dưới phân biệt code đã quan sát được với đề xuất kiến trúc.

### 2.1. Company Roster — nền tảng Workforce đã tồn tại

File `src/shared/company/company-roster-types.ts` định nghĩa `CompanyRosterMember` gồm:

- `id`
- `name`
- `role`
- `skillIds`
- `groupId`

Comment trong source nói rõ `id` là ID danh mục, không phải `botId`; bot được tạo/adopt ở slice sau. `groupId: null` biểu thị member ở company pool. `skillIds` tham chiếu skill catalog company.

File `src/main/team-chat/company-roster.ts` lưu từng member trong Team DB kv theo key `company.roster.member.<id>`. Có các thao tác upsert, list, get, assignMemberToGroup và removeRosterMember. Việc đổi `groupId` chỉ thay đổi assignment, không thay các trường khác.

| Hiện có               | Giới hạn hiện tại                                                                          | Khuyến nghị                                                      |
| --------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `CompanyRosterMember` | `id` không phải `botId`; `role` là string đơn; `groupId` chưa phải Department entity chuẩn | Giữ tương thích, bổ sung canonical `botId` và quan hệ riêng      |
| `skillIds`            | Chỉ là tham chiếu tên skill catalog                                                        | Giữ skill catalog làm nguồn skill; không dùng skill để cấp quyền |
| `groupId`             | Assignment đơn; chưa có membership history/validity                                        | Migration sang Department Membership có hiệu lực và audit        |
| KV per-member         | Đọc/ghi từng JSON record; thiếu ràng buộc quan hệ nhiều-nhiều                              | Dùng repository/service và schema relational cho domain mới      |

### 2.2. Bot Seat Map — phải giữ đúng ngữ nghĩa

`src/main/team-chat/bot-seat-map.ts` mô tả Bot Seat là alias/con trỏ kv đến Bot trong Bots system. SOUL/MEMORY chỉ có một nguồn sự thật tại Bots. Một room có thể có nhiều Bot Seat; có các thao tác set/get/list/remove/re-point và remove seats by bot.

Do đó:

- Bot Seat không được tái sử dụng làm Company Membership hoặc Position Assignment.
- Gỡ một Bot khỏi room không đồng nghĩa xóa nhân sự khỏi công ty.
- Thay seat không được làm thay đổi Department hay Project membership.

### 2.3. CEO Profile — không phải CEO Bot

`src/main/team-chat/lib/autonomy-ceo-profile.mjs` trích xuất câu chỉ thị từ các message có role `owner` hoặc sender `owner`, đếm chỉ thị lặp và tạo prompt block. File mô tả rõ đây là CEO profile block để Captain headless học chỉ thị lặp của Owner.

Vì vậy, CEO Profile hiện tại là context-building utility. Nó không chứng minh có một CEO Agent độc lập với Bot Identity, SOUL, charter, quyền hạn, báo cáo và lifecycle.

**Đề xuất:** tạo CEO Bot Identity mới và có thể tái sử dụng cơ chế trích xuất chỉ thị như một nguồn Owner Preference/Policy Context, sau khi có kiểm tra provenance và approval.

### 2.4. Captain và Execution Engine

README mô tả Captain điều phối specialist workers qua pipeline:

`impact → mindmap → design → spec+test → build`

Workers làm việc trên worktree riêng và code phải qua verify gate. Roster được README mô tả gồm Captain, Smith, Weaver, Forge, Mason, Scout và Warden. Đây là đội ngũ chuyên trách theo workflow hiện tại, không phải sơ đồ Department hoàn chỉnh.

Captain nên được giữ làm Chief of Staff và workflow orchestrator.

Mapping capability có thể cân nhắc:

| Agent hiện tại | Department/capability có thể map |
| -------------- | -------------------------------- |
| Smith          | Engineering                      |
| Weaver         | Engineering / UI implementation  |
| Forge          | DevOps / Release                 |
| Mason          | Test-first / QA                  |
| Scout          | Research                         |
| Warden         | Independent review               |

Đây là mapping đề xuất theo capability, không phải khẳng định chức danh chính xác chỉ dựa vào tên bot. Cần xác minh charter và runtime của từng agent trước khi migration.

### 2.5. Hai rủi ro runtime phải giải quyết trước autonomy rộng hơn

**Rủi ro 1 — Headless permission**

`team-chat-worker-cron.ts` hiện build headless command với `--dangerously-skip-permissions`. Prompt còn nói ticket đã tự động được duyệt và worker có thể làm việc, commit và tạo PR.

Đây là bề mặt rủi ro lớn nếu mở rộng sang CEO/Department autonomy. Trước khi cấp quyền tổ chức, cần policy enforcement ở ngoài prompt:

- Tool allowlist
- Repo/environment scope
- Approval gates
- Sandbox
- Audit log
- Deny-by-default

**Rủi ro 2 — Dependency fail-open**

`autonomy-relations.mjs` ghi rõ reader fail-open: lỗi CLI/GraphQL/parse trả DAG rỗng vì DAG được coi là tối ưu hóa, không phải hàng rào. `autonomy-cron-loop.mjs` khi readBlockedBy lỗi sẽ log và tiếp tục với `blockedBy` rỗng.

Đây có thể là lựa chọn vận hành có chủ đích cho cron hiện tại, nhưng không đủ làm dependency contract cho Company OS.

Cần phân biệt:

- `known`
- `unknown`
- `not_required`

Nếu dependency bắt buộc mà trạng thái `unknown` thì không claim/dispatch.

### 2.6. Bảng tổng hợp code đã xem

| File                       | Điều quan sát được                                                        | Hướng xử lý                                               |
| -------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| `company-roster.ts`        | Roster dùng kv per-member, có upsert/list/assign/remove                   | Adapter/migration, không thay đột ngột                    |
| `company-roster-types.ts`  | `id` là catalog ID, không phải `botId`; `role` string; `groupId` nullable | Thêm Bot Registry link, membership và Position Assignment |
| `bot-seat-map.ts`          | Seat là alias pointer đến Bot Identity; SOUL/MEMORY thuộc Bots            | Giữ độc lập khỏi Organization                             |
| `autonomy-ceo-profile.mjs` | Rút trích chỉ thị Owner từ lịch sử room                                   | Tách Owner directives khỏi CEO Agent identity             |
| `team-chat-worker-cron.ts` | Headless dispatch dùng skip-permissions; prompt coi ticket tự duyệt       | P0: runtime permission hardening                          |
| `autonomy-relations.mjs`   | Dependency reader fail-open trả map rỗng khi lỗi                          | Thêm safety contract cho dependency bắt buộc              |
| `autonomy-cron-loop.mjs`   | Catch readBlockedBy error và tiếp tục decideTick với DAG rỗng             | Company dispatch gate không được kế thừa fail-open        |
| `README.md`                | Captain, workers, workflow, worktree và verify gate                       | Tái sử dụng Execution Engine; bổ sung Company OS          |

**Source links:**

- [company-roster.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/company-roster.ts)
- [company-roster-types.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/shared/company/company-roster-types.ts)
- [bot-seat-map.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/bot-seat-map.ts)
- [team-chat-worker-cron.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/team-chat-worker-cron.ts)
- [autonomy-ceo-profile.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-ceo-profile.mjs)
- [autonomy-relations.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-relations.mjs)
- [autonomy-cron-loop.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-cron-loop.mjs)
- [README.md](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/README.md)

---

## 3. Domain Model mục tiêu

### 3.1. Các ranh giới nguồn sự thật

| Domain               | Nguồn sự thật                                                 | Không sở hữu                             |
| -------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| Bot Identity         | Bots system: botId, identity, SOUL, MEMORY, runtime profile   | Department, Position, Project membership |
| Company Organization | Department, Position, reporting line, membership              | Bot's canonical identity/runtime         |
| Workforce            | Bot assignment, availability, workload, lifecycle             | Ticket execution state                   |
| Capability & Policy  | Skill, capability, permission, approval                       | Bot identity và project content          |
| Project OS           | Project, Squad, assignment, deliverable, milestone            | Room topology                            |
| Team Chat            | Room, messages, bot seats, collaboration context              | Department và Position                   |
| Execution Engine     | Tickets, orchestration, worktrees, worker state, watchdog     | Company org chart                        |
| Quality              | Test plans, verification evidence, defects, independent gates | Self-approval by implementing worker     |

### 3.2. Core entities

| Entity                 | Khóa/thuộc tính chính                                                                       | Mục đích                            |
| ---------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------- |
| `CompanyBot`           | `botId`, `status`, `source`, `identityRef`                                                  | Liên kết Bot Identity hiện có       |
| `Department`           | `departmentId`, `code`, `name`, `headBotId`, `parentDepartmentId`, `status`                 | Đơn vị tổ chức                      |
| `Position`             | `positionId`, `departmentId`, `title`, `level`, `charterRef`                                | Chức danh độc lập với Bot           |
| `DepartmentMembership` | `membershipId`, `botId`, `departmentId`, `membershipType`, `status`, `validFrom`, `validTo` | Bot thuộc Department                |
| `PositionAssignment`   | `assignmentId`, `botId`, `positionId`, `assignmentType`, `status`, `validFrom`, `validTo`   | Một Bot có thể giữ nhiều Position   |
| `SkillCatalog`         | `skillId`, `name`, `version`, `description`                                                 | Danh mục kỹ năng                    |
| `BotSkill`             | `botId`, `skillId`, `proficiency`, `evidenceRef`                                            | Skill của Bot                       |
| `Capability`           | `capabilityId`, `action`, `resourceType`, `riskLevel`                                       | Hành động kỹ thuật có thể thực hiện |
| `PermissionGrant`      | `grantId`, `botId/roleRef`, `capabilityId`, `scope`, `grantedBy`, `expiresAt`               | Quyền được cấp                      |
| `ProjectSquad`         | `squadId`, `projectId`, `leadBotId`, `status`                                               | Nhóm dự án                          |
| `SquadMembership`      | `squadId`, `botId`, `assignmentId`, `responsibility`                                        | Vai trò Bot trong Squad             |
| `Approval`             | `approvalId`, `requester`, `action`, `resource`, `decision`, `approver`, `evidence`         | Quyết định duyệt có audit           |
| `AuditEvent`           | `eventId`, `actor`, `action`, `subject`, `before`, `after`, `timestamp`                     | Lịch sử thay đổi                    |
| `PerformanceRecord`    | `botId`, `period`, `metric`, `value`, `evidenceRef`                                         | Đánh giá có bằng chứng              |

### 3.3. Quan hệ chính

```text
Bot Identity 1 --- 0..1 CompanyBot
CompanyBot 1 --- N DepartmentMembership
CompanyBot 1 --- N PositionAssignment
Department 1 --- N DepartmentMembership
Department 1 --- N Position
Position 1 --- N PositionAssignment
CompanyBot N --- N ProjectSquad (qua SquadMembership)
CompanyBot N --- N Capability (qua PermissionGrant / capability evidence)
TeamChatRoom N --- N CompanyBot (qua BotSeat; độc lập với membership)
Project 1 --- N ProjectSquad
ProjectSquad 1 --- N SquadMembership
```

**Ràng buộc nghiệp vụ:**

- Bot chỉ có tối đa một Department Membership primary đang active nếu công ty chọn mô hình home department đơn; secondary memberships có thể cho phép sau.
- Một Bot có thể có nhiều Position Assignment active.
- Position Assignment phải trỏ tới Department phù hợp.
- Một Squad Membership cần tham chiếu Project Assignment hợp lệ.
- Mọi thay đổi quyền phải tạo AuditEvent.

### 3.4. Đề xuất TypeScript interfaces

```ts
type CompanyBot = {
  botId: string
  identityRef: string
  status: 'active' | 'inactive' | 'suspended' | 'retired'
  source: 'native' | 'adopted'
  createdAt: number
  updatedAt: number
}

type Department = {
  departmentId: string
  code: string
  name: string
  description: string
  headBotId: string | null
  parentDepartmentId: string | null
  status: 'active' | 'inactive'
}

type Position = {
  positionId: string
  departmentId: string
  title: string
  level: 'executive' | 'head' | 'lead' | 'specialist'
  responsibilities: string[]
  requiredSkillIds: string[]
  charterRef: string | null
}

type DepartmentMembership = {
  membershipId: string
  botId: string
  departmentId: string
  membershipType: 'primary' | 'secondary'
  status: 'active' | 'inactive'
  validFrom: number
  validTo: number | null
}

type PositionAssignment = {
  assignmentId: string
  botId: string
  positionId: string
  departmentId: string
  assignmentType: 'primary' | 'secondary'
  status: 'active' | 'inactive'
  validFrom: number
  validTo: number | null
}
```

Không nên đặt `departmentId` vừa trong Bot vừa trong PositionAssignment như hai nguồn dữ liệu độc lập mà không kiểm tra consistency. Trong schema có thể lưu để query nhanh, nhưng service phải bảo đảm `departmentId` khớp `Position.departmentId` hoặc mô hình matrix reporting được định nghĩa rõ.

---

## 4. CEO Bot và Captain

| Tiêu chí       | CEO Bot mới                                         | Captain hiện tại                                 |
| -------------- | --------------------------------------------------- | ------------------------------------------------ |
| Identity       | Tạo Bot Identity mới, canonical botId riêng         | Giữ nguyên Identity hiện tại                     |
| Vai trò        | Chief Executive Officer                             | Chief of Staff                                   |
| Accountability | Mục tiêu, kết quả và sức khỏe công ty               | Điều phối thực thi và thông tin liên phòng ban   |
| Quyết định     | Ưu tiên, mục tiêu, phân bổ nguồn lực trong hạn mức  | Lập kế hoạch điều phối, dispatch theo policy     |
| Delegation     | Giao outcome cho Captain/Department Head            | Giao task cho Project Lead/worker theo năng lực  |
| Không được     | Vượt quyền Owner; tự duyệt hành động bị policy chặn | Tự thay đổi chiến lược, ngân sách hoặc cấp quyền |
| Báo cáo        | Owner                                               | CEO; escalates to Owner khi cần                  |

### 4.1. CEO charter — đề xuất

- **Mission:** điều hành một công ty phát triển phần mềm AI, chuyển mục tiêu Owner thành sản phẩm và deliverables có chất lượng.
- **Owns:** company goals, operating priorities, cross-department trade-offs, company-level status and escalation.
- **May:** yêu cầu phân tích, đề xuất roadmap, tạo initiative/project proposal, phân công outcome trong workforce capacity và authority được cấp.
- **Must escalate:** ngân sách/chi phí vượt ngưỡng, thay đổi chiến lược, production destructive actions, external commitments, security exceptions, quyền mới và approval cấp Owner.
- **Must not:** tự cấp quyền, tự sửa policy, bỏ qua QA gate, tự xác nhận deliverable của chính mình hoặc ép dispatch khi dependency/permission unknown.

### 4.2. Captain charter — phần cần bổ sung

- **Load Company Context:** Department Registry, Department Heads, roster, skill/capability, workload và active projects.
- **Routing:** chuyển yêu cầu CEO đến Department phù hợp và tạo handoff có owner, due condition, deliverable.
- **Coordination:** xử lý phụ thuộc liên phòng ban, theo dõi blockers, escalation và cập nhật trạng thái.
- **Execution:** tiếp tục dùng ticket/orchestration/worktree hiện có; không tạo execution engine thứ hai.
- **Reporting:** cung cấp cho CEO báo cáo progress, blockers, risk, resource conflict và verification evidence.

CEO Profile utility hiện tại có thể được giữ tên hoặc đổi tên sau này thành `owner-directive-context`. Không nên gắn nhãn CEO Agent vì dễ gây hiểu nhầm rằng nó đại diện cho Bot Identity CEO.

---

## 5. Skill, Capability, Permission và Governance

| Lớp        | Ý nghĩa                                      | Ví dụ                                                      |
| ---------- | -------------------------------------------- | ---------------------------------------------------------- |
| Skill      | Kiến thức/kỹ năng Bot có                     | TypeScript, React, PostgreSQL, test design                 |
| Capability | Hành động hệ thống có thể thực hiện          | read-repo, edit-file, run-tests, create-pr, deploy-staging |
| Permission | Capability được phép dùng trong scope cụ thể | create-pr trên repo A; deploy staging project B            |
| Authority  | Phạm vi quyết định nghiệp vụ được ủy quyền   | PM được ưu tiên backlog; CTO duyệt design kỹ thuật         |

Skill không tự động tạo Permission. Chức danh không tự động cấp toàn bộ quyền của Position. Position có thể đề xuất default permission profile, nhưng Policy Engine phải tính đến Bot identity, project scope, environment, risk, approval và thời hạn.

### 5.1. Policy decision contract

```ts
type PolicyDecision =
  | { effect: 'allow'; policyId: string; scope: string; obligations?: string[] }
  | { effect: 'deny'; policyId: string; reason: string }
  | { effect: 'approval_required'; policyId: string; approverRole: string; reason: string }
  | { effect: 'unknown'; reason: string }

function authorize(action, actor, resource, context): PolicyDecision
// unknown không được xem là allow; destructive/high-risk action cần approval.
```

### 5.2. Risk tiers đề xuất

| Tier                        | Ví dụ                                                           | Điều kiện                                                |
| --------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| R0 — Read                   | Đọc code, issue, docs                                           | Permission scoped, audit                                 |
| R1 — Reversible write       | Sửa file trong worktree, tạo test                               | Sandbox/worktree, task assignment                        |
| R2 — Shared change          | Push branch, tạo PR, thay đổi config staging                    | Policy allow, verification, audit                        |
| R3 — Production/high impact | Deploy production, migration dữ liệu, secret rotation           | Explicit approval, rollback plan, independent validation |
| R4 — Governance/financial   | Thay đổi policy, cấp quyền rộng, chi phí hoặc cam kết bên ngoài | Owner approval; separation of duties                     |

P0 cần xử lý việc headless spawn đang dùng `--dangerously-skip-permissions`. Không thể chỉ bỏ flag mà không thiết kế thay thế; cần xác định tool permissions, sandboxing, approval flow và tương thích workflow. Không để prompt text trở thành lớp bảo vệ duy nhất.

---

## 6. Project Squad và vòng đời phát triển phần mềm

### 6.1. Phân biệt Department và Squad

| Department                                                 | Project Squad                                          |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| Tổ chức ổn định, quản lý chuyên môn và phát triển năng lực | Nhóm tạm thời được tập hợp để giao một Project outcome |
| Có Department Head và Position catalog                     | Có Project Lead/Squad Lead và membership               |
| Có thể phục vụ nhiều Project                               | Chỉ tồn tại trong phạm vi Project/initiative           |
| Không đại diện room chat                                   | Có thể dùng một hoặc nhiều room để giao tiếp           |

### 6.2. Squad composition

```text
Project: Customer Portal
  Squad Lead / Project Manager
  Product: PM + BA (có thể kiêm nhiệm)
  Architecture: Architect / Tech Lead
  Engineering: Frontend + Backend + Database
  Quality: QA + independent Warden
  DevOps: DevOps / Release
  Research: Scout (on-demand)
```

Không bắt buộc squad phải có đủ tất cả vị trí. Squad composition được xác định theo scope, risk và deliverables. Một Bot có thể tham gia nhiều Squad nhưng Workforce Allocator phải kiểm tra concurrency, workload, skill fit và conflict of interest.

### 6.3. Lifecycle chuẩn

1. **Intake:** Owner/CEO nêu outcome và business constraints.
2. **Discovery:** Product phân tích vấn đề, users, scope, non-goals và acceptance criteria.
3. **Architecture:** Architect/CTO thiết kế hệ thống, API, data model, security và technical decisions.
4. **Planning:** Captain/Project Lead tạo work breakdown, dependencies, owners và deliverables.
5. **Build:** Engineering workers thực thi trong isolated worktrees.
6. **Verification:** Mason/QA test; Warden hoặc reviewer độc lập xác minh theo risk.
7. **Release:** DevOps/Release thực hiện deployment theo approval policy.
8. **Operate:** Support/Maintenance theo dõi incident, feedback và technical debt.
9. **Learn:** Company/Department cập nhật lessons learned dựa trên evidence.

Các stage hiện có trong README của Wakii (`impact`, `mindmap`, `design`, `spec+test`, `build`) có thể trở thành pipeline execution template. Company OS chỉ bổ sung tổ chức, trách nhiệm và governance ở phía trên.

---

## 7. Data storage, migration và API

### 7.1. Storage strategy

- Giữ Team DB và kv cho dữ liệu compatibility hiện tại, config nhỏ hoặc cache.
- Domain quan hệ mới nên có schema rõ ràng, transaction, index và migration versioned. Có thể tiếp tục dùng SQLite trong Team DB nếu phù hợp kiến trúc và lifecycle; cần xác nhận DB ownership và transaction boundaries trước khi chọn.
- Không lưu toàn bộ organization graph trong một JSON blob.
- Không nhân bản SOUL/MEMORY từ Bots system sang Company DB.
- Tạo audit events cho mọi thay đổi Department, membership, assignment, permission và approval.

### 7.2. Bảng dữ liệu đề xuất

| Table                          | Key fields / constraints                                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `company_departments`          | `department_id PK`, `code UNIQUE`, `name`, `head_bot_id`, `parent_department_id`, `status`                        |
| `company_positions`            | `position_id PK`, `department_id FK`, `title`, `level`, `charter_ref`                                             |
| `company_bot_registry`         | `bot_id PK`, `identity_ref UNIQUE`, `source`, `status`                                                            |
| `company_memberships`          | `membership_id PK`, `bot_id FK`, `department_id FK`, `type`, `status`, `valid_from`, `valid_to`                   |
| `company_position_assignments` | `assignment_id PK`, `bot_id FK`, `position_id FK`, `department_id FK`, `type`, `status`, `valid_from`, `valid_to` |
| `company_skill_catalog`        | `skill_id PK`, `name UNIQUE`, `version`, `description`                                                            |
| `company_bot_skills`           | `bot_id FK`, `skill_id FK`, `proficiency`, `evidence_ref`                                                         |
| `company_capabilities`         | `capability_id PK`, `action`, `resource_type`, `risk_tier`                                                        |
| `company_permission_grants`    | `grant_id PK`, `bot_id`, `capability_id`, `scope`, `granted_by`, `expires_at`                                     |
| `company_squads`               | `squad_id PK`, `project_id`, `lead_bot_id`, `status`                                                              |
| `company_squad_members`        | `squad_id FK`, `bot_id FK`, `assignment_id FK`, `responsibility`                                                  |
| `company_approvals`            | `approval_id PK`, `requester`, `action`, `resource`, `decision`, `approver`, `evidence_ref`                       |
| `company_audit_events`         | `event_id PK`, `actor`, `action`, `subject_type`, `subject_id`, `before_json`, `after_json`, `created_at`         |

### 7.3. Service/API boundaries

```text
BotRegistryAdapter
  getBot(botId)
  listBots()
  resolveIdentity(identityRef)

OrganizationService
  createDepartment()
  updateDepartment()
  assignDepartmentHead()
  addMembership()
  endMembership()

PositionService
  createPosition()
  assignPosition()
  endPositionAssignment()
  listBotPositions(botId)

WorkforceService
  getAvailableBots(requirements, projectId)
  evaluateWorkload(botId)
  allocateToSquad(botId, squadId)

PolicyEngine
  authorize(actor, action, resource, context)
  requestApproval()
  recordDecision()

SquadService
  createSquad(projectId)
  addMember()
  removeMember()
  closeSquad()
```

Các service phải là boundary nghiệp vụ. UI, Captain hoặc cron không được ghi trực tiếp vào kv/tables để tự tạo assignment hoặc cấp quyền. Mọi mutation đi qua service để enforce invariant và audit.

### 7.4. Migration từ Company Roster

1. **Inventory:** export tất cả `company.roster.member.*` và skill catalog liên quan; thống kê record lỗi JSON, duplicate name, groupId chưa biết và member chưa map được Bot.
2. **Resolve identity:** map member.id sang botId chính thức qua Bot Registry. Không suy luận botId từ tên. Record chưa map giữ trạng thái unresolved, không tự động active.
3. **Map group:** chuyển groupId sang departmentId qua bảng mapping tường minh; group chưa map được đưa vào review queue.
4. **Map role:** role string cũ không tự động chuyển thành Position nếu chưa có mapping được duyệt.
5. **Backfill:** ghi dữ liệu vào bảng mới, giữ original roster record để rollback.
6. **Compatibility:** dùng dual-read hoặc compatibility adapter trong một khoảng thời gian ngắn; tránh dual-write dài hạn nếu không có consistency protocol.
7. **Verify:** so sánh counts, identity mapping, skill references và department membership.
8. **Cutover:** chuyển reader/writer qua service mới; chỉ xóa key cũ sau retention window và approval.

Không nên dùng tên Bot để ghép identity vì tên có thể đổi hoặc trùng. Migration phải dựa trên canonical botId và có báo cáo mapping chưa giải quyết.

---

## 8. Workforce allocation và lifecycle

### 8.1. Allocation scoring

Allocator không nên chỉ chọn Bot có skill trùng task. Cần đánh giá tối thiểu các yếu tố sau và lưu lý do lựa chọn để Captain/CEO giải thích được:

- **Skill fit:** mức độ đáp ứng kỹ năng bắt buộc và kỹ năng ưu tiên.
- **Capability/permission:** Bot có thể thực thi trong scope task hay không.
- **Availability:** trạng thái active, maintenance, suspended hoặc busy.
- **Workload:** số task đang xử lý, concurrency limit và estimated effort.
- **Project context:** Bot đã có context hoặc membership trong Project chưa.
- **Conflict of interest:** worker không được tự làm independent verifier cho deliverable của mình.
- **Reliability:** lịch sử hoàn thành, quality metrics và policy compliance có bằng chứng.

```text
Candidate eligibility:
  active identity
  AND active company membership
  AND required skills satisfied
  AND required capability granted
  AND permission policy != deny/unknown
  AND workload within limit
  AND no independence conflict

Scoring ranks eligible candidates; it never overrides a failed eligibility check.
```

### 8.2. Bot lifecycle

```text
Proposed -> IdentityLinked -> Onboarded -> Active
     -> Assigned -> Evaluated -> (Active | Development | Suspended)
     -> Offboarded / Retired
```

Lifecycle status không được đồng nhất với Position Assignment. Một Bot có thể vẫn active trong Company nhưng một assignment đã kết thúc. Suspension phải chặn dispatch mới, đồng thời có quy tắc xử lý session đang chạy, credential và project handoff.

---

## 9. Company Intelligence và trách nhiệm của CEO

### 9.1. Goal-to-delivery workflow

```text
Owner outcome
  -> CEO clarifies goals, constraints, priority and success measures
  -> Product creates PRD / acceptance criteria
  -> CTO / Architect reviews technical feasibility
  -> Captain coordinates planning and dependency graph
  -> Department Heads propose capacity and squad composition
  -> Project Squad executes through Wakii Execution Engine
  -> QA / Warden verifies evidence
  -> CEO reviews outcome and reports to Owner
```

CEO không nên trực tiếp biến một câu yêu cầu thành hàng loạt ticket mà bỏ qua Product và Architecture.

- CEO chịu trách nhiệm outcome.
- Product xác định product scope.
- CTO/Architect chịu trách nhiệm technical design.
- Captain điều phối việc thực hiện.

### 9.2. Company reporting

| Báo cáo           | Chỉ số/Thông tin                                                       |
| ----------------- | ---------------------------------------------------------------------- |
| Company health    | Active projects, delivery confidence, blocked outcomes, critical risks |
| Department health | Capacity, workload, unresolved blockers, skill gaps                    |
| Project health    | Milestones, scope, dependencies, risks, deliverable acceptance         |
| Quality health    | Defect escape, regression, verification pass rate, unresolved severity |
| Workforce health  | Availability, concurrency, assignment conflicts, reliability           |
| Governance health | Pending approvals, denied actions, exceptions, policy violations       |

Performance metrics cần có denominator, time window, source và evidence. Không dùng số lượng ticket đóng đơn lẻ để xếp hạng Bot vì có thể khuyến khích chia nhỏ ticket hoặc chọn việc dễ.

---

## 10. Implementation Plan

Thứ tự triển khai đề xuất: Stabilize trust/runtime trước; sau đó Workforce Foundation; tiếp theo governance, project organization, company intelligence và autonomy. Không triển khai CEO autonomy sâu trước khi policy và audit hoạt động.

### 10.1. Roadmap theo phase

| Phase                            | Scope                                                                                     | Deliverables                                                                             | Exit criteria                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| P0 — Runtime safety              | Permission hardening; dependency safety; dispatch audit                                   | Policy seam, safe dependency result, execution audit                                     | Không dispatch khi permission/dependency bắt buộc là unknown; quyền được enforce ngoài prompt         |
| P1 — Workforce Foundation        | Bot registry adapter, departments, positions, membership, multi-role                      | Schema, services, bootstrap CEO/Captain, migration                                       | Một Bot link đúng identity, thuộc Department, giữ nhiều Position; migration có rollback               |
| P2 — Governance                  | Skill/capability/permission/approval                                                      | Policy Engine, approval workflow, audit                                                  | Mỗi dispatch/action được authorize theo actor/resource/scope                                          |
| P3 — Project Organization        | Project/Squad membership, allocation                                                      | Squad Service, allocator, capacity model                                                 | Captain lập Squad từ Bot hiện có; không tạo duplicate identity                                        |
| P4 — Company Intelligence        | CEO decision, reporting, goal-to-PRD-plan                                                 | CEO charter, workflows, company reports                                                  | Owner goal tạo ra plan có outcome, owner, dependency, acceptance criteria                             |
| P5 — Performance & Autonomy      | Evaluation, memory, learning, replanning                                                  | Evidence-based metrics, memory boundaries, autonomy policies                             | Công ty tối ưu trong policy; mọi quyết định có traceability và escalation                             |
| Cross-cutting — Token Efficiency | Usage observability, context management, shared knowledge, model routing, budget controls | Token/cost telemetry, context builder, knowledge artifacts, model policy, budget manager | Giảm cost trên mỗi deliverable được nghiệm thu mà không làm giảm chất lượng, safety hoặc independence |

### 10.2. Work packages

| ID     | Work package                                                              | Priority      | Dependencies           |
| ------ | ------------------------------------------------------------------------- | ------------- | ---------------------- |
| BO-001 | Inventory runtime permission paths and remove implicit blanket trust      | P0            | None                   |
| BO-002 | Define dependency result contract: known / unknown / not_required         | P0            | None                   |
| BO-003 | Add dispatch authorization and audit seam                                 | P0            | BO-001, BO-002         |
| BO-004 | Bot Registry adapter and canonical botId mapping                          | P1            | P0                     |
| BO-005 | Department and Position Registry                                          | P1            | BO-004                 |
| BO-006 | Membership and multi-role assignment service                              | P1            | BO-005                 |
| BO-007 | Roster migration + compatibility adapter                                  | P1            | BO-004 to BO-006       |
| BO-008 | CEO Bot identity/bootstrap and charter                                    | P1            | BO-004, BO-003         |
| BO-009 | Captain Company Context and routing                                       | P1            | BO-005, BO-006         |
| BO-010 | Skill/Capability/Permission Registry                                      | P2            | BO-004                 |
| BO-011 | Policy Engine and approval workflow                                       | P2            | BO-010, BO-003         |
| BO-012 | Project Squad and membership                                              | P3            | BO-006                 |
| BO-013 | Workforce allocator and capacity model                                    | P3            | BO-010, BO-012         |
| BO-014 | CEO goal-to-delivery workflow and company reporting                       | P4            | BO-008, BO-009, BO-012 |
| BO-015 | Performance, company memory and learning loop                             | P5            | P1–P4                  |
| BO-016 | Token usage and cost observability by model/Bot/project/ticket            | Cross-cutting | Execution telemetry    |
| BO-017 | Context Manager: typed context packs, retrieval, freshness and provenance | Cross-cutting | BO-004, BO-009         |
| BO-018 | Shared Project Knowledge and reusable evidence artifacts                  | Cross-cutting | BO-017, Project model  |
| BO-019 | Model Router with task complexity, quality and fallback policy            | Cross-cutting | BO-016                 |
| BO-020 | Token/cost budgets, alerts, retry and loop controls                       | Cross-cutting | BO-016, BO-003         |
| BO-021 | Prompt/tool-output minimization and context deduplication                 | Cross-cutting | BO-016, BO-017         |
| BO-022 | Quality-adjusted efficiency evaluation and regression gates               | Cross-cutting | BO-015–021             |

### 10.3. Slice triển khai đầu tiên

Slice 1 nên giới hạn vào Workforce Foundation, không làm dashboard phức tạp.

Deliverable tối thiểu:

- Canonical Bot Registry adapter; mọi member phải map botId hoặc mang trạng thái unresolved.
- Department Registry với bộ Department khởi tạo.
- Position Registry tách biệt khỏi Bot Identity.
- Department Membership và Position Assignment hỗ trợ nhiều role.
- CEO Bot Identity mới; Captain giữ nguyên identity và được liên kết với Executive Office.
- Migration từ roster cũ có dry-run report, backup, rollback và kiểm tra count.
- API/service layer duy nhất cho mutations; audit các thao tác tổ chức.
- Unit, integration và migration tests.

**Definition of Done:** UI/API có thể liệt kê Department, xem Bots trong từng Department, hiển thị nhiều Position cho một Bot, điều chuyển membership, kết thúc assignment, xem lịch sử và chứng minh Bot Identity không đổi qua các thao tác này.

---

## 11. Test strategy và acceptance criteria

| Test                                 | Expected result                                                            |
| ------------------------------------ | -------------------------------------------------------------------------- |
| Bot giữ 2 Position                   | Có 2 assignment riêng; chỉ 1 primary nếu policy yêu cầu; không tạo Bot mới |
| Bot đổi Department                   | Identity giữ nguyên; membership cũ đóng hiệu lực; membership mới có audit  |
| Bot chưa map botId                   | Không được coi là workforce active hoặc dispatch candidate                 |
| Bot suspended                        | Không nhận dispatch mới; session đang chạy theo policy xử lý               |
| Skill có nhưng permission thiếu      | Policy deny/approval_required; không dispatch                              |
| Permission scope không khớp          | Bị từ chối                                                                 |
| Dependency required unknown          | Không claim/dispatch                                                       |
| Gỡ Bot Seat                          | Không xóa Company membership hoặc Bot Identity                             |
| Bot tham gia nhiều Squad             | Được phép nếu workload/capacity và scope hợp lệ                            |
| Worker tự review deliverable         | Bị independence policy chặn hoặc yêu cầu verifier khác                     |
| Migration rollback                   | Có thể khôi phục dữ liệu roster cũ và trạng thái trước cutover             |
| CEO yêu cầu hành động vượt authority | Tạo approval request; không thực thi trước approval                        |

### 11.1. Test layers

- **Unit:** validators, assignment invariants, policy decision, workload eligibility.
- **Integration:** Company OS ↔ Bots adapter ↔ Team DB ↔ Team Chat/Ticket adapters.
- **Migration:** dry-run, malformed records, unresolved bot mapping, rollback.
- **Security:** privilege escalation, scope confusion, expired grants, unauthorized dispatch.
- **End-to-end:** Owner → CEO → Captain → Department → Squad → Worker → QA/Warden → deliverable.

---

## 12. Những quyết định kỹ thuật còn cần xác minh

Các nội dung sau không nên tự giả định trong implementation. Cần xác minh trực tiếp trong full repository và runtime trước khi chốt thiết kế vật lý:

1. Canonical Bot Registry API và schema hiện tại của Bots system; xác định cách list/get/status/identityRef và lifecycle.
2. Team DB ownership, migration framework, transaction helpers và backup/restore contract.
3. Skill catalog implementation thực tế, versioning và nguồn khai báo skills.
4. Permission model của agent runtime/CLI và khả năng giới hạn tool, filesystem, network, shell, credentials.
5. Approval workflow hiện có: ai duyệt, approval lưu ở đâu, có expiry/revocation và audit hay không.
6. Project/Ticket model hiện tại và quan hệ giữa Team Chat room, issue tracker, local ticket DB.
7. Mason/Warden/Smith/Weaver/Forge/Scout là Bot Identity, agent definition hay kit role trong từng execution path.
8. Test coverage hiện tại cho roster, bot-seat, cron dependency và headless spawn.

Do chưa chạy test suite và chưa kiểm tra toàn bộ repository, các đề xuất schema/API trong tài liệu là target design, không phải khẳng định về cấu trúc code đã tồn tại.

---

## 13. Kết luận và khuyến nghị

Wakii có lợi thế là đã có Execution Engine và workflow multi-agent tương đối rõ. Khoảng trống chính là Company Domain: identity mapping, Department, Position, multi-role assignment, permission governance và project workforce allocation.

Kiến trúc nên bổ sung Company OS như lớp quản trị phía trên, không thay thế Captain, Team Chat, Ticket DB, worktree và worker orchestration.

**Thứ tự đúng:**

`P0 Runtime Safety → P1 Workforce Foundation → P2 Governance → P3 Project Squads → P4 CEO Intelligence → P5 Performance & Autonomy`

Không nên bắt đầu bằng việc tạo hàng chục Bot hoặc giao toàn quyền cho CEO. Bắt đầu bằng một Bot Identity canonical, một Department membership có audit và nhiều Position Assignment có kiểm soát.

**Quyết định cuối cùng:**

- CEO là một Bot mới.
- Captain giữ nguyên Identity và trở thành Chief of Staff.
- Department là đơn vị tổ chức.
- Hybrid Workforce là mô hình nhân sự.
- Project Squad là đơn vị delivery.
- Wakii Execution Engine tiếp tục là nơi thực thi.

---

## Phụ lục A — Nguồn code đã đối chiếu

- [README.md](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/README.md)
- [src/main/team-chat/company-roster.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/company-roster.ts)
- [src/shared/company/company-roster-types.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/shared/company/company-roster-types.ts)
- [src/main/team-chat/bot-seat-map.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/bot-seat-map.ts)
- [src/main/team-chat/team-chat-worker-cron.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/team-chat-worker-cron.ts)
- [src/main/team-chat/lib/autonomy-ceo-profile.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-ceo-profile.mjs)
- [src/main/team-chat/lib/autonomy-relations.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-relations.mjs)
- [src/main/team-chat/lib/autonomy-cron-loop.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/autonomy-cron-loop.mjs)

**Document status:** Architecture proposal / implementation planning. No source files or GitHub branches were modified by producing this document.

---

# PHẦN MỞ RỘNG — DEEP TECHNICAL REVIEW & IMPLEMENTATION DESIGN

> Phần này mở rộng tài liệu ban đầu sau khi kiểm tra thêm các module `company-roster-bots`, `company-skill-catalog`, `team-chat-roster-seed`, `team-db-schema`, `team-db` và các agent charter. Các nhận định mới được đánh dấu rõ giữa **Observed** (đã thấy trong source) và **Recommendation** (đề xuất).

## 14. Cập nhật quan trọng từ source review sâu hơn

### 14.1. Company Roster đã có quy trình tuyển và adopt Bot

**Observed — `src/main/bots/company-roster-bots.ts`:**

Wakii đã có hai luồng:

- `ensureRosterBots()`: đọc Company Roster, kiểm tra Bot đã tồn tại theo ID import hoặc tên, nếu chưa có thì gọi `BotController.create()`.
- `importExistingBotsIntoRoster()`: đưa các Bot có sẵn vào Company Roster với ID theo convention `roster-import-<botId>`.

Comment trong source xác định rõ nguyên tắc: Bot đã tồn tại phải được adopt, không tạo lại; thay đổi assignment member → group chỉ tác động roster, không thay Bot Identity.

Điều này thay đổi cách nhìn về P1:

- Không cần xây một chức năng “hire bot” hoàn toàn mới.
- Cần chuẩn hóa và sửa độ bền của liên kết `RosterMember ↔ Bot Identity`.
- Cần chuyển Company Roster từ catalog/hiring pool thành Workforce Registry có canonical identity reference.

### 14.2. Phát hiện quan trọng: liên kết Bot mới được tạo vẫn dựa nhiều vào tên

Trong `ensureRosterBots()`:

1. Module tạo tập hợp tên Bot hiện có (`held`), chuẩn hóa lowercase.
2. Nó kiểm tra `member.id` theo pattern `roster-import-<botId>`.
3. Nếu không match ID import, nó fallback sang kiểm tra tên Bot.
4. Nếu không thấy tên, gọi `bots.create({ name, seed: { purpose: member.role } })`.
5. Kết quả ghi vào `created` bằng tên member; đoạn code quan sát được không ghi `bot.id` mới ngược lại vào roster member.

Trong `importExistingBotsIntoRoster()`, member mới cho Bot hiện có dùng `id: roster-import-${bot.id}`. Đây là cách giữ association qua rename cho nhóm Bot được import theo luồng này.

**Rủi ro cần xử lý:**

- Với Bot mới được tạo từ roster member có ID bình thường, association lâu dài vẫn có thể phụ thuộc name matching.
- Nếu Bot được rename, member có thể không còn match tên cũ ở lần ensure tiếp theo; cần xác minh các luồng gọi và side effects trước khi kết luận duplicate sẽ xảy ra trong mọi trường hợp.
- Nếu có hai thực thể cùng tên hoặc đổi tên đồng thời, tên không phải khóa định danh an toàn.
- `RosterBotsResult` hiện trả danh sách tên `created/adopted`, không trả mapping `memberId → botId`.

**Recommendation — P1 ưu tiên cao:**

Bổ sung một trường canonical, ví dụ `botId: string | null`, vào Company Roster member hoặc chuyển sang `CompanyBot` link table:

```ts
type CompanyRosterMemberV2 = {
  id: string // stable roster member id
  botId: string | null // canonical Bot Identity ID
  name: string // display name; được phép rename
  role: string // legacy role label, không phải permission
  skillIds: string[]
  groupId: string | null // legacy assignment
}
```

Quy tắc:

- `botId` là association chính; tên chỉ là display label.
- Bot được tạo thành công thì lưu `botId` ngay trong transaction/service flow phù hợp.
- Bot được rename không làm mất membership.
- Bot bị xóa/retire không được tự động xóa roster member; phải chuyển trạng thái association thành `missing`, `retired` hoặc `unlinked`.
- Nếu `botId` không resolve được từ Bots system, đánh dấu `unresolved`; không tự tạo Bot mới trước khi reconciliation.
- Mọi thao tác create/adopt/link phải idempotent.

Không nên dùng `roster-import-<botId>` làm mô hình identity lâu dài. Có thể giữ convention này làm migration compatibility, nhưng không nên buộc business logic phụ thuộc vào cách encode ID trong string.

### 14.3. Role và Skill hiện chưa đồng nghĩa với Position và Skill Evidence

**Observed:**

- `ensureRosterBots()` truyền `member.role` vào `seed.purpose`.
- Code được xem không chuyển `member.role` thành Position Assignment.
- `member.skillIds` không được truyền vào `BotController.create()` trong đoạn code này.
- Roster type giữ `role: string` và `skillIds: string[]`.

Điều này có nghĩa role/skill hiện tại chủ yếu là metadata mô tả member trong roster, không chứng minh Bot đã được cấp một Position có charter hay đã xác thực kỹ năng.

**Recommendation:**

Tách migration thành ba thao tác có thể audit:

1. `RosterMember.role` → legacy role label; chỉ map sang Position khi có bảng mapping được Owner duyệt.
2. `RosterMember.skillIds` → BotSkill claim; cần xác minh skill ID có tồn tại trong catalog và có evidence/provenance.
3. Position Assignment → quyền trách nhiệm; không tự sinh Permission Grant.

Ví dụ:

```text
Legacy role = "backend"
        |
        +--> Candidate Position: Backend Engineer
                 |
                 +--> Owner/authorized admin approves assignment

Legacy skillIds = ["typescript", "postgresql"]
        |
        +--> Validate catalog IDs
                 |
                 +--> BotSkill claims (source=legacy-roster, confidence=unverified)
```

Không nâng skill claim cũ thành “verified” nếu chưa có test/evidence.

### 14.4. Company Skill Catalog là toggle catalog, không phải whitelist

**Observed — `src/main/team-chat/company-skill-catalog.ts`:**

- Dữ liệu lưu trong Team DB kv với key `company.skill.<name>`.
- Entry có `enabled` và `source` (`bundled` hoặc `installed`).
- Entry không tồn tại được coi là **ALLOWED** để không phá behavior seed hiện tại.
- Entry `enabled: false` thì chặn Skill.
- Module còn kiểm tra Skill tồn tại trong các provider roots; nếu canonical root chưa có thì behavior cho phép; nếu check filesystem ném lỗi thì catch và trả `true`.

**Kết luận:** đây là lớp quản lý/tắt Skill theo tên và giữ backward compatibility, không phải policy allowlist an toàn. Nó cũng không chứng minh một Bot có Skill nào hoặc có quyền thực hiện action nào.

**Recommendation:**

- Giữ `CompanySkillCatalog` làm nguồn quản lý trạng thái Skill được phép discover/use.
- Bổ sung `BotSkill` để ghi nhận Skill nào gắn với Bot, nguồn khai báo và evidence.
- Bổ sung `CapabilityRegistry` và `PermissionGrant` riêng.
- Với action rủi ro, không được suy ra quyền từ `skillCatalogAllows()`.
- Policy Engine phải deny khi không xác định được permission, kể cả Skill catalog vẫn cho phép skill.

### 14.5. Team Chat roster seed và Company Roster là hai roster khác domain

**Observed — `src/main/team-chat/team-chat-roster-seed.ts`:**

Roster mặc định của Team Chat có 7 seat/agent:

- Captain
- Smith — Backend / systems implementation
- Weaver — Frontend implementation
- Forge — DevOps, CI/CD, packaging, release engineering
- Mason — Tests first, characterization tests, fixtures, acceptance gates
- Scout — Research
- Warden — Review and verification, independent gate

File mô tả `id` trong seed là SeatId ổn định và roster được mirror ra `roster.json` để Team Chat startup đọc.

**Recommendation:**

Không nhập nguyên Team Chat roster thành Company Workforce mà không qua identity resolution. Cần phân biệt:

- `TeamChatRosterMember`: ai xuất hiện trong Team Chat và seat nào.
- `CompanyBot`: Bot Identity nào được công ty quản lý.
- `DepartmentMembership`: Bot thuộc Department nào.
- `PositionAssignment`: Bot giữ chức danh nào.

Một Bot có thể có Company Membership mà không cần seat ở mọi room. Một room có thể có seat cho Bot external/guest mà không phải Company employee.

### 14.6. Team DB hiện là SQLite WAL với migration versioned

**Observed — `src/main/team-chat/lib/team-db.mjs` và `team-db-schema.mjs`:**

- Team DB được mô tả là SQLite WAL, nguồn sự thật duy nhất cho Team Chat data sau cutover DB-only.
- Mỗi process có connection riêng.
- Có `busy_timeout=5000`, `journal_mode=WAL`, `foreign_keys=ON`.
- Schema migration chạy theo `schema_migrations`, mỗi migration được bọc `BEGIN/COMMIT`, lỗi thì `ROLLBACK`.
- Schema hiện có các bảng `rooms`, `messages`, `workers`, `events`, `ledger`, `commands`, `kv`, `tickets` và các migration mở rộng.

**Điều chỉnh đề xuất storage:**

Không nên khẳng định phải dựng database khác. Có hai lựa chọn cần benchmark:

**Option A — Company tables trong Team DB hiện tại**

Ưu điểm:

- Ít hệ thống mới.
- Có sẵn migration mechanism, WAL, foreign keys.
- Dễ join dữ liệu liên quan tới Team Chat/Ticket khi thật sự cần.

Nhược điểm:

- Team DB đang mang trách nhiệm Team Chat + execution state; Company OS có thể làm DB phình thành shared database cho quá nhiều domain.
- Có nguy cơ coupling Company Organization vào lifecycle của Team Chat.
- Cần kiểm soát transaction và write contention giữa các process.

**Option B — Company DB riêng**

Ưu điểm:

- Boundary và lifecycle rõ.
- Dễ tách backup, retention, migration và ownership.
- Giảm coupling với Team Chat.

Nhược điểm:

- Cần thêm connection, migration, backup, consistency và cross-DB integration.
- Không thể dùng transaction SQLite đơn giản để atomic update giữa Company DB và Team DB.

**Khuyến nghị tạm thời:**

Dùng Team DB cho P1 nếu Company OS là module nội bộ của Team Chat và workload nhỏ, nhưng đặt service boundary và repository interface để có thể tách DB về sau. Trước khi chốt, cần kiểm tra toàn bộ nơi gọi `initTeamDb`, lifecycle process và backup strategy. Không ghi trực tiếp Company domain vào `kv` mãi mãi; dùng relational tables cho membership/assignment/approval.

---

## 15. Phân tích sâu Captain: hiện trạng và chuyển đổi sang Chief of Staff

### 15.1. Captain hiện tại không phải coding agent thông thường

**Observed — `.claude/agents/captain.md`:**

Frontmatter mô tả Captain là agent điều phối thường trực HQ room, nhận lệnh Owner, điều phối worker bots qua federation, verify DoD và viết digest. Description nhấn mạnh Captain là “vai trình chuyển”, thuần điều phối, không code repo dự án.

Charter hiện có những nguyên tắc đáng giữ:

- Nhận lệnh từ Owner qua HQ/project room.
- Đọc Team Charter trước khi hành động.
- Chuyển việc cho worker đúng chuyên môn.
- Việc lớn phải có plan, scope và evidence.
- Phân biệt quyết định nhỏ với quyết định lớn cần Owner.
- Worker báo DONE không đồng nghĩa công việc đã hoàn tất.
- Reviewer phải khác người viết.
- Warden là independent verify gate.
- Captain không tự merge.
- Khi autonomy được bật, Captain có thể tự quyết một số gate trong ticket nhưng vẫn phải dừng ở scope, tiền hoặc các tình huống cần escalation.
- Có rule dispatch song song khi không có dependency và không đụng cùng vùng file.

Đây là nền tảng tốt cho Chief of Staff.

### 15.2. Những gì cần giữ nguyên

| Captain capability hiện tại   | Sau khi thành Chief of Staff                                  |
| ----------------------------- | ------------------------------------------------------------- |
| Nhận chỉ thị Owner            | Nhận chỉ thị từ CEO; Owner vẫn có quyền override              |
| Ghi ledger và dispatch        | Tiếp tục ghi decision/dispatch ledger                         |
| Điều phối worker              | Điều phối Department Head và Project Squad                    |
| Verify DoD                    | Kiểm tra evidence, nhưng không thay vai trò QA/Warden độc lập |
| Escalate scope/tiền/kiến trúc | Escalate cross-department trade-off và authority vượt hạn mức |
| Theo dõi concurrency          | Theo dõi capacity toàn công ty, không chỉ room                |
| Digest                        | Company operating report gửi CEO                              |

### 15.3. Những gì phải thay đổi

Captain hiện được thiết kế quanh HQ room và ticket execution. Chief of Staff cần một context cấp công ty có cấu trúc:

```ts
type CompanyContext = {
  departments: DepartmentSummary[]
  positions: PositionSummary[]
  workforce: WorkforceSummary[]
  activeProjects: ProjectSummary[]
  activeSquads: SquadSummary[]
  openRisks: RiskSummary[]
  pendingApprovals: ApprovalSummary[]
  capacity: CapacitySummary[]
  policyVersion: string
}
```

Captain không nên tải toàn bộ SOUL/MEMORY của mọi Bot vào prompt. Chỉ nạp summary cần thiết và link tới nguồn gốc. Khi cần chi tiết, gọi service/adapter để đọc theo nhu cầu.

### 15.4. Ranh giới giữa CEO, Chief of Staff và Department Head

| Quyết định            | CEO                                 | Chief of Staff        | Department Head                |
| --------------------- | ----------------------------------- | --------------------- | ------------------------------ |
| Company goals         | Accountable / đề xuất Owner         | Chuẩn bị, theo dõi    | Đóng góp chuyên môn            |
| Company priorities    | Quyết định trong authority          | Điều phối và ghi nhận | Đề xuất capacity/impact        |
| Department standards  | Phê duyệt cấp công ty               | Theo dõi consistency  | Sở hữu tiêu chuẩn chuyên môn   |
| Project assignment    | Chấp thuận outcome/priority         | Điều phối allocation  | Đề xuất người và phương án     |
| Technical design      | Không tự thay CTO                   | Điều phối review      | CTO/Architect quyết chuyên môn |
| QA acceptance         | Không tự override gate              | Theo dõi gate         | QA/Warden xác minh             |
| Production deployment | Theo policy/approval                | Điều phối release     | DevOps thực hiện               |
| Permission grant      | Theo authority; Owner cho quyền cao | Không tự cấp quyền    | Không tự cấp quyền rộng        |

### 15.5. Rủi ro lớn: có hai cách hiểu về approval/autonomy

Trong Captain charter có các cổng Owner duyệt theo stage ở workflow chuẩn; phần autonomy sau đó cho phép Captain tự quyết một số gate trong phạm vi ticket khi Owner bật autonomy. Trong `team-chat-worker-cron.ts`, prompt headless có câu ticket đã tự động được duyệt, không cần hỏi.

Các hành vi này có thể thuộc các execution mode khác nhau, nhưng cần một **canonical policy**. Không để mỗi prompt tự định nghĩa approval.

Đề xuất:

```text
ExecutionMode:
  MANUAL
  SUPERVISED
  AUTONOMOUS_WITHIN_POLICY

ApprovalScope:
  stage
  ticket
  project
  department
  company

ApprovalDecision:
  pending | approved | rejected | expired | revoked
```

Approval phải có:

- actor/approver
- object/scope được duyệt
- action/stage được duyệt
- policy version
- thời điểm tạo và hết hạn
- evidence/context được duyệt
- revocation status

Một approval cho ticket A không được hiểu là approval cho mọi ticket trong project. Một Owner approve stage Design không có nghĩa approve Production deploy.

---

## 16. Thiết kế kiến trúc runtime đề xuất

### 16.1. Company OS không phải một Agent lớn

Không nên xây Company OS thành một prompt khổng lồ cho CEO. Nó cần các domain services deterministic, sau đó CEO/Captain dùng các service này qua tool/API.

```text
                 OWNER
                   |
                   v
             CEO BOT (Agent)
                   |
          Company Decision API
                   |
       +-----------+-----------+
       |           |           |
       v           v           v
 Organization   Workforce   Governance
 Service        Service     / Policy Engine
       |           |           |
       +-----------+-----------+
                   |
             Project Service
                   |
            Squad Allocator
                   |
              Captain Bot
                   |
            Execution Adapter
                   |
      Existing Ticket / Cron / Worker
                   |
          Worktree + CLI Runtime
                   |
          QA / Reviewer / Warden
                   |
             Evidence Store
```

**Nguyên tắc:** Agent đề xuất và gọi hành động; service kiểm tra invariant, policy và authorization. Không để LLM tự xác nhận một action được phép chỉ vì prompt nói như vậy.

### 16.2. Các boundary nên tạo

| Boundary              | Trách nhiệm                                         | Không nên làm                        |
| --------------------- | --------------------------------------------------- | ------------------------------------ |
| `BotRegistryAdapter`  | Resolve canonical botId, status, identity reference | Copy SOUL/MEMORY                     |
| `OrganizationService` | Department, Position, membership, reporting         | Spawn Bot hoặc dispatch ticket       |
| `WorkforceService`    | Assignment, workload, availability, lifecycle       | Quyết định quyền bảo mật             |
| `SkillService`        | Catalog, BotSkill, evidence                         | Tự cấp filesystem/shell access       |
| `PolicyEngine`        | Evaluate action/scope/risk/approval                 | Tin prompt hoặc role string          |
| `ApprovalService`     | Create/approve/reject/expire/revoke                 | Tự thực thi action được duyệt        |
| `ProjectService`      | Project, milestones, outcomes                       | Thay thế issue tracker nếu không cần |
| `SquadService`        | Squad membership và project role                    | Tạo Bot Identity mới                 |
| `Allocator`           | Chọn candidate đủ điều kiện, giải thích ranking     | Override permission denial           |
| `ExecutionAdapter`    | Chuyển task sang Ticket/worker engine               | Tự tạo một execution engine thứ hai  |
| `EvidenceService`     | Lưu test/report/verification references             | Cho worker tự đánh giá mình          |

### 16.3. Dispatch flow có authorization

```text
1. CEO/Captain requests dispatch
2. Resolve actor Bot Identity
3. Resolve Company Membership + Position + Project/Squad assignment
4. Validate task requirements and dependency state
5. Workforce eligibility check
6. PolicyEngine.authorize(actor, action, resource, context)
7. If deny/unknown -> stop
8. If approval_required -> create approval request; stop pending decision
9. If allow -> create dispatch intent + audit record
10. ExecutionAdapter claims ticket atomically
11. Spawn worker in scoped workspace/environment
12. Worker returns artifact + evidence
13. Independent Reviewer/Warden verifies
14. Close task only after acceptance policy passes
15. Record performance and audit events
```

Cần phân biệt `authorization` và `claim`: authorization xác định được phép làm; claim nguyên tử ngăn hai runner cùng nhận một task. Cả hai đều cần, không thay thế nhau.

### 16.4. Dispatch Intent — đề xuất entity

```ts
type DispatchIntent = {
  id: string
  actorBotId: string
  targetBotId: string
  projectId: string | null
  squadId: string | null
  ticketId: string
  action: string
  resourceScope: string[]
  policyVersion: string
  dependencySnapshot: {
    state: 'known' | 'unknown' | 'not_required'
    blockers: string[]
    checkedAt: number
  }
  approvalId: string | null
  status:
    | 'proposed'
    | 'authorized'
    | 'claimed'
    | 'running'
    | 'completed'
    | 'denied'
    | 'expired'
    | 'failed'
  createdAt: number
}
```

Dispatch intent giúp trace từ CEO request đến Bot thực thi, bao gồm policy decision và evidence.

---

## 17. Permission hardening: phân tích và thiết kế P0

### 17.1. Vì sao prompt không đủ

Prompt như “chỉ sửa repo này”, “không đụng production”, “ticket đã được duyệt” chỉ là hướng dẫn cho agent. Nếu process có shell/file/network credentials rộng, prompt không phải security boundary.

Việc `team-chat-worker-cron.ts` gọi headless CLI với `--dangerously-skip-permissions` có nghĩa cần điều tra rõ runtime có lớp sandbox/tool restriction nào khác hay không. Chỉ từ flag này chưa thể kết luận toàn bộ hệ thống không có bất kỳ biện pháp bảo vệ nào; nhưng không được xem prompt là đủ để thay thế permission enforcement.

### 17.2. Permission model cần scope nhiều chiều

```ts
type PermissionScope = {
  botId: string
  capabilityId: string
  projectId?: string
  repository?: string
  branchPattern?: string
  environment?: 'local' | 'test' | 'staging' | 'production'
  pathPrefixes?: string[]
  expiresAt?: number
}

type PermissionGrant = {
  id: string
  scope: PermissionScope
  grantedBy: string
  reason: string
  policyVersion: string
  status: 'active' | 'revoked' | 'expired'
}
```

Không cấp kiểu `botId=forge, capability=deploy` không giới hạn scope. Cần xác định project, environment, repo, branch, path và thời hạn.

### 17.3. Ví dụ policy

| Action                   | Scope                            | Policy mặc định                     |
| ------------------------ | -------------------------------- | ----------------------------------- |
| Read source              | assigned repository              | Allow nếu task được assign          |
| Edit files               | isolated worktree, assigned repo | Allow R1                            |
| Run unit tests           | isolated worktree                | Allow                               |
| Install dependency       | isolated environment             | Approval hoặc allowlist             |
| Push branch              | branch thuộc ticket              | Allow nếu policy pass               |
| Create PR                | assigned repository              | Allow sau verification              |
| Merge PR                 | protected branch                 | Owner/authorized approver           |
| Deploy staging           | staging project                  | Approval theo project policy        |
| Deploy production        | production                       | Explicit approval                   |
| Read secrets             | named secret scope               | Deny by default                     |
| Change permission grants | company scope                    | Owner approval                      |
| Modify policy engine     | protected source                 | Owner approval + independent review |

### 17.4. P0 acceptance tests bảo mật

- Bot không thể đọc path ngoài workspace được cấp.
- Bot không thể dùng credential ngoài scope project.
- Bot không thể push branch protected.
- Bot không thể deploy production khi chưa có approval hợp lệ.
- Permission hết hạn/revoked có hiệu lực ở dispatch tiếp theo.
- Policy Engine lỗi hoặc không truy vấn được phải trả `unknown`, không mặc định allow.
- Tool call được audit actor, target, scope và kết quả.
- Một Bot không thể tự grant permission cho chính nó.
- Department Head không thể tự nâng authority vượt charter.
- Headless cron và interactive worker cùng đi qua policy enforcement seam.

---

## 18. Dependency & ticket semantics: không thay đổi behavior cũ một cách mù quáng

### 18.1. Hiện trạng

`team-db-schema.mjs` đã có bảng `tickets`, trạng thái ticket có CHECK constraint và cột `depends_on` được thêm ở migration sau. Comment mô tả `depends_on` là TEXT comma-separated identifiers; khi tất cả tiền nhiệm done, ticket có thể chuyển từ blocked sang planning theo logic ở router.

`autonomy-relations.mjs` bổ sung đọc Linear relation `blockedBy`, cache TTL 5 phút. File ghi rõ reader fail-open: nếu CLI/GraphQL/parse lỗi thì trả DAG rỗng vì DAG hiện là optimization, không phải safety barrier.

`autonomy-cron-loop.mjs` bắt lỗi `readBlockedBy`, log và tiếp tục `decideTick` với `blockedBy = {}` để loop không chết.

### 18.2. Tại sao Company OS cần contract mới

DAG hiện tại có thể được dùng để tối ưu dispatch và giảm claim ticket bị block. Nhưng Company OS cần phân biệt:

- Không có dependency.
- Đã đọc và biết dependency.
- Không đọc được dependency.
- Có blocker đang active.

Không thể gộp “không đọc được” với “không có blocker”.

### 18.3. Dependency result đề xuất

```ts
type DependencyResult =
  | { state: 'not_required'; blockers: [] }
  | { state: 'known'; blockers: string[]; checkedAt: number }
  | { state: 'unknown'; reason: string; checkedAt: number }
```

Decision rule:

- `not_required`: có thể tiếp tục nếu các điều kiện khác pass.
- `known` với blockers rỗng: có thể tiếp tục.
- `known` với blocker active: không dispatch.
- `unknown`: không dispatch nếu dependency là requirement của task/stage.
- Task loại không cần DAG có thể khai báo `not_required`, không dùng `unknown` làm mặc định.

### 18.4. Tránh thay đổi cron ngoài ý muốn

Không nên đổi mọi autonomy room hiện tại sang fail-closed nếu điều đó làm dừng các workflow vốn được thiết kế fail-open. Thay vào đó:

1. Giữ semantics hiện tại cho legacy autonomy mode nếu cần.
2. Tạo strict dependency policy cho Company-managed dispatch.
3. Gắn execution mode và policy version vào DispatchIntent.
4. Chuyển từng room/project sang strict mode sau khi test và quan sát.

---

## 19. Data model refinement — các vấn đề cần quyết trước khi code

### 19.1. Có nên dùng `CompanyBot` làm bảng riêng?

Có hai phương án:

**A. CompanyBot là link table**

- `botId` FK logic tới Bots system.
- Chứa `companyStatus`, `onboardedAt`, `offboardedAt`, `source`.
- Không copy identity fields như SOUL/MEMORY.

**B. Dùng Bot Identity trực tiếp và membership là đủ**

- Không cần bảng CompanyBot nếu Bot system đã có canonical status/identity.
- CompanyMembership trỏ trực tiếp botId.
- Chỉ tạo company-specific lifecycle record nếu thật sự cần.

Khuyến nghị: bắt đầu với link table mỏng nếu Company cần trạng thái tuyển dụng/onboarding/offboarding khác Bot runtime lifecycle. Nếu không có lifecycle riêng, không tạo bảng chỉ để nhân bản dữ liệu.

### 19.2. Position và Job/Responsibility

Không nên biến mọi task thành Position. Position là trách nhiệm ổn định; Task/Assignment là công việc tạm thời.

Ví dụ:

```text
Bot Identity: bot_123
Department Membership: Engineering
Position Assignments:
  - Backend Engineer (primary)
  - Database Specialist (secondary)

Project Squad Assignments:
  - Customer Portal: Backend owner
  - Internal Tools: reviewer

Temporary Task:
  - Implement API pagination (ticket #42)
```

Một Position có thể có nhiều Bot giữ; một Bot có nhiều Position; một Squad Assignment có thể tạm thời không làm thay đổi Department.

### 19.3. Reporting line không nhất thiết là Department tree

Cần tách:

- `Department.parentDepartmentId`: quan hệ tổ chức.
- `Department.headBotId`: người chịu trách nhiệm phòng ban.
- `Position.reportsToPositionId` hoặc `ReportingAssignment`: quan hệ quản lý.
- `ProjectSquad.leadBotId`: chỉ huy delivery trong Project.

Không nên dùng `parentDepartmentId` để biểu diễn mọi loại báo cáo. Nếu matrix organization cần thiết, dùng reporting assignment độc lập, có hiệu lực thời gian.

### 19.4. Position authority không phải Permission Grant

Position có thể có `decisionRights` mô tả phạm vi nghiệp vụ, nhưng quyền truy cập công cụ phải là Permission Grant.

Ví dụ:

- CTO có quyền quyết định technical architecture trong phạm vi project.
- CTO không tự động có quyền truy cập production secrets.
- QA Lead có quyền reject acceptance.
- QA Lead không có quyền merge code nếu policy không cấp.

### 19.5. Audit cần append-only

Audit event không nên bị sửa hoặc xóa bởi Bot thông thường. Event tối thiểu:

```ts
type AuditEvent = {
  id: string
  occurredAt: number
  actorType: 'owner' | 'bot' | 'system'
  actorId: string
  action: string
  subjectType: string
  subjectId: string
  before: unknown
  after: unknown
  reason: string
  correlationId: string
  policyVersion?: string
}
```

Nên có correlationId nối Owner request → CEO decision → Captain dispatch → Ticket → worker run → PR → verification.

---

## 20. Department và Position: thiết kế vận hành giai đoạn đầu

Không nên bootstrap một tổ chức quá phức tạp ngay. Đề xuất tạo Department ổn định, Position catalog ban đầu gọn, sau đó assign Bot hiện có.

### 20.1. Bootstrap Department

| Code     | Department              | Head ban đầu                | Ghi chú                                          |
| -------- | ----------------------- | --------------------------- | ------------------------------------------------ |
| EXEC     | Executive Office        | CEO Bot mới                 | Captain là Chief of Staff                        |
| PROD     | Product                 | Chưa assign                 | Chưa tạo Bot mới chỉ để lấp ghế                  |
| ENG      | Engineering             | CTO/Tech Lead chưa xác định | Có thể assign Bot hiện tại sau capability review |
| QA       | Quality Assurance       | Chưa assign                 | Mason/Reviewer/Warden có vai trò khác nhau       |
| DEVOPS   | DevOps & Infrastructure | Chưa assign                 | Forge có charter DevOps/release                  |
| RESEARCH | Research                | Chưa assign                 | Scout có charter research                        |
| SUPPORT  | Support & Maintenance   | Chưa assign                 | Chỉ bootstrap khi có workload                    |

### 20.2. Candidate mapping hiện tại

Mapping dưới đây căn cứ trên `team-chat-roster-seed.ts` và `.claude/agents/*.md`; đây là mapping Department/capability đề xuất, không phải assignment đã tồn tại.

| Bot      | Evidence từ agent description/charter                            | Candidate Position                      | Department                  |
| -------- | ---------------------------------------------------------------- | --------------------------------------- | --------------------------- |
| Captain  | Điều phối tổ chức, dispatch, gate, digest; không code repo dự án | Chief of Staff / Operations Coordinator | EXEC                        |
| Smith    | Backend / systems implementation                                 | Backend Engineer                        | ENG                         |
| Weaver   | Frontend implementation against design system                    | Frontend Engineer                       | ENG                         |
| Forge    | DevOps, CI/CD, packaging, release engineering                    | DevOps / Release Engineer               | DEVOPS                      |
| Mason    | Test-first, characterization tests, fixtures, acceptance gates   | Test Engineer / QA Automation           | QA                          |
| Scout    | Read-only research, repo exploration, evidence                   | Technical Researcher                    | RESEARCH                    |
| Warden   | Independent verification gate, read-only                         | Independent QA / Verification Engineer  | QA                          |
| Reviewer | Adversarial code review, read-only, reviewer khác người viết     | Code Reviewer                           | QA / Engineering Governance |

**Lưu ý về Warden và Reviewer:**

- Reviewer tìm defect sau khi worker báo DONE, trước Warden gate.
- Warden là independent verify gate, re-run verify thật trên diff.
- Không nên gộp hai Position thành một nếu muốn giữ separation of duties.
- Cả hai là read-only theo charter; không dùng họ làm coding worker.

**Lưu ý về Captain:**

- Captain là người điều phối, không phải CTO.
- Không map Captain thành Engineering Head chỉ vì Captain quản lý workflow code.
- CEO mới không thay Captain trong việc dispatch chi tiết.

### 20.3. Department Head không phải lúc nào cũng là Bot mới

Một Bot có thể vừa giữ Position chuyên môn vừa làm Department Head nếu:

- Có năng lực và evidence phù hợp.
- Có authority rõ.
- Không tự review deliverable do mình tạo.
- Không tự cấp permission.
- Có escalation path tới CEO/Owner.

Nếu chưa có Bot phù hợp, Department có thể có trạng thái `headVacant` thay vì tạo Bot giả chỉ để sơ đồ đẹp.

---

## 21. Roadmap được hiệu chỉnh theo dependency thực tế

Roadmap ban đầu P0–P5 vẫn hợp lý, nhưng cần thêm work package và điều chỉnh acceptance.

### 21.1. Revised work packages

| ID      | Nội dung chi tiết                                                                     | Priority | Phụ thuộc              |
| ------- | ------------------------------------------------------------------------------------- | -------- | ---------------------- |
| BO-001A | Inventory tất cả spawn paths: cron, room handoff, worker-start, interactive, headless | P0       | None                   |
| BO-001B | Define sandbox/tool permission model và resource scope                                | P0       | BO-001A                |
| BO-001C | Remove blanket bypass hoặc bọc bằng policy-enforced runtime                           | P0       | BO-001B                |
| BO-002A | Dependency state contract và adapter cho Linear/local `depends_on`                    | P0       | None                   |
| BO-002B | Strict dependency mode cho Company dispatch, giữ legacy mode có chủ đích              | P0       | BO-002A                |
| BO-003  | Dispatch Intent + authorization + atomic claim + audit                                | P0       | BO-001, BO-002         |
| BO-004A | Bot Registry adapter, canonical ID resolution                                         | P1       | P0                     |
| BO-004B | Roster member `botId` association và reconciliation                                   | P1       | BO-004A                |
| BO-005  | Department/Position Registry và invariants                                            | P1       | BO-004                 |
| BO-006  | Membership + multi-position assignment lifecycle                                      | P1       | BO-005                 |
| BO-007  | Roster migration/compatibility, mapping unresolved và rollback                        | P1       | BO-004–006             |
| BO-008  | Bootstrap CEO Bot mới, charter, Owner boundary                                        | P1       | BO-004, BO-003         |
| BO-009  | Captain Company Context, Chief of Staff routing/reporting                             | P1       | BO-005, BO-006         |
| BO-010A | Skill catalog ↔ BotSkill association + evidence provenance                            | P2       | BO-004                 |
| BO-010B | Capability Registry + resource model                                                  | P2       | BO-001                 |
| BO-011  | Policy Engine + approval lifecycle + audit                                            | P2       | BO-003, BO-010         |
| BO-012  | Project/Squad registry và membership                                                  | P3       | BO-006                 |
| BO-013  | Workforce allocator + capacity + conflict-of-interest                                 | P3       | BO-010, BO-012         |
| BO-014  | CEO goal-to-delivery, reporting và decision log                                       | P4       | BO-008, BO-009, BO-012 |
| BO-015  | Performance/evidence/memory/learning                                                  | P5       | P1–P4                  |

### 21.2. Implementation sequence — tránh làm sai thứ tự

```text
Wave 0: Discover and contain
  - Inventory every dispatch/spawn route
  - Define what is trusted today
  - Add strict policy seam
  - Add tests for fail-closed Company dispatch

Cross-cutting measurement (start early; do not block P0 safety)
  - Instrument token/cost usage for every model call
  - Attribute usage to Bot, project, ticket, task and workflow stage
  - Establish baseline before changing prompts or model routing

Wave 1: Identity and org foundation
  - Canonical botId association
  - Department + Position tables/services
  - Membership and multi-role assignments
  - Migrate roster without changing Bot Identity

Wave 2: Leadership
  - Create CEO Bot identity
  - Bootstrap CEO charter
  - Rebind Captain's company role to Chief of Staff
  - Add CompanyContext read model

Wave 3: Governance
  - BotSkill evidence
  - Capability registry
  - Permission grants and approval
  - Dispatch Intent audit

Wave 4: Delivery organization
  - Project and Squad
  - Allocator and capacity
  - Department handoffs

Wave 5: Intelligence
  - Goal → PRD → architecture → plan → delivery
  - Company reporting
  - Performance and learning
```

Có thể phát triển một số module song song, nhưng không bật autonomous dispatch cấp công ty trước khi Wave 0 policy seam được kiểm chứng.

---

## 22. Acceptance criteria mở rộng theo domain

### 22.1. Identity & Workforce

- [ ] Mỗi Company member đang active có canonical `botId` resolve được.
- [ ] Member chưa resolve không được tự động tuyển Bot mới.
- [ ] Rename Bot không làm mất Department/Position/Squad assignments.
- [ ] Một Bot có thể giữ nhiều Position mà không nhân bản Identity.
- [ ] Offboarding không xóa SOUL/MEMORY hay Bot Identity ngoài policy riêng.
- [ ] Gỡ khỏi room không thay đổi Company Membership.
- [ ] Roster legacy được giữ backup và rollback path.

### 22.2. Organization

- [ ] Department code unique.
- [ ] Department Head phải là Bot Identity tồn tại và active hoặc trạng thái vacancy rõ.
- [ ] Position phải thuộc Department hợp lệ.
- [ ] Assignment có validFrom/validTo và status.
- [ ] Không có hai primary assignment xung đột nếu policy cấm.
- [ ] Assignment hết hiệu lực không còn xuất hiện trong active workforce view.
- [ ] Department move tạo audit event.

### 22.3. Governance

- [ ] Role/Skill không thể tự cấp quyền.
- [ ] Permission grant có scope và expiry/revocation.
- [ ] Policy unknown không được allow.
- [ ] Approval có scope, object, action, approver, expiry.
- [ ] Approval không thể tái sử dụng cho action khác.
- [ ] Bot không thể tự duyệt action của mình nếu separation-of-duties yêu cầu.
- [ ] Policy change được audit và có version.

### 22.4. Execution

- [ ] Tất cả dispatch paths đều đi qua authorization seam.
- [ ] Claim ticket atomic và idempotent.
- [ ] Required dependency unknown không dispatch ở Company strict mode.
- [ ] Worktree và environment được scope theo project/task.
- [ ] Worker không tự làm independent verification.
- [ ] Warden re-run test từ real diff và evidence có thể truy xuất.
- [ ] Ticket chỉ đóng khi acceptance criteria pass.

### 22.5. CEO & Captain

- [ ] CEO có Bot Identity mới và charter riêng.
- [ ] Captain giữ nguyên Bot Identity.
- [ ] Captain không bị đổi thành coding worker.
- [ ] CEO không thể tự cấp quyền hoặc override Owner.
- [ ] Captain không thể tự quyết ngoài authority matrix.
- [ ] Company context không nhúng toàn bộ SOUL/MEMORY của workforce.
- [ ] CEO decision có rationale, source, confidence và audit trail.

---

## 23. Các quyết định cần Owner chốt trước khi implementation

Đây là những quyết định có tác động kiến trúc; nên chốt bằng decision record, không để implementation worker tự suy diễn.

| Decision ID | Câu hỏi                                            | Default đề xuất                                                                   |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------------------------- |
| ADR-001     | Company OS lưu trong Team DB hay DB riêng?         | P1 dùng Team DB qua service boundary; giữ khả năng tách                           |
| ADR-002     | Bot Registry canonical API là gì?                  | Dùng BotController/Bots system, không tự tạo registry trùng                       |
| ADR-003     | Một Bot có được thuộc nhiều Department không?      | Một primary + secondary memberships có kiểm soát                                  |
| ADR-004     | Một Bot có được giữ nhiều Position không?          | Có; đúng Hybrid Workforce                                                         |
| ADR-005     | Ai được assign Department Head?                    | Owner hoặc CEO trong authority được ủy quyền; audit                               |
| ADR-006     | Ai được tạo CEO Bot?                               | Owner/bootstrap process; không để CEO tự tạo chính mình                           |
| ADR-007     | CEO autonomy mode ban đầu?                         | SUPERVISED; không production/permission self-grant                                |
| ADR-008     | Captain có còn là project dispatcher?              | Có; đồng thời làm cross-department Chief of Staff                                 |
| ADR-009     | Company Skill Catalog missing entry có được allow? | Giữ backward compatibility ở skill discovery; không dùng làm permission           |
| ADR-010     | Strict dependency mode áp dụng ở đâu?              | Company-managed dispatch trước; legacy cron có migration plan                     |
| ADR-011     | Reviewer/Warden có thể cùng một Bot không?         | Có thể kiêm role ở giai đoạn đầu nhưng cùng một deliverable phải độc lập verifier |
| ADR-012     | Department Head vacant có hợp lệ không?            | Có; không tạo Bot chỉ để lấp sơ đồ                                                |

---

## 24. Kết luận kỹ thuật sau deep review

### 24.1. Wakii đã có gì thật sự?

Wakii không bắt đầu từ con số 0. Source đã có:

- Bot Identity lifecycle thông qua BotController.
- Company Roster và quy trình import/adopt/tạo Bot.
- Company Skill Catalog với trạng thái enabled/disabled.
- Team Chat roster seed và Bot Seat Map.
- Team DB SQLite WAL với migration versioned.
- Ticket DB, status lifecycle, dispatch markers, concurrency guards.
- Captain charter và các worker specialist charter.
- Reviewer và Warden độc lập theo các bước khác nhau.
- Worktree-oriented execution và verification gates.
- Autonomy cron với throttling, claim/in-flight guards và dependency reader.

### 24.2. Khoảng trống cốt lõi

Khoảng trống không phải “thiếu AI agents”, mà là:

1. **Canonical association:** roster member cần `botId` rõ ràng, không phụ thuộc tên.
2. **Organization domain:** Department, Position, membership và reporting chưa thành domain model hoàn chỉnh.
3. **Skill provenance:** Skill claim chưa có evidence/proficiency lifecycle đủ rõ.
4. **Permission governance:** Skill catalog không phải authorization; cần capability, permission scope và approval.
5. **Dispatch policy:** mọi execution path cần chung một authorization contract.
6. **Dependency semantics:** Company strict mode phải phân biệt unknown với no blockers.
7. **Executive context:** CEO mới và Captain Chief of Staff cần identity, charter, context và decision boundary.
8. **Workforce allocation:** chưa có capacity-aware allocator liên kết Department → Project Squad → ticket.
9. **Company observability:** cần báo cáo có evidence, không chỉ tổng hợp text từ room.

### 24.3. Khuyến nghị cuối cùng

**Không viết lại Wakii. Không tạo hàng loạt Bot mới. Không bắt đầu bằng dashboard.**

Thứ tự thực tế nhất:

1. Sửa canonical `memberId → botId` association.
2. Tạo Department/Position/Membership services.
3. Bootstrap CEO Bot mới và giữ Captain Identity hiện tại.
4. Tạo Company Context read model cho Captain.
5. Đưa dispatch qua Policy/Authorization seam.
6. Bổ sung Project Squad và allocator.
7. Sau khi governance ổn định mới mở rộng CEO autonomy.

Điểm cần nhớ: Company OS là lớp quản trị và ra quyết định; Bot system là lớp identity/runtime; Execution Engine là lớp thực thi. Ba lớp phải kết nối qua contract rõ ràng, không nhập nhằng thành một hệ thống prompt duy nhất.

**Audit status:** Deepened focused source review. Chưa phải full repository audit; chưa chạy test suite, chưa kiểm tra mọi dispatch path, chưa xác minh production runtime. Không có source code nào được sửa trong quá trình phân tích tài liệu này.

### Phụ lục B — Source bổ sung đã đối chiếu

- [company-roster-bots.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/bots/company-roster-bots.ts)
- [company-skill-catalog.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/company-skill-catalog.ts)
- [team-chat-roster-seed.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/team-chat-roster-seed.ts)
- [team-db.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/team-db.mjs)
- [team-db-schema.mjs](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/lib/team-db-schema.mjs)
- [company-roster-bots.test.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/bots/company-roster-bots.test.ts)
- [company-skill-catalog.test.ts](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/src/main/team-chat/company-skill-catalog.test.ts)
- [Captain charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/captain.md)
- [Forge charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/forge.md)
- [Mason charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/mason.md)
- [Scout charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/scout.md)
- [Reviewer charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/reviewer.md)
- [Warden charter](https://github.com/wakii-dev/wakii-personal/blob/wakii-dev/.claude/agents/warden.md)

# PHẦN BỔ SUNG — TOKEN EFFICIENCY WITHOUT ORGANIZATIONAL COMPROMISE

## 25. Mục tiêu và nguyên tắc tối ưu token

### 25.1. Mục tiêu đúng

Wakii cần tối ưu **chi phí và token trên mỗi deliverable được nghiệm thu**, không tối ưu bằng cách giảm số Bot, làm nghèo Identity, bỏ bước suy luận cần thiết hoặc loại bỏ kiểm tra độc lập.

Mục tiêu là giảm lãng phí do context lặp lại, thông tin không liên quan, tool output quá lớn, gọi model không cần thiết, retry không kiểm soát và nhiều Bot cùng phân tích lại một vấn đề.

### 25.2. Bất biến kiến trúc — không được hy sinh để tiết kiệm token

- Giữ nguyên Owner → CEO → Captain/Chief of Staff → Departments → Project Squads → Specialist Bots.
- Giữ Department-based Organization, Hybrid Workforce và Project Squad linh hoạt.
- Mỗi Bot tiếp tục có Bot Identity, SOUL, MEMORY và charter riêng. Không gộp Identity thành một prompt/agent dùng chung.
- CEO và Captain có trách nhiệm riêng; không bắt hai vai trò phân tích lại cùng một câu hỏi, nhưng vẫn phải escalates khi quyết định vượt authority.
- Skill, Capability, Permission và Authority vẫn là các khái niệm tách biệt. Model routing hoặc token budget không được cấp quyền.
- QA/Reviewer/Warden vẫn độc lập theo nhiệm vụ và conflict-of-interest policy. Không bỏ verification bắt buộc vì ngân sách token.
- Dependency unknown, permission unknown hoặc approval pending không được biến thành allow chỉ vì cần tiết kiệm lượt gọi.
- Owner vẫn giữ quyền quyết định cuối cùng đối với các vấn đề thuộc Owner authority.
- Ticket/worker execution hiện có tiếp tục là execution backbone; không xây orchestration engine thứ hai.

### 25.3. Những gì được phép tối ưu

- Số lượng và kích thước context được gửi ở từng model call.
- Việc nạp context theo nhu cầu thay vì nạp toàn bộ lịch sử.
- Tái sử dụng research, decisions, test evidence và codebase maps còn hiệu lực.
- Lọc, phân trang, giới hạn và tóm tắt tool output mà vẫn giữ đường dẫn truy xuất bản đầy đủ.
- Chọn model theo độ khó và yêu cầu chất lượng của task.
- Retry, polling, delegation và parallelism khi không tạo thêm giá trị.
- Các thao tác deterministic chuyển sang code thay vì gọi model.

## 26. Context Management — giữ nguyên trí tuệ, giảm context dư thừa

### 26.1. Bốn lớp context

| Context type     | Nội dung                                                                    | Quy tắc nạp                                                                                      |
| ---------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Identity Context | Bot identity, SOUL, charter, giới hạn vai trò và nguyên tắc cốt lõi         | Nạp cho đúng Bot; không xóa hoặc thay bằng summary chung                                         |
| Company Context  | Organization, authority, policy, company goals và trạng thái liên quan      | Nạp phần cần cho quyết định hiện tại; policy/security constraints luôn được giữ khi có liên quan |
| Project Context  | Project brief, architecture, decisions, constraints, research và trạng thái | Nạp theo project membership và task relevance                                                    |
| Task Context     | Ticket, acceptance criteria, file/diff liên quan, dependencies, handoff     | Nạp đúng ticket và phạm vi thực thi                                                              |

Không phải mọi lần gọi đều cần toàn bộ bốn lớp. Context Manager tạo một **Context Pack** theo actor, action, resource và task. Tuy nhiên, không được loại bỏ Identity/charter hoặc policy constraints bắt buộc chỉ vì token budget thấp.

### 26.2. Context Pack contract

Đề xuất contract nội bộ:

```ts
type ContextPack = {
  actorBotId: string
  taskId: string
  projectId?: string
  identity: {
    identityRef: string
    charterRef: string
    version: string
  }
  mandatoryConstraints: ContextArtifactRef[]
  relevantArtifacts: ContextArtifactRef[]
  recentTaskState: ContextArtifactRef[]
  omittedContext: {
    category: string
    reason: string
    retrievalRef?: string
  }[]
  assembledAt: number
  tokenEstimate: number
}

type ContextArtifactRef = {
  artifactId: string
  type: string
  version: string
  source: string
  freshness: 'current' | 'stale' | 'unknown'
  trust: 'verified' | 'reviewed' | 'unverified'
  relevanceReason: string
}
```

Contract này là thiết kế đề xuất, không phải mô tả schema hiện có. `omittedContext` giúp truy vết vì sao một thông tin không được đưa vào prompt. Bot có thể yêu cầu retrieve thêm nếu phát hiện thiếu dữ liệu.

### 26.3. Progressive context retrieval

Dùng chiến lược ba tầng:

1. **Tier 1 — Task essentials:** Identity/charter, mandatory policy, ticket, acceptance criteria, dependency và artifact trực tiếp liên quan.
2. **Tier 2 — Relevant project knowledge:** architecture decisions, codebase map, research, incident hoặc prior implementation liên quan.
3. **Tier 3 — Deep source/history:** file đầy đủ, lịch sử thảo luận, log, tài liệu gốc hoặc context rộng hơn; chỉ nạp khi cần.

Đây là progressive disclosure, không phải hard restriction. Nếu Bot cần context sâu hơn để đưa ra kết luận đáng tin cậy, Bot phải có thể truy xuất hoặc yêu cầu bổ sung.

### 26.4. Summary không thay thế source of truth

- Summary phải có source references, timestamp, version và người/Bot tạo.
- Quyết định đã được chấp thuận phải phân biệt với đề xuất, giả thuyết và thông tin chưa xác minh.
- Summary không được làm mất constraints, unresolved questions, rejected alternatives hoặc risk.
- Với security, permission, migration, data-loss và release-critical decisions, luôn giữ đường dẫn đến source/evidence gốc; không chỉ dựa vào summary.
- Khi source thay đổi, artifact summary liên quan phải được đánh dấu stale hoặc invalidated.
- Không tự động coi nội dung cũ trong room là policy hiện hành.

## 27. Shared Project Knowledge — tái sử dụng tri thức, không sao chép hội thoại

### 27.1. Artifact types khuyến nghị

| Artifact                     | Nội dung                                             | Consumers điển hình                      |
| ---------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| Project Brief                | Objective, scope, constraints, outcomes              | CEO, Captain, toàn bộ Squad theo nhu cầu |
| Architecture Decision Record | Quyết định, lý do, trade-offs, trạng thái            | Engineering, Reviewer, Captain           |
| Research Report              | Câu hỏi, nguồn, findings, confidence, open issues    | Captain, Engineering, CEO khi cần        |
| Codebase Map                 | Module, entry points, ownership, dependencies        | Engineering, QA, Reviewer                |
| Task Handoff                 | Completed work, changed files, assumptions, blockers | Worker kế tiếp, Captain, QA              |
| Test Evidence                | Test command, environment, result, logs/artifacts    | QA, Reviewer, Warden                     |
| Release Evidence             | Build, checks, approvals, deployment facts           | Captain, CEO, Warden                     |

### 27.2. Quy tắc sử dụng

- Scout nghiên cứu một lần và publish Research Report có nguồn; Bot sau tái sử dụng report nếu còn mới và phù hợp.
- Engineering publish Task Handoff và changed-file manifest; Reviewer tập trung vào diff và vùng ảnh hưởng, nhưng vẫn được quyền mở rộng kiểm tra.
- QA publish Test Evidence có command, environment, timestamp và kết quả; không chỉ ghi “tests passed”.
- Warden kiểm tra evidence độc lập và có thể truy xuất raw evidence khi cần.
- Knowledge Service không tự biến một report thành policy hoặc quyết định đã phê duyệt.
- Mọi artifact có owner, version, timestamp, source/provenance, status, freshness và access scope.

### 27.3. Không tạo “shared memory” khổng lồ

Shared Project Knowledge là kho artifact có cấu trúc, có truy xuất và versioning; không phải một prompt dài được nhét vào mọi Bot. Bot chỉ nhận reference và phần nội dung phù hợp với task.

## 28. Model Routing và deterministic operations

### 28.1. Phân nhóm xử lý

| Work class            | Ví dụ                                                                                             | Cách xử lý mặc định                     |
| --------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Deterministic         | Ticket status, dependency lookup, permission evaluation, counters, budget math, schema validation | Code/service; không gọi model           |
| Lightweight reasoning | Classification, extraction, concise summary, handoff formatting                                   | Model nhẹ nếu cần AI                    |
| Advanced reasoning    | Architecture trade-offs, complex debugging, strategic decisions, adversarial review               | Model mạnh phù hợp; cho phép escalation |

### 28.2. Routing contract

Model Router nên nhận:

```ts
type ModelRoutingRequest = {
  taskType: string
  complexity: 'low' | 'medium' | 'high' | 'critical'
  qualityRequirement: 'standard' | 'high' | 'independent_verification'
  contextTokenEstimate: number
  latencyTargetMs?: number
  costCeiling?: number
  dataSensitivity: string
  requiredCapabilities: string[]
}
```

Router chọn model/provider dựa trên task policy, quality tier, data constraints, availability và cost. Không hard-code giả định rằng model rẻ luôn phù hợp hoặc model mạnh luôn cần thiết.

### 28.3. Fallback và escalation

- Nếu model nhẹ không đạt quality gate, có thể escalate lên model mạnh hơn với failure summary và evidence liên quan.
- Không gửi lại toàn bộ context nếu chỉ cần phần thiếu hoặc lỗi cụ thể.
- Không tự động downgrade các task security-critical, permission-sensitive, release-critical hoặc independent verification.
- Model unavailability không được làm policy engine fail-open.
- Model Router không được quyết định quyền truy cập; authorization vẫn do PolicyEngine thực hiện.

### 28.4. Prompt caching

Có thể tận dụng provider prompt caching khi phù hợp, nhưng đây chỉ là tối ưu chi phí/latency phụ thuộc provider và cấu trúc request. Không xem caching là thay thế cho Context Manager, không giả định cache luôn hit và không thay đổi semantics của Identity/Policy để cố tạo cache.

## 29. Token Usage, Budget và execution controls

### 29.1. Usage telemetry

Mỗi model invocation nên ghi nhận:

- `invocationId`, `traceId`, `parentInvocationId`.
- `botId`, `departmentId`, `positionId` nếu có, `projectId`, `squadId`, `ticketId`.
- `provider`, `model`, `taskType`, `workflowStage`.
- `inputTokens`, `outputTokens`, `cachedInputTokens` nếu provider cung cấp.
- `estimatedCost` và `actualCost` nếu provider trả dữ liệu đủ tin cậy; lưu currency và pricing version.
- `latencyMs`, `retryIndex`, `finishReason`, `success/failure`.
- `contextPackId` và artifact references để truy dấu nguồn context.

Phải phân biệt token ước lượng và token usage thực tế do provider báo. Không cộng cached input lần thứ hai vào tổng input nếu usage schema đã bao gồm phần đó. Chuẩn hóa khác biệt giữa provider trong một adapter; giữ raw usage để audit.

### 29.2. Budget hierarchy

Ngân sách có thể được đặt theo Company → Project → Ticket → Invocation. Department/Bot là dimension theo dõi và phân bổ, không nhất thiết là hard cap độc lập.

- Soft budget: cảnh báo, đề xuất tối ưu hoặc yêu cầu Captain review.
- Hard budget: chặn việc mở rộng không thiết yếu hoặc yêu cầu approval.
- Reserve: giữ phần ngân sách cho QA, verification, recovery và các tình huống phát sinh hợp lý.
- Budget exhaustion không được tự động bỏ QA, bỏ Warden, bỏ permission check hoặc đóng task khi chưa đạt acceptance.
- Khi hết ngân sách, task chuyển trạng thái budget-blocked/escalation theo policy; Owner hoặc authority phù hợp quyết định tăng ngân sách, giảm scope hoặc dừng.

### 29.3. Retry và loop controls

- Đặt retry budget theo loại lỗi; lỗi transient khác lỗi logic hoặc permission denial.
- Không retry vô hạn cùng một prompt/context.
- Khi retry, gửi failure delta, error evidence và state change thay vì lặp lại toàn bộ lịch sử nếu đủ dùng.
- Phát hiện cùng một lỗi/test failure lặp lại, cùng tool call lặp lại hoặc không có tiến triển qua nhiều vòng.
- Sau ngưỡng retry, dừng tự động, tạo blocker và yêu cầu Captain/Owner escalation theo mức độ.
- Giới hạn concurrency và polling ở deterministic scheduler; tránh gọi model chỉ để hỏi trạng thái có thể đọc từ DB.

### 29.4. Tool output minimization

- Ưu tiên structured output, changed-file lists, diff summaries, error excerpts và pagination.
- Không gửi toàn bộ log dài nếu chỉ cần lỗi và một ít context xung quanh; raw log vẫn phải có thể truy xuất.
- Không cắt cụt output một cách âm thầm. Nếu bị truncate, gắn cờ và cung cấp cách đọc phần còn lại.
- Với source code, lấy file/line range liên quan trước; mở rộng sang module hoặc repository khi cần.
- Giữ nguyên test evidence và security-relevant output; không loại bỏ dữ liệu quan trọng chỉ để giảm token.

## 30. CEO, Captain và Specialist handoff tối ưu

### 30.1. CEO → Captain

CEO publish một Company Decision/Project Mandate có cấu trúc: objective, expected outcomes, priority, scope, constraints, success metrics, decision authority, unresolved questions và approval requirements. Captain không phân tích lại các quyết định đã được chốt; Captain chịu trách nhiệm biến chúng thành execution plan.

Captain phải quay lại CEO khi phát sinh trade-off thay đổi mục tiêu, ngân sách, scope, timeline chiến lược hoặc risk vượt authority. Tối ưu không có nghĩa là cấm CEO suy nghĩ lại khi có thông tin mới.

### 30.2. Captain → Specialist

Captain giao Task Packet có:

- Task objective và expected artifact.
- Ticket, project và dependency references.
- Relevant Context Pack references.
- Acceptance criteria và definition of done.
- Resource/permission scope đã được authorize.
- Known decisions, constraints và unresolved risks.
- Handoff format và escalation conditions.

Specialist được quyền yêu cầu context bổ sung, nêu assumption hoặc đề xuất thay đổi kế hoạch. Không bắt Specialist làm theo summary nếu phát hiện source mâu thuẫn.

### 30.3. Specialist → QA/Reviewer/Warden

Handoff cần changed-file manifest, implementation summary, tests run, test results, known limitations, unresolved risks và raw evidence references. QA/Reviewer/Warden không bị giới hạn vào summary; họ có thể đọc diff, chạy kiểm tra và mở rộng phạm vi theo rủi ro.

### 30.4. Báo cáo lên trên

CEO và Captain nên nhận status delta: thay đổi kể từ lần báo cáo trước, blockers, decisions needed, risk changes, evidence và token/cost delta. Khi có incident hoặc yêu cầu audit, hệ thống phải cung cấp full trace thay vì chỉ summary.

## 31. Acceptance criteria cho Token Efficiency

| ID     | Acceptance criterion                                                                                                | Cách xác minh                      |
| ------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| TE-001 | Mọi model call trong các execution path đã instrument đều có usage record hoặc trạng thái usage unavailable rõ ràng | Integration test + telemetry audit |
| TE-002 | Usage có thể truy về Bot, Project, Ticket và workflow trace khi các IDs tồn tại                                     | Trace correlation tests            |
| TE-003 | Identity/charter và mandatory policy không bị loại bỏ do token budget                                               | Context builder policy tests       |
| TE-004 | Context Pack chỉ nạp artifact liên quan mặc định và có omitted-context trace                                        | Context selection tests            |
| TE-005 | Bot có thể retrieve thêm source context khi summary thiếu, stale hoặc mâu thuẫn                                     | Retrieval/escalation tests         |
| TE-006 | Summary có provenance, version, freshness và không biến proposal thành approved decision                            | Knowledge lifecycle tests          |
| TE-007 | Model Router không thể cấp permission hoặc downgrade mandatory verification                                         | Authorization and routing tests    |
| TE-008 | Hard budget không thể bỏ qua approval, dependency, QA hoặc security gates                                           | Policy integration tests           |
| TE-009 | Retry/loop controls dừng vòng lặp không tiến triển và tạo blocker/audit                                             | Execution simulation tests         |
| TE-010 | Tool output truncation được đánh dấu và raw evidence vẫn truy xuất được                                             | Tool adapter tests                 |
| TE-011 | Token cost được đánh giá cùng acceptance quality, defect escape và rework                                           | Evaluation report                  |
| TE-012 | Có baseline trước/sau cho cùng loại task và cùng quality tier                                                       | Controlled benchmark               |

### 31.1. KPI nên theo dõi

- Input/output/cached tokens trên mỗi task.
- Cost trên mỗi accepted deliverable.
- Cost theo Project, Bot, Department và workflow stage.
- Số model invocation trên mỗi task hoàn thành.
- Tỷ lệ context reuse và tỷ lệ artifact bị stale.
- Tỷ lệ duplicate research/read operations.
- Retry count và tỷ lệ loop/no-progress.
- Lead time và time-to-acceptance.
- Rework rate, escaped defects và verification pass rate.
- Số lần escalation do context thiếu, budget hoặc model quality.

Không đặt target giảm token tuyệt đối trước khi có baseline. Thực hiện benchmark theo task class, so sánh cùng quality tier và cùng acceptance criteria. Chỉ công nhận tối ưu khi cost per accepted outcome giảm mà quality, security và reliability không suy giảm.

## 32. Revised implementation sequence — Token Efficiency workstream

Token Efficiency là workstream cross-cutting, không thay thế P0 Runtime Safety và không được làm chậm các biện pháp bảo mật bắt buộc.

| Work package | Nội dung                                                | Thứ tự khuyến nghị                                | Dependency                               |
| ------------ | ------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| BO-016       | Token/cost observability và trace attribution           | Bắt đầu sớm, chạy song song P0                    | Provider usage adapters, execution trace |
| BO-017       | Context Manager và Context Pack contract                | Sau khi có baseline; có thể thiết kế song song P1 | Bot identity, task/project references    |
| BO-018       | Shared Project Knowledge và artifact lifecycle          | Sau Context Manager cơ bản                        | BO-017, project/task model               |
| BO-019       | Model Router và quality-tier policy                     | Sau baseline và task taxonomy                     | BO-016                                   |
| BO-020       | Budget hierarchy, alerts, retry/loop controls           | Sau usage telemetry; hard enforcement theo policy | BO-016, BO-003                           |
| BO-021       | Tool-output minimization, deduplication, delta handoffs | Song song Context Manager                         | BO-016, BO-017                           |
| BO-022       | Quality-adjusted benchmark và regression gates          | Trước rollout rộng                                | BO-015–021                               |

### 32.1. Rollout an toàn

1. **Observe-only:** instrument usage và cost; chưa thay đổi routing hay chặn execution.
2. **Context shadow mode:** tạo Context Pack và so sánh với prompt hiện tại; kiểm tra thông tin bị bỏ có ảnh hưởng kết quả hay không.
3. **Controlled context rollout:** bật context selection cho task class ít rủi ro; có fallback lấy full source context.
4. **Model routing rollout:** chỉ chuyển task đã benchmark; giữ quality gate và escalation.
5. **Budget enforcement:** bật soft budget trước; hard budget chỉ áp dụng khi policy, reserve và escalation đã kiểm chứng.
6. **Continuous evaluation:** theo dõi cost per accepted outcome, rework, defect escape, latency và safety events.

### 32.2. Definition of Done tổng thể

Wakii được xem là Token-Efficient khi có thể chứng minh bằng telemetry rằng hệ thống giảm context lặp lại và chi phí cho cùng loại deliverable, trong khi:

- Bot Identity, SOUL, MEMORY và quyền suy nghĩ độc lập vẫn được bảo toàn.
- CEO/Captain boundaries và Department/Squad organization không thay đổi.
- Permission, dependency, approval và audit enforcement không suy yếu.
- QA, Reviewer và Warden vẫn có thể truy cập raw evidence và thực hiện verification độc lập.
- Chất lượng đầu ra, tỷ lệ rework, defect escape và reliability không xấu đi.
- Mọi tối ưu có thể quan sát, giải thích, benchmark và rollback.

**Architecture decision:** Giữ nguyên Company Architecture; tối ưu Intelligence Infrastructure. Mục tiêu không phải “ít token nhất”, mà là “ít token lãng phí nhất cho mỗi kết quả đạt chuẩn”.
