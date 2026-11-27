# HOI-57 (đề xuất) — 3 seam vận hành autonomy: blocked→done · cron ngủ · lane detection

Ngày: 15/11 2026 · CEO quan sát team-chat có vấn đề (22:2x) + duyệt tạo ticket
Nguồn: 3 lỗi thật trong ngày — HOI-55/56 kẹt blocked sau PR merged; poll tự giải tán (🏖 3 vòng trống); 2 captain race không tự phát hiện.

## Mục tiêu

Vòng tự động tự khép không cần sửa tay; các lane tự nhận ra nhau.

## Seam 1 — pollPrStates: blocked + PR merged → done

- `lib/autonomy-pr.mjs` monitorPrs: nhánh mới — ticket `blocked` có `pr_url` và PR state MERGED → transition `blocked→done` (sửa canTransition: thêm cạnh `blocked>done` CHỈ khi extra.dod.prMerged, fail-loud nếu thiếu).
- Test: team-db-tickets — blocked+merged → done; blocked chưa merged → vẫn blocked; thiếu dod → throw.

## Seam 2 — cron ngủ: wake khi ticket xuất hiện

- Hiện tượng: cron tự giải tán sau 3 vòng trống (🏖) → ticket Linear mới (Todo) không được import cho tới khi có tick khác đánh thức.
- Fix: khi cron giải tán, đăng ký wake-later: tick pollNow/xử lý message tiếp theo (hoặc Linear webhook nếu có) phải respawn cron TRƯỚC khi fetch. Cụ thể: seam `onTicketSourceActivity` — mỗi lần panel/app nhận sự kiện Linear (hoặc mỗi tin CEO trong room bất kỳ) → bump kv `autonomy.cron.respawn.<room>` → tick kế respawncron.
- Test: cron giải tán → bump kv → tick kế cron sống + fetch lại.

## Seam 3 — lane detection: lane mới tự khai hiện diện

- Vấn đề: 2 captain cùng room làm đè cả ngày, không tự nhận ra (chỉ lộ qua git/PR).
- Fix: captain/worker mới vào room → check kv `captain.session.<room>` (đã có từ HOI-53) + Workers REG: nếu có captain khác `ended_at IS NULL` hired <24h → post tin room `⚠️ lane captain khác đang trực (<name> @ <pane>) — xác nhận absorb hay nhượng quyền`. Mọi lane spawn (team-worker-split, host captain-loop, inline) PHẢI room-ACK đầu tiên — bin `team-chat send` đã có; fence: hook SessionStart payload kiểm `captain.session.<room>` còn TTL.
- Test: 2 registration captain cùng room → tin ⚠ xuất hiện 1 lần (kv-claim); TTL hết → không cảnh báo oan.

## DoD

- 3 seam có test; suite kit/lib xanh trừ baseline validate-wakii.
- E2E: ticket blocked+PR merged tự done trong 1 tick; cron respawn khi có ticket mới; lane 2 vào room phát tin ⚠.
- Rehash kit trên tree cuối.

## Phạm vi KHÔNG làm

- Không đổi ATTEMPTS_CAP, không đụng transitionTicket logic ngoài cạnh blocked>done, không UI panel.
