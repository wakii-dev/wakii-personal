// DEMO FLOW — build payload cho lệnh `team-chat demo <text>` (CEO demo 15/11).
// Post 1 tin nhãn 🧪 DEMO FLOW: vào room (role worker, kind text) để chứng minh
// đúng flow TDD: test ĐỎ trước (tests/demo-flow-tests.mjs), code sau.
export function buildDemoMessage(text, from = 'worker') {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) {
    throw new Error('demo: text rỗng — dùng: team-chat demo "<text>"');
  }
  // Cắt còn 200 ký tự (đúng spec demo-flow).
  const body = trimmed.length > 200 ? trimmed.slice(0, 200) : trimmed;
  return { from, role: 'worker', text: `🧪 DEMO FLOW: ${body}` };
}

// CLI mode (bin team-chat gọi): node demo-flow.mjs <text> [from] → in JSON payload
// ra stdout; text rỗng → exit 1 kèm lỗi stderr để bin fail-loud.
if (import.meta.url === `file://${process.argv[1]}`) {
  const text = process.argv[2] ?? '';
  const from = process.argv[3] ?? 'worker';
  try {
    process.stdout.write(JSON.stringify(buildDemoMessage(text, from)));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
