# BO-004 — Bot Registry adapter + canonical botId mapping (P1 Workforce Foundation)

Nguồn: docs/Wakii_Bot_Organization_Architecture_Implementation_Plan.md (§2.1, §3.2, §7.1, §7.2, §7.3, §7.4). Đọc các section đó trước khi code.

## Mục tiêu

Canonical bot registry cho tổ chức — liên kết Bot Identity hiện có (Bots system, SOUL/MEMORY nguồn sự thật duy nhất) với botId canonical, nền cho Department/Position/Membership (BO-005/006).

## Scope

1. **Table `company_bot_registry`** trong Team DB (SQLite): `bot_id PK`, `identity_ref UNIQUE`, `source: native|adopted`, `status: active|inactive|suspended|retired`, `created_at`, `updated_at`. Migration versioned theo pattern Team DB hiện có. Kèm table `company_audit_events` tối thiểu (`event_id PK`, `actor`, `action`, `subject_type`, `subject_id`, `before_json`, `after_json`, `created_at`) — mọi mutation registry phải ghi audit event (kế thừa phát hiện BO-003).
2. **`BotRegistryAdapter`** (service boundary, kế hoạch §7.3): `getBot(botId)`, `listBots()`, `resolveIdentity(identityRef)`. Mọi mutation đi qua service — KHÔNG ai ghi table trực tiếp.
3. **Mapping identity hiện có → botId canonical**: KHÔNG suy luận botId từ tên (plan §7.4 cấm). Resolve qua Bot system hiện có (bot-seat-map.ts trỏ kv tới Bots); record không map được → status unresolved trong báo cáo migration, KHÔNG tự active.
4. **Compatibility**: `CompanyRosterMember` (kv `company.roster.member.<id>`, src/main/team-chat/company-roster.ts) GIỮ NGUYÊN — không dual-write, không sửa type cũ. Adapter là lớp đọc mới song song.
5. **Bootstrap**: khi registry rỗng, seed từ Bots system hiện có (native source) qua resolve identity thật — không hardcode tên bot.

## Ràng buộc

- SOUL/MEMORY không nhân bản sang company DB (plan §7.1).
- Types domain mới đặt src/shared/company/ (song song company-roster-types.ts); service đặt src/main/team-chat/ hoặc module pattern Team DB hiện hành — làm theo pattern repo, khai báo lựa chọn trong DONE.
- Test: unit adapter (get/list/resolve/unique constraint/audit event on mutation) + migration mở/đóng. Test đặt theo nơi repo quy ước (không quét kit lib — xem pattern test hiện có).
- KHÔNG commit — captain verify rồi commit.
- Scope CHỈ BO-004. Department/Position/Membership là BO-005/006 — KHÔNG làm trước.

## DONE (3 phần)

1. Đã làm: liệt kê deliverable (table + migration + adapter + bootstrap + tests).
2. Cách test: lệnh test chạy thật + kết quả pass.
3. Bằng chứng: file:line cho từng deliverable + số test pass/fail.
   Post vào room #orca kèm --lesson 1 dòng.
