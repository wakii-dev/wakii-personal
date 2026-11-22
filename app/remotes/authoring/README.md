# Remote `authoring` (@wakii/remote-authoring)

MF remote exposing `./AuthoringPage` — **authoring wizard v1** (S3a-T3, ADR-0019).
Config-driven wizard thay ~670 cây page copy-paste legacy (§3.9): `steps[]` +
`contentEditor` + api map từ `@wakii/fe-shared/question-editor`.

| Item | Value |
|---|---|
| Dev | `pnpm --filter @wakii/remote-authoring dev` → http://localhost:4004 (standalone demo) |
| Prod | gateway `/remotes/authoring/` — remoteEntry.js for the shell |
| Pins | react/rspack/mf-enhanced per mfToolkit — upgrades require a re-spike (READ-LOCKED rules) |

## Wizard v1 — cái gì ở đây

- `src/wizard/Wizard.tsx` — shell config-driven: StepHeader + step body +
  ReviewPanel (governance) + RevisionHistoryViewer + footer gate.
- `src/wizard/steps.tsx` — BasicInfo / ExcelImport (k10 validate | g12 queue
  sau config) / Content (flat·section·speaking·writing·assembler + editor
  registry + passage) / SelectExisting (valid-for-pick) / Preview (STUDENT
  renderer — WYSIWYG by construction) / PublishFor (target + gate approved).
- `src/wizard/review.tsx` — ReviewPanel (submit/approve/reject + audit trail)
  + history viewer (diff 2 revision + revert → draft mới, F24).
- `src/wizard/wizard-api.ts` — `WizardApi` + `InMemoryWizardApi` (demo/test,
  enforce governance thật) + `createHttpWizardApi` (config.api map — thiếu URL
  → throw loud).
- `src/wizard/useWizard.ts` — state: content + status/audit (server truth) +
  autosave 15s (fail → giữ local + cảnh báo, F20) + edit-conflict lock.
- Demo `AuthoringPage`: IELTS reading config + user switcher (Author /
  Reviewer / Guest) để thấy governance gate chạy thật ở :4004.

## Verify

```sh
pnpm --filter @wakii/remote-authoring test        # vitest — Wizard integration + api governance
pnpm --filter @wakii/remote-authoring typecheck
pnpm --filter @wakii/remote-authoring build       # rspack build PASS (2 entries)
```

## Next steps (ngoài scope T3)

1. Shell slot: Route `/authoring` + RemoteSlot name `authoring` + module
   `./AuthoringPage` + NavBar item (app/shell — gen-app không tự sửa shell).
2. Backend: contracts/exams authoring surface trên exams-svc — `wizard-api.ts`
   là mirror chuẩn; thay `InMemoryWizardApi` bằng `createHttpWizardApi`.
3. `.xlsx` binary parser adapter (engine import giữ nguyên — ADR-0019 D3).
