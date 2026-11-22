// exams-diff.ts — nightly reconciliation runner (S3a T6 Step 2 — master plan
// §16). So count + sample field-level giữa DB mới (schema `exams`) và legacy
// (qua bridge) → 1 row vào exams.reconciliation_results + JSON ra stdout.
//
// Exit code: 0 = ok | skipped (bridge chưa cấu hình — local default, honest)
//            1 = drift (ALERT — Sentry wiring ở staging)
//            2 = error (DB/bridge lỗi)
// Cron (compose/staging): `0 2 * * * pnpm --filter exams-svc reconcile`.
// Runbook: docs/runbooks/s3a-cutover.md §Exit gate — zero-diff 2 tuần liên tiếp.
import { randomUUID } from 'node:crypto';

import { createDb, closeDb } from '../../services/exams-svc/src/db/client.js';
import { HttpLegacyBridge } from '../../services/exams-svc/src/sync/legacy-bridge.js';
import { diffAttempts, runReconciliation } from '../../services/exams-svc/src/sync/reconciliation.js';
import { DrizzleSyncStore } from '../../services/exams-svc/src/sync/stores.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim() || '';
  if (!databaseUrl) {
    // JSON log (conventions/03) — không qua pino vì CLI standalone.
    console.log(JSON.stringify({ level: 'error', msg: 'DATABASE_URL trống — exams-diff cần DB mới', status: 'error' }));
    process.exit(2);
  }
  const bridgeUrl = process.env.EXAMS_LEGACY_BRIDGE_URL?.trim() || '';
  const bridge = bridgeUrl ? new HttpLegacyBridge(bridgeUrl, process.env.EXAMS_LEGACY_BRIDGE_TOKEN?.trim() || undefined) : null;
  if (!bridge) {
    console.log(JSON.stringify({ level: 'warn', msg: 'EXAMS_LEGACY_BRIDGE_URL trống — reconciliation sẽ SKIP (local default)' }));
  }

  const db = createDb(databaseUrl);
  try {
    const store = new DrizzleSyncStore(db.db);
    const row = await runReconciliation({
      newCounts: () => store.newCounts(),
      legacyCounts: async () => (bridge ? bridge.counts() : null),
      sampleDiffs: async (limit) => {
        if (!bridge) return [];
        const fresh = await store.recentAttempts(limit);
        const legacy = await bridge.sampleAttempts(limit);
        return diffAttempts(fresh, legacy);
      },
      persist: (r) => store.insertReconciliationResult(r),
      log: (level, msg, fields) => console.log(JSON.stringify({ level, msg, ...fields })),
    }, { id: randomUUID() });

    console.log(JSON.stringify(row, null, 2));
    process.exitCode = row.status === 'drift' ? 1 : row.status === 'error' ? 2 : 0;
  } finally {
    await closeDb(db);
  }
}

main().catch((err: unknown) => {
  console.log(JSON.stringify({
    level: 'error',
    msg: 'exams-diff crashed',
    err: err instanceof Error ? err.message : String(err),
  }));
  process.exit(2);
});
