# TOOLS — tool cho bots của tổ chức (đề xuất, chờ owner duyệt)

> Trạng thái: **PROPOSAL** — 4 quyết định đánh dấu `[CHỜ DUYỆT]` chưa chốt.
> Khi duyệt xong: manifest `tools:` vào bots.yaml + `setup-tools.sh` + luật
> validator, file này thành tài liệu tham chiếu.

## 1. Khung 5 lớp

Bot cần tool ở 5 lớp, từ trong ra ngoài — chỉ lớp 2 và 3 cần dựng thêm:

| Lớp                        | Gì                                                                                                                                        | Trạng thái              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **L1 Nội sinh**            | Bash/Read/Grep · orca CLI (`bot reply`, `memory`, `worker-start --on`, `repo`, `worktree`) · Home Chat + mail + automations (digest/cron) | ✅ runtime cho sẵn      |
| **L2 MCP theo bot**        | `orca bot tools add --bot <name> --url <mcp-url> \| --command "<start>"` — mỗi bot có tool riêng, least privilege theo vai                | 🔨 cần manifest + setup |
| **L3 CLI trong container** | cài vào image máy con (như claude CLI đã làm): scanner, browser tools                                                                     | 🔨 chọn theo vai        |
| **L4 Orca-native**         | browser nhúng (snapshot/click/screenshot), terminal, federation RPC                                                                       | ✅ có sẵn — chỉ wire    |
| **L5 Internal org**        | ticket DB, spend ledger, roster — RPC nội bộ org-chat                                                                                     | 📅 Phase 1              |

## 2. Tool per-bot (bảng đề xuất)

| Bot                           | Tool                                                  | Lớp   | Vì sao                                                               |
| ----------------------------- | ----------------------------------------------------- | ----- | -------------------------------------------------------------------- |
| **captain**                   | GitHub MCP · Linear MCP · web-search MCP              | L2    | ticket sync (gap spec §11) · tra context quyết định                  |
| **warden**                    | semgrep MCP · docker (Bash)                           | L2+L3 | security scan + re-run verify stack thật                             |
| **scout**                     | web-fetch MCP                                         | L2    | tra docs/API ngoài repo (read-only)                                  |
| **impact-analyst**            | — (đủ L1)                                             | L1    | git + grep đủ cho touch map                                          |
| **spec-critic / plan-critic** | —                                                     | L1    | thuần phân tích text/DAG                                             |
| **designer**                  | **Figma MCP**                                         | L2    | `get_design_context` — đọc design thật, không đoán                   |
| **design-system**             | Figma MCP                                             | L2    | đối chiếu design ↔ token main.css                                    |
| **bug-hunter**                | **Burp MCP** · HackerOne MCP · nuclei/subfinder/httpx | L2+L3 | bundle BugHunter thiết kế cho Burp MCP; scanner chạy trong container |
| **mason / dev**               | GitHub MCP                                            | L2    | đọc issue/PR context khi viết code/test                              |
| **reviewer**                  | GitHub MCP                                            | L2    | post review comment đúng thread                                      |
| **e2e**                       | — (browser L4 đủ) + docker Bash                       | L4    | đã có — không thêm                                                   |
| **forge**                     | docker/podman MCP · cloud API MCP                     | L2    | deploy, observability                                                |

## 3. Bốn quyết định `[CHỜ DUYỆT]`

### 3.1 Manifest tool ở đâu?

**Đề xuất:** mở rộng `bots.yaml` — field `tools:` per bot (cùng pattern
`skills:` / `agent:` đã chạy tốt):

```yaml
- name: designer
  machine: hub
  tools:
    - figma-mcp # khai báo trong mục mcp_servers: dưới defaults
```

Kèm `mcp_servers:` registry (tên → url/command + mô tả) — thêm MCP = 1 dòng.
`setup-tools.sh` đọc manifest gọi `orca bot tools add`. Validator thêm luật
[6]: bot khai tool mà registry thiếu → FAIL.

### 3.2 MCP chạy ở đâu cho bot máy con?

Container phải ĐẠT ĐƯỢC MCP server. Ba lựa chọn:

- (a) MCP chung ở hub, container gọi qua LAN — đơn giản, tập trung
- (b) MCP riêng trong từng container — cô lập, image phình
- (c) **hybrid (đề xuất)** — tool tổ chức dùng chung (Figma, GitHub, Linear)
  ở hub; tool gắn máy (Burp cho bug-hunter) chạy trong container của máy đó

### 3.3 Ranh giới an toàn bug-hunter

Burp + scanner CLI là năng lực tấn công thật. **Đề xuất:** KHÔNG mặc định
trong image — install-on-demand qua `setup-tools.sh --engagement` khi có
engagement frame được duyệt (đúng tinh thần ủy quyền trong SOUL), gỡ sau
engagement.

### 3.4 Token/key quản lý đâu?

MCP cần API key (GitHub, Figma, Burp). **Đề xuất:** vào secrets store của
orcad (`~/.orca` — container đã có sẵn, mode 0700) qua luồng `bot tools add`;
**KHÔNG** đưa vào compose `environment` (tránh lộ qua `docker inspect`) và
không bao giờ vào repo.

## 4. Triển khai sau khi duyệt (thứ tự)

1. `bots.yaml`: thêm `mcp_servers:` registry + `tools:` per-bot
2. `setup-tools.sh`: idempotent — check tool đã có (bot tools list) → add thiếu
   · `--engagement` cho bộ bug-hunter · `--check` mode cho validator/CI
3. `validate-routing.py`: luật [6] tool↔registry khớp
4. Dockerfile: chỉ thêm CLI L3 không nhạy cảm (không có gì mặc định — chờ 3.3)
5. `verify-install.sh`: mục 8 — MCP reachable (hub ↔ LAN), tool per bot khớp manifest

## 5. Nguyên tắc xuyên suốt

- **Least privilege theo vai**: bot chỉ có tool vai nó cần — reviewer không có
  deploy, forge không có Figma; bổ sung tool = commit manifest, không add tay
- **Tool khai báo thì phải reachable**: validator/doctor kiểm, không để tool chết
  nằm trong config
- **Secret không chạm repo/compose**: chỉ qua secrets store của runtime
- **Tool tấn công chỉ tồn tại khi có ủy quyền**: engagement-scoped, có ngày hết
