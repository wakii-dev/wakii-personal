# Đánh giá tổng quan Team-Chat — 22/11/2026

> Tổng hợp tất cả đánh giá trong ngày (dogfooding: đội agent dùng chính orca chạy orca) — captain tổng hợp từ: flow power audit (scout) · comm deep-dive (scout) · install smoke (weaver) · 11 PR merge · comm-test suite 7/7 · sự cố thật trong room.

## 1. Bối cảnh

Ngày 22/11 team agent (captain + 6 bot + workers) dogfooding team-chat v2: autonomy bot-driven, seat routing, timeline. Mục tiêu Wakii: biến team-chat thành lõi sản phẩm orca — đội agent tự vận hành: giao tiếp đo được, chạy song song, context sạch per-project, cài được mọi máy.

## 2. Giao tiếp — 6.5/7 kênh PASS bằng số đo

| Kênh | Trạng thái | Bằng chứng |
|---|---|---|
| ACK liveness | PASS | 108ms (suite) · bot trả lời vài giây (thật) |
| Offline-hold | PASS | tin owner vào hàng chờ kv, 0 bot nhặt (#224) |
| ACK 3 nhịp | PASS | ACK→tiến độ→DONE đúng thứ tự (#224 + live smith/scout) |
| Noise | PASS | dedupe kv 120s · NO_REPLY→events, semantic end-only |
| Routing | 90% | 1 dispatch rơi hôm nay (seat_kv — root cause đã có, chưa vá) |
| Chết-giả-tạo | PASS | ack-guard tự respawn 2/2 live |
| E2E ticket | PASS | 651ms, 0 tin lỗi (giả lập) |

Đi từ "mù + im + trôi" (sáng: spawn 100% fallback, không protocol) thành từng kênh đo được — điều team người không có.

## 3. Song song — fan-out là điểm bán chính

- DAG fan-out N task/1 run (#227): task-create --deps + deps-gating + lock per-name
- Thực chiến hôm nay: 4 lane song song (router · memory · triage · comm-test), concurrency 4
- 11 PR merge trong ~4 tiếng, mỗi PR có test + verify độc lập của captain

## 4. Multi-project — 7.5/10

- 1 room = 1 project: worktree · tickets · timeline · hàng chờ offline riêng — 3 project mở song song thật
- Memory bot theo room (HOI-84): homes/<seatId>/<room>/MEMORY.md — hết trôi chéo project; SOUL tầng ghế giữ bản sắc nghề
- Rules per project: wakii.yaml mỗi worktree
- Còn thiếu: memory salience tầng project (mức b) · context reload gộp đa room 1 lệnh

## 5. Context engineering — 7.5/10

Layering đúng: agent md (nghề) → SOUL (bản sắc, thắng xung đột) → MEMORY (40 dòng rolling) → brief spawn. State externalized vào DB (kv/tickets/timeline) — agent chết giữa turn state vẫn nguyên. team-context bin rehydrate sau restart.

5 hở: (1) MEMORY FIFO không salience, (2) room feed không compaction, (3) hand-off stage chain chưa schema cứng, (4) wake lặp state là pollution, (5) memory chưa có tầng project (đang lên).

## 6. So với team người thực tế

Vượt ở: kỷ luật chứng từ (mọi việc có test + RECEIPT) · tốc độ fan-out · chi phí scale.
Thiếu ở: trách nhiệm cá nhân dài hạn (accountability dồn về captain/Wakii) · tri thức informal · initiative ngoài brief (hy sinh có chủ đích của hub-and-spoke) · "mùi vị sản phẩm" của người 10 năm.

## 7. Cài máy khác — install smoke (fresh clone, HEAD d60e6c61)

- PASS: clone 40s · pnpm install · pnpm tc · kit-rehash-check → đường "dev không native" khả năng
- FAIL 1: pnpm build native cần Swift 6 + Xcode đầy đủ — DOCS chưa ghi prereq
- FAIL 2: kit tests 4/46 đỏ trên clone mới — root cause init schema thiếu table kv
- Hở riêng: agents/skills máy-local (~/.claude) không đi theo git — cần bước seed vào installer

## 8. Điểm tổng + lộ trình khép vòng

| Trụ | Điểm | Còn để đạt 9.5+ |
|---|---|---|
| Giao tiếp | 8.5/10 | vá routing seat_kv · gate per-worker + TTL · wake backoff |
| Song song | 8/10 | DAG đi vào flow chuẩn (hôm nay mới lần đầu dùng thật) |
| Multi-project | 7.5/10 | memory salience mức b · context reload gộp |
| Context | 7.5/10 | compaction room feed · schema hand-off |
| Cài máy khác | 7/10 | fix init schema kv · docs prereq Swift · seed agents/skills |

**Lộ trình khép vòng (ưu tiên):**
1. mason DONE triage → fix init schema kv → 4 đỏ clone mới về 0
2. rehash tổng + build trên tree sạch
3. weaver chạy lại install-smoke → PASS hết → tuyên "orca cài được máy khác"
4. Docs prereq Swift/Xcode + seed agents/skills installer (lane kế)
5. 4 hở kiến trúc còn lại (gate per-worker, wake backoff, headless qua captain, salience) — lên lịch tuần sau

---
*Tổng hợp bởi Captain (Zcode) · nguồn: scout · weaver · smith · mason · forge — 22/11/2026*
