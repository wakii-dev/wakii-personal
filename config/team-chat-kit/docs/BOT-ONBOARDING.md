# BOT-ONBOARDING — cài Core Bots "1 Não + Chi" lên máy mới

Runbook 1 trang. Cài xong là có ngay: Brain (não trung tâm) + manifest chi (Warden/Auditor/project-bot) + seat staffing.

## Bước 1 — Cài wakii

Cài app wakii bản có Core Bots (sau merge PR #247 + Core Bots bootstrap). App tự:
- khởi tạo `team-chat.db` canonical tại `~/Library/Application Support/wakii/team-chat/`
- chạy `kit-install.mjs` → seed seat `portal` + seat `brain` (idempotent)

## Bước 2 — Đặt định danh bot (tuỳ chọn)

```bash
export ORCA_BOT_ID="<tên-máy-hoặc-vai>"   # mặc định 'default' khi thiếu
```

Mọi row staffing/seat được stamp `bot_id` — phân định sở hữu giữa các máy/bot (P1.1 sẽ thêm cột riêng).

## Bước 3 — Đăng ký repo vào org

- Portal → Org → tab Repos → thêm repo (đặt `mr_target_branch` nếu khác default — vd `wakii-dev`).
- Repo phải ⊆ org_repos — harness chỉ nhận ticket repo ⊆ org.

## Bước 4 — Khởi động Brain

- Bootstrap idempotent: `bootstrapBrainBot` (chạy qua kit-install seed / app startup) — registry `brain` đã có → no-op (không nhân bản).
- Brain staff room `epic-brain`: captain seat + brief việc đầu tiên trong cùng tick (staffing atomic — không có room trống chờ).
- Room không có captain TRỰC quá 10' = bất thường → Brain tự staffing hoặc escalate lên B.

## Bước 5 — Autonomy (mặc định TẮT)

`wakii.yaml`:

```yaml
autonomy:
  scope:
    enabled: false        # TẮT — chỉ bật khi B quyết định
    quickfixMaxFiles: 1   # CHỈ quickfix ≤ 1 file tự resolve; fullflow luôn human
```

Policy v1: cap tự-merge 3 PR/ngày; merge authority standing khi Warden PASS + tests xanh; SLA gate 4h / ASK 24h / bot_stuck 30ph; mọi quyết định tự động `decided_by=autonomy(scope)` + audit.

## Kiểm tra cài đặt xong

- [ ] `team-chat rooms` thấy `epic-brain` open
- [ ] Workers có seat `captain` (epic-brain) + `portal` live
- [ ] SOUL Brain chứa charter (biên: không bỏ fence/plan-gate)
- [ ] Bootstrap chạy 2 lần không nhân bản (idempotent)
- [ ] `autonomy.scope.enabled=false` (default)

## Manifest chi

| Chi | Vai | File |
|---|---|---|
| Warden (gate-keeper) | Review độc lập PR autonomy; chặn = rollback + lesson lên não | `kit/agents/gate-keeper.md` |
| Auditor | Telemetry per ticket + audit decided_by=autonomy + báo tuần | `kit/agents/auditor.md` |
| Project bot | Executor per repo (template chung) | seed qua kit-install |

## Hết hạng

Xoá máy/org: xoá appData org + DB canonical — Brain/chi không giữ state ngoài org memory `org.brain.*` (đã xoá cùng DB).
