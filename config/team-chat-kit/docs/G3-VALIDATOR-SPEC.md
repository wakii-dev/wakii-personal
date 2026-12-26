# G3 VALIDATOR SPEC — contract template validator + AgentOS Compatibility Check

> Ticket G3 tk_42e704040c (kit-side asserts: kit/tests/g3-8-constraints.test.mjs).
> Phần PORTAL (agentos) — ticket agentos riêng implement theo spec này.

## Nhiệm vụ 1 — Contract template validator (portal intake)

`POST /harness/tickets` (services/api/harness.py create_ticket) kiểm spec ticket
thiếu mục bắt buộc → **422 kèm danh sách mục thiếu**, không tạo ticket:

- mục **Consistency check** (chứng minh không tạo nguồn sự thật thứ hai — contract Unification #263)
- spec/verify/điều kiện hoàn thành rõ ràng
- tham chiếu PLAN v2.1 / MASTER-ORG-SPEC (bắt buộc với D1-D3/Epic UI)

## Nhiệm vụ 2 — AgentOS Compatibility Check: 8 ràng buộc

| # | Ràng buộc | Side | Assert |
|---|---|---|---|
| 1 | Intake format đúng template (route/title/spec/repos/botId) | portal | validator intake |
| 2 | DAG template theo PHASE_TEMPLATES + checkpoint flag per route | portal | test_harness |
| 3 | Canonical repo + DB paths (không orca//orca-dev) | **kit ✓** | g3 G3.3 |
| 4 | Fence: mutation chỉ qua kit bins | **kit ✓** | g3 G3.4 |
| 5 | Composite identity 4 tầng (client=org/project/bot/room) | portal | test_tenant_foundations (D1) |
| 6 | RAI CHỈ shape/build | portal | wiring ticket (giai đoạn 2) |
| 7 | mr_target = default branch remote | **kit ✓** | g3 G3.7 |
| 8 | decided_by người thật cho checkpoint | **kit ✓** | g3 G3.8 |

## Trạng thái

- Kit-side: `kit/tests/g3-8-constraints.test.mjs` — 4/4 pass (tk_42e704040c)
- Portal-side: ticket agentos tk_b80c956d4c — intake validator 422 (required_spec_sections + create_ticket) + DAG asserts (test_g3_validator/test_g3_dag) + ASSERT 5 orphan DAG detect (report-only, conformance-asserts.mjs) — build 2026-12-26
