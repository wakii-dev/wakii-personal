#!/usr/bin/env node
/**
 * Validate learner-behavior golden fixtures against the md contract
 * (contracts/events/learner-behavior-events.md). Machine-check half of the
 * md-convention: envelope + required payload fields + closed type enum.
 * Runs in verify:quick via `pnpm test:learner-events`. Zero deps.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'contracts', 'events', 'fixtures', 'learner-behavior');

const REQUIRED = {
  'attempt.started': ['attemptId', 'userId', 'testId', 'vertical'],
  'answer.changed': ['attemptId', 'userId', 'questionId', 'semantic'],
  'answer.skipped': ['attemptId', 'userId', 'questionId'],
  'section.moved': ['attemptId', 'userId', 'fromSection', 'toSection'],
  'explanation.viewed': ['attemptId', 'userId', 'questionId'],
  'audio.replayed': ['attemptId', 'userId', 'mediaRef', 'replayNo'],
};
const SEMANTICS = new Set(['S1', 'S2', 'S3', 'S3R', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10', 'S11', 'S12']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const errors = [];
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

for (const f of files) {
  const ev = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const where = `${f}: `;
  if (ev.schemaVersion !== 1) errors.push(where + 'schemaVersion phải = 1');
  if (!UUID.test(ev.id ?? '')) errors.push(where + 'id phải là UUIDv4');
  if (!RFC3339.test(ev.occurredAt ?? '')) errors.push(where + 'occurredAt phải RFC3339 UTC');
  const type = ev.type;
  if (!(type in REQUIRED)) errors.push(where + `type "${type}" ngoài enum đóng — mở PR vào md contract`);
  if (type !== f.replace('.json', '')) errors.push(where + 'tên file phải trùng type');
  const req = REQUIRED[type] ?? [];
  for (const k of req) {
    if (ev.payload?.[k] === undefined) errors.push(where + `payload thiếu field bắt buộc "${k}"`);
  }
  if (type === 'answer.changed' && ev.payload?.semantic && !SEMANTICS.has(ev.payload.semantic)) {
    errors.push(where + `semantic "${ev.payload.semantic}" không thuộc 12 semantics chuẩn (§21.1)`);
  }
}

if (files.length !== Object.keys(REQUIRED).length) {
  errors.push(`thiếu fixture: có ${files.length}/${Object.keys(REQUIRED).length} types`);
}

if (errors.length) {
  console.error('✖ learner-behavior fixtures:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ learner-behavior fixtures: ${files.length}/${Object.keys(REQUIRED).length} types hợp lệ (envelope + required + enum đóng)`);
