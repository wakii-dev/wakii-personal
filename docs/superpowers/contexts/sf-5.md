# SF-5 Context Pack — ⌘K Inline AI edit (agent-CLI)
> Đọc file này THAY VÌ tự tổng hợp. Epic spec: `docs/superpowers/specs/2026-09-21-editor-vscode-parity-design.md`. Bracket: `docs/superpowers/brackets/fi478-editor-vscode-parity.md`. Design: none — widget nhỏ trong editor, follow STYLEGUIDE. Tier 3 — SAU checkpoint SF-6. Reference feel: Cursor ⌘K (preview → accept/reject, không auto-apply).

## Spec slice (chỉ phần SF-5 chịu trách nhiệm)
1. **Probes TRƯỚC CODE (exit artifact bắt buộc)**: (a) `claude -p` cold/warm latency local; (b) agent CLI presence/auth + cold-start trên SSH host. Artifact = báo cáo số đo ms từng host + verdict presence/auth + **quyết định enable / disabled-with-message** ghi vào pack này (append). Host thiếu CLI → feature disabled với message rõ, KHÔNG crash.
2. ⌘K binding trong editor scope (terminal policy — terminal focus thì ⌘K đi vào terminal).
3. Prompt widget inline tại selection; capture `(fileContent, selectionRange)` làm **base snapshot** lúc mở.
4. Agent invocation qua **agent CLI headless** (pattern `source-control-remote-generation.ts` local+SSH / `agent-launch.ts` structured streaming, capability-gated) — **KHÔNG provider-direct, KHÔNG API key mới** [QĐ-2].
5. Diff preview inline tại range (reuse Monaco diff infra).
6. **[DRIFT-RULE QĐ-9] Accept-time revalidation**: lúc Accept re-read buffer; `(buffer, range)` ≠ base → KHÔNG ghi → conflict state với 2 lựa chọn "Apply lại (re-generate)" / "Hủy". External write trên disk trong preview (external-watch event) → hủy preview tự động + thông báo, KHÔNG BAO GIỜ ghi đè disk mới.
7. Accept đi qua **batch-write service của SF-3** (stale-check + self-write + byte-preserve có sẵn) — zero giả-banner.
8. Cancel giữa stream: dừng stream, file nguyên vẹn byte-for-byte, focus về editor.
9. Job hiện trong **agent-status store** (single store, hook server) — KHÔNG tạo kênh status song song (`docs/reference/agent-status-store.md`).
10. Timeout + error i18n; WATCH: task "diff preview + range mapping" và "accept-reject-cancel + drift flow" là nặng nhất epic — sẵn sàng split nếu overrun.

## Touch map (files SF-N tạo/sở hữu)
- Sở hữu: ⌘K surface components mới trong `src/renderer/src/components/editor/`, `monaco-editor-input-bindings.ts` extension (⌘K entry — coordinate: SF-4 KHÔNG đụng file này), agent invocation bridge mới (pattern theo `src/main/text-generation/`), agent-status integration (write vào store qua producer pattern chuẩn — đọc `docs/reference/agent-status-store.md` TRƯỚC).
- READ-ONLY (CONSUME): batch-write service (SF-3), `editor-self-write-registry.ts`, external-watch hooks, `shared/agent-status-*` types.
- KHÔNG đụng: MonacoEditor.tsx core render (chỉ input bindings), viewers, explorer, search, palette.

## ACCEPTANCE (user-visible)
- Chọn 1 hàm, ⌘K, gõ "thêm JSDoc + đổi tên biến cho rõ nghĩa" → sau vài giây diff preview hiện inline.
- Accept → ghi qua self-write, editor không hiện banner "file changed on disk"; Reject/Cancel → file nguyên vẹn byte-for-byte.
- Trong lúc preview, gõ thêm vào buffer → Accept → conflict state "Apply lại / Hủy", không ghi đè im lặng.
- File bị đổi ngoài (disk) trong lúc preview → preview tự hủy + thông báo.
- SSH worktree: ⌘K chạy agent trên execution host (hoặc disabled message nếu probe thấy thiếu CLI).
- Job xuất hiện trong sidebar agent status khi đang chạy.

## Boundary (KHÔNG làm)
- KHÔNG Tab autocomplete (out-of-scope cứng — hypothesis latency; nếu probe chứng minh ngược → story riêng).
- KHÔNG ⌘L chat / @-mentions (không trong epic này).
- KHÔNG auto-apply bất kỳ edit nào — luôn preview.
- KHÔNG lưu API key hay gọi provider trực tiếp.
