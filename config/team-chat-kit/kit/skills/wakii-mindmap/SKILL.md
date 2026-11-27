---
name: wakii-mindmap
description: >-
  Tạo file mindmap .wakii (JSON schema v1) đúng cấu trúc viewer Wakii — schema
  từ src/shared/wakii-mindmap-types.ts, validate bằng kit/lib/validate-wakii.mjs
  trước khi ghi. Use khi: "tạo mindmap .wakii", "file mindmap cho story/db/kiến
  trúc", viewer báo file .wakii không mở được, hoặc trước khi ghi bất kỳ file
  .wakii nào.
---

# wakii-mindmap — tạo file .wakii đúng schema v1

File `.wakii` là JSON schema v1 viewer Wakii render thành diagram node-edge.
Sai cấu trúc = viewer không mở được (lỗi thật: file thiếu `rel` trên edges +
root id sai — viewer kỳ vọng node trung tâm id `epic`). Quy tắc: KHÔNG ghi file
`.wakii` trước khi validator exit 0.

## Schema bắt buộc (mirror src/shared/wakii-mindmap-types.ts)

```json
{
  "wakiiMindmap": 1,
  "meta": { "story": "...", "generatedAt": "ISO-8601", "generator": "<tên> <ver>" },
  "nodes": [{ "id": "epic", "kind": "epic", "title": "..." }],
  "edges": [{ "from": "epic", "to": "x", "rel": "contains" }],
  "evidence": [{ "node": "x", "summary": "...", "ref": "..." }]
}
```

- `wakiiMindmap` phải `=== 1`
- `meta`: `story` + `generatedAt` + `generator` bắt buộc
- `nodes`: `id` duy nhất toàn file · `kind` ∈ `epic|sf|task|step|area|file` ·
  `title` bắt buộc · `state` (tùy chọn) ∈ `pending|in-progress|done|blocked|complete`
- `kind=file` phải có `path` (repo-relative) · `kind=step` phải có `detail` (1 câu cơ chế)
- `edges`: `from`/`to` phải trỏ id tồn tại · `rel` ∈ `contains|depends-on|flows-to|impacts|writes`
- **Contract viewer layout: node trung tâm (disc) phải id `epic`**
- `evidence[].node` phải trỏ id tồn tại

## Quy trình 3 bước

1. **Sinh object** — epic làm disc trung tâm, SF/tier-0 quanh epic (edge
   `contains` từ epic), task/step/file bám SF (rel `flows-to`/`writes`/`impacts`).
2. **Validate** — BẮT BUỘC trước khi ghi:

   ```sh
   node <kit>/lib/validate-wakii.mjs <file>.wakii   # exit 0 = PASS
   ```

   Hoặc trong code: `import {validateWakiiMindmap} from '<kit>/lib/validate-wakii.mjs'`.
3. **Ghi file** — chỉ khi exit 0. Exit 1 in lỗi cụ thể từng dòng — sửa rồi
   validate lại, không ghi file lỗi.

## Hướng dẫn kind/rel/tier

- `epic` (1 node duy nhất, id `epic`) → `sf` (tier 0 = vòng trong nhất) →
  `task`/`step` → `file` (lá, `path` trỏ file thật)
- Quan hệ: `contains` (cha–con), `flows-to` (luồng tuần tự), `depends-on`
  (phụ thuộc), `impacts` (tác động cross-area), `writes` (node–file)
- Fixture mẫu sống: `docs/superpowers/mindmaps/team-chat-db-schema.wakii`
