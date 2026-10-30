# @wakii/fe-shared/auth-client — S2 auth client (cookie + memory)

Client đăng nhập surface `/api/auth/v1/*` của auth-svc (S2-T4 — master plan §15
Slice 2 Task 4). Consumed **QUA SOURCE** như toàn bộ fe-shared (subpath export,
precedent `./question`).

## Hiệp ước storage (token-contract.md §9, auth.yaml v0.4.0)

| Token | Ở đâu | Ai set |
|---|---|---|
| Access JWT (15m, `iss=wakii-auth`) | **Memory** (`globalThis` — chia sẻ xuyên bundle MF) | client sau login/refresh |
| Refresh (30d) | **httpOnly cookie `wakii_rt`** (`SameSite=Lax; Secure; Path=/api/auth/v1`) | auth-svc Set-Cookie |

- FE **không bao giờ** ghi token vào localStorage (§14.1-3). `authTokenStorage`
  chỉ ĐỌC legacy `bp.jwt` khi memory rỗng (standalone remote dev, tổng tích
  chuyển tiếp) — đọc-only, hết dần khi legacy decommission (S6).
- Mọi request `credentials: 'include'` — cookie đi kèm qua gateway (same-origin)
  hoặc CORS `credentials:true` dev-native.
- `refresh()` là single-flight: N caller đồng thời → 1 POST (rotation CAS strict
  coi call thứ 2 với token cũ là reuse → revoke-all).

## Sử dụng

```ts
import { createAuthClient, authTokenStorage } from '@wakii/fe-shared/auth-client';

export const auth = createAuthClient({ baseUrl: __API_BASE_URL__, fetchImpl: timeoutFetch(15_000) });

// login → access token vào memory, user trả về cho redux session slice
const user = await auth.login(email, password);

// re-hydrate session khi load app (redux thunk bootstrapSession)
const user = await auth.refresh(); // 401 → anonymous

// logout — revoke server-side qua cookie + clear memory + dọn legacy localStorage
await auth.logout();

// fe-shared ApiClient ăn thẳng adapter (Authorization từ memory)
const api = new ApiClient({ baseUrl, tokenStorage: authTokenStorage });
```

## Vi sao memory nằm trên `globalThis`

fe-shared KHÔNG phải MF shared singleton — mỗi bundle (shell + remote) có module
instance riêng, nhưng cùng JS realm. `globalThis` là điểm chia sẻ duy nhất giữa
các instance, nên remote (tasks/activity/…) đọc được access token của shell mà
không cần đổi cấu hình MF. Khi client-contract centralized (§14.1-1) + cookie
presence-check ở gateway (§14.1-3 đích), cơ chế này retired cùng token-in-JS.
