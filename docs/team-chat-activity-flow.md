# Team-Chat — Sơ đồ hoạt động (flow chart)

> Cập nhật 22/11/2026 — sau Autonomy v2 (bot-driven) + Ticket Timeline (HOI-76) + WIP Milestone (HOI-77) + Room resolve theo seat (HOI-78). Vẽ bằng mermaid — xem tại bất kỳ viewer hỗ trợ mermaid (GitHub, VS Code, Wakii panel).

## 1. Vòng đời ticket chạy từ Autonomy (tổng quan)

```mermaid
flowchart TD
    A[Linear project wakii-ade] -->|"poll mỗi 2 phút"| B[(tickets DB - queued)]
    B --> C{decideTick<br/>mỗi ~7'}
    C -->|đọc priority + DAG<br/>chỉ claim unblocked| D{Captain online?}
    D -->|có| E[idle - không spawn]
    D -->|không| F{status = queued<br/>+ chưa có marker<br/>hand-off stage này?}
    F -->|có| G["Tin hand-off từ sender autonomy<br/>@bot nhiệm vụ HOI-xx room #orca"]
    F -->|"không<br/>(kv marker ticket:status)"| C
    G --> H[Router whitelist 'autonomy'<br/>hand-off ghế bot theo seat map]
    H --> I[BOT TURN<br/>load SOUL + MEMORY của bot]
    I -->|giữa turn| I1[🔧 milestone ngắn<br/>mỗi khi đổi giai đoạn]
    I --> J[Bot làm trong worktree room<br/>nhánh riêng · test · commit]
    J --> K[Mở PR - KHÔNG tự merge]
    K --> L{Captain verify độc lập}
    L -->|PASS| M[merge PR → ticket done]
    L -->|cần sửa| N[bot sửa theo review<br/>attempts +1]
    N -->|attempts = 2| O[ticket BLOCKED<br/>hỏi Captain]
    N --> J
```

## 2. Chuỗi bot theo stage (state-driven qua decideTick)

```mermaid
flowchart LR
    S0[queued] -->|claim CAS| S1[planning]
    S1 -->|hand-off @scout| SC[SCOUT<br/>phân tích / impact]
    SC -->|status planning ổn| S2[building]
    S2 -->|hand-off @forge| FO[FORGE<br/>code + PR]
    S2 -->|PR mở / status đổi| S3[review]
    S3 -->|hand-off @warden| WA[WARDEN<br/>review độc lập P0/P1/P2]
    S3 -->|verdict xong| S4[pr_open]
    S4 -->|hand-off @mason| MA[MASON<br/>test trước done]
    S4 -->|Captain - khâu người duy nhất| S5[done]
    S2 -. redo cần sửa .-> S2R[attempts +1]
    S2R -->|>= 2| SB[BLOCKED]
```

Mỗi transition = 1 tin hand-off từ sender `autonomy` (marker kv `handoff.<room>.<ticketId>:<status>` chống trùng). KHÔNG bot @-mention bot — anti-loop: chain là state-driven qua DB.

## 3. Đường đi 1 tin nhắn (send → room → panel)

```mermaid
flowchart TD
    A[Caller: team-chat send<br/>bot / captain / machine] --> B{Có --channel?}
    B -->|có| C["norm_room<br/>bóc # đầu id"]
    B -->|không| D{default_room HOI-78}
    D -->|1| E[Seat đăng ký<br/>ORCA_AGENT_PANE → workers DB]
    D -->|2| F[Room tin cuối caller đã gửi]
    D -->|3| G["Room open mới nhất<br/>bỏ room ma #"]
    E --> H[DB SQLite team-chat.db<br/>fence cảnh báo nếu room lệch seat]
    F --> H
    G --> H
    C --> H
    H --> I[(messages + events + tickets<br/>trigger v13 ghi timeline tự động)]
    I -->|tick 2s| J[Slot team.chat.roomStatus<br/>tickets · timeline · live workers]
    I -->|tail| K[Slot team.chat.tail]
    J --> L[Panel Wakii<br/>chip 🎟 vòng đời · chip LIVE bot<br/>card ticket + history gộp event]
    K --> L
```

## 3b. Timeline ticket (HOI-76) — nguồn sự thật là DB, không tin rời

```mermaid
flowchart LR
    W1[Writer nào đó đổi<br/>tickets.status] -->|AFTER UPDATE trigger v13| E[(events<br/>kind = ticket.timeline)]
    W2[Bin sink: team-chat timeline<br/>ID stage --actor --note] --> E
    W3[claim / done-card /<br/>hand-off host] --> E
    E -->|SELECT room cap 300| S[Slot roomStatus.autonomy.timeline]
    S --> P[Panel: card ticket<br/>⏱ stage · actor · note sort theo ts]
    S --> P2[Chip 🎟 ID · status · N mốc]
    Q[Captain hỏi ticket X đến đâu?] --> R[team-chat timeline ID<br/>1 lệnh - hết query SQL tay]
```

## 4. Spawn worker (team-orch) + supervision

```mermaid
flowchart TD
    A[team-orch dispatch / worker-start] --> B{Pre-flight<br/>REG stale · grid đầy · lock 1-dispatch}
    B --> C[Split pane từ captain<br/>worker ngồi chung tab room]
    C --> D["orchestration worker-start<br/>ARGS đã bóc cờ LOCAL<br/>--room · --require-plan-approval<br/>--task chỉ id trần"]
    D -->|nhận| E[REG đăng ký · RECEIPT spawned<br/>dispatchId + plan-gate nếu PLAN]
    D -->|từ chối| F[fallback ghế grid<br/>RECEIPT fallback + brief trực tiếp<br/>3 lần thử + verify delivered]
    E --> G["Worker turn<br/>plan-gate: [PLAN] chờ RECEIPT gate CLOSED"]
    F --> G
    G --> H[Watchdog<br/>IDLE-WARN 30' · STUCK 45' · ACK-guard]
    H -->|worker im lặng| I[crew-recovery ladder<br/>state → peek → respawn → stop]
    J[Panel chip LIVE<br/>dot xanh <10ph / cam <20ph / đỏ >=20ph] --> K[workers DB<br/>hired_at + tin cuối mỗi bot]
```

## 5. Các lớp phòng lỗi đã tích lũy (22/11)

```mermaid
flowchart LR
    subgraph Lỗi thật hôm nay
        A1["Unknown flag --require-plan-approval<br/>7/7 spawn rơi fallback"]
        A2["--task nhiều dòng PROJECT CARD<br/>task_not_found"]
        A3["Room ma #orca - DONE rơi nhầm room ×3"]
        A4[Hand-off trùng - bot giữ ticket vẫn bị dispatch]
        A5[Default room đoán theo thời gian<br/>DONE rơi wakii-site]
    end
    subgraph FIXED["Fix đã merge"]
        B1["#211 bóc cờ LOCAL khỏi orchestration"]
        B2["#212 --task → id trần"]
        B3["#211 norm_room + default-picker bỏ ma"]
        B4["#219 kv marker ticket:status"]
        B5["#218 default_room seat → history → newest"]
    end
    A1 --> B1
    A2 --> B2
    A3 --> B3
    A4 --> B4
    A5 --> B5
    B3 --> C[Deployment: bins ~/.claude/bin<br/>phải sync từ repo kit sau merge]
```

## Thành phần hệ thống

| Thành phần               | Vai                                                         | Nơi sống                  |
| ------------------------ | ----------------------------------------------------------- | ------------------------- |
| `tickets` DB             | hàng đợi ticket autonomy + lifecycle                        | team-chat.db              |
| `events` + trigger v13   | timeline vòng đời (nguồn sự thật)                           | team-chat.db              |
| `team-chat` bin          | send/read/timeline/plan/claim/done — room resolve seat      | kit/bin → ~/.claude/bin   |
| `team-orch` bin          | spawn worker + dispatch + gate + RECEIPT                    | kit/bin → ~/.claude/bin   |
| Autonomy cron (v2)       | poll + decideTick + hand-off bot-driven                     | src/main/team-chat        |
| Router seat map          | route `@bot` → ghế đúng                                     | bot-mention-tick-section  |
| Panel Wakii              | chip LIVE · chip 🎟 timeline · card ticket · Mission Control | panel.html (plugin)       |
| Watchdog + crew-recovery | IDLE/STUCK/ACK + ladder hồi phục                            | team-chat-worker-watchdog |
| Captain                  | verify độc lập + merge — khâu người duy nhất                | pane captain room         |
