// DEMO FLOW tests (TDD — viết TRƯỚC khi có implementation, CEO demo 15/11).
// Chạy: node resources/plugins/launch/wakii.team-chat/kit/tests/demo-flow-tests.mjs
// Case: (1) text rỗng → từ chối, (2) text thường → payload {from, role, text}
// nhãn 🧪 DEMO FLOW:, (3) text >200 ký tự → cắt còn 200.
import assert from 'node:assert/strict';
import { buildDemoMessage } from '../lib/demo-flow.mjs';

// 1. text rỗng → từ chối (throw)
let rejected = false;
try {
  buildDemoMessage('');
} catch {
  rejected = true;
}
assert.equal(rejected, true, 'text rỗng phải bị từ chối (throw)');

// 1b. text chỉ whitespace → từ chối
rejected = false;
try {
  buildDemoMessage('   ');
} catch {
  rejected = true;
}
assert.equal(rejected, true, 'text whitespace phải bị từ chối (throw)');

// 2. text thường → payload đúng format
const msg = buildDemoMessage('chào demo', 'weaver');
assert.deepEqual(msg, {
  from: 'weaver',
  role: 'worker',
  text: '🧪 DEMO FLOW: chào demo',
});

// 2b. không truyền from → mặc định worker
const msgDefault = buildDemoMessage('chào demo');
assert.equal(msgDefault.from, 'worker');
assert.equal(msgDefault.role, 'worker');

// 3. text >200 ký tự → cắt còn 200
const long = 'x'.repeat(250);
const msgLong = buildDemoMessage(long);
assert.equal(msgLong.text.length, '🧪 DEMO FLOW: '.length + 200);
assert.ok(msgLong.text.startsWith('🧪 DEMO FLOW: '));

console.log('PASS demo-flow-tests: 5/5 (rỗng, whitespace, format, from mặc định, cắt 200)');
