# Runbook — Secrets (Slice 0 Task 4)

## Chính sách
- Secret **không bao giờ** nằm trong code/config commit. Inject qua env lúc deploy
  (`platform/.env` — gitignored; CI secrets; orchestrator secrets).
- Gate: `pnpm lint:secrets` (gitleaks, worktree scan) chạy trong **mọi** `verify:quick`.
  Rule riêng `wakii-no-tokens-in-code` (§16.2 anti-curlirize): cấm literal
  Authorization/Bearer/token/clientSecret/apikey trong code.
- Full-history scan (`gitleaks detect --source .`) trước mỗi lần push lên remote mới.

## Việc tồn đọng (trước FIRST PUSH)
- [ ] Purge history 2 file orphan demo workflow (allowlist hiện tại che chúng):
      `git filter-repo --path .github/workflows/services-dotnet-svc.yml \
                        --path .github/workflows/services-go-svc.yml --invert-paths`
      rồi xoá 2 path allowlist history khỏi `.gitleaks.toml`.

## Thêm secret mới (quy trình)
1. Tạo giá trị (`openssl rand -base64 32`).
2. Đặt vào `platform/.env` (local) + CI/orchestrator secret (deploy).
3. Đặt tên `*_KEY|*_SECRET|*_TOKEN` — gitleaks default rules nhận diện pattern này
   để chặn nếu ai lỡ commit.
4. KHÔNG log giá trị — logger deny-by-default đã chặn structurally (conventions/03).

## Rotation (link sang doltech legacy)
Legacy doltech đang có secret cần rotate — checklist đầy đủ ở
`doltech/docs/superpowers/plans/WAKII-MASTER-PLAN.md` Appendix B và spec §7:
Auth0 M2M (m2mTokenUtil.ts:31,42) · GraphCMS JWT (gcms.config.ts) ·
graphcms-token.json · AWS AppSync · HubSpot (không còn consumer — xoá hẳn) ·
Desmos. Đây là việc của người giữ console — AI không tự rotate.
