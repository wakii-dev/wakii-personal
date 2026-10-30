// export-firebase.ts — Firebase Auth → NDJSON export (master plan §15 Task 2, Step 1).
// Tool di trú one-time — R2: CHẠY TRÊN COPY/staging TRƯỚC KHI đụng prod (rehearsal
// runbook: docs/runbooks/s2-auth-rehearsal.md). Mỗi trang listUsers (1000 user) được
// ghi ra NGAY khi về (stream, backpressure-aware) — không buffer toàn bộ user.
// NDJSON: 1 user/lòng JSON, đúng 7 field theo thứ tự cố định để import ổn định:
//   uid, email, emailVerified, displayName, passwordHash, passwordSalt, customClaims.
// Progress + summary ghi stderr → stdout luôn là NDJSON thuần (pipe thẳng vào import).
//
// ⚠️ passwordHash/passwordSalt CHỈ trả về khi project bật Identity Platform
//    ("Password hash export" trong Firebase Auth settings) — không bật = field null.
//    Script đếm và warn stderr: migration scrypt (Task 2 Step 2) không thể chạy
//    nếu thiếu hash → gate rehearsal "100% sample verify" sẽ chặn trước prod.
//
// Chạy (từ services/auth-svc):
//   FIREBASE_SERVICE_ACCOUNT_PATH=./sa.json pnpm exec tsx scripts/export-firebase.ts out.ndjson
//   # không FIREBASE_SERVICE_ACCOUNT_PATH → dùng ADC (GOOGLE_APPLICATION_CREDENTIALS / metadata)
//   # không output path → NDJSON ra stdout
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import type { Writable } from 'node:stream';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { UserRecord } from 'firebase-admin/auth';

const PAGE_SIZE = 1000; // maxResults tối đa của listUsers — đổi nhỏ hơn không có lợi

// 7 field export — dạng chuẩn hoá (optional của Firebase → null, giữ key ổn định)
interface ExportedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  passwordHash: string | null;
  passwordSalt: string | null;
  customClaims: Record<string, unknown> | null;
}

function toExported(user: UserRecord): ExportedUser {
  return {
    uid: user.uid,
    email: user.email ?? null,
    emailVerified: user.emailVerified,
    displayName: user.displayName ?? null,
    passwordHash: user.passwordHash ?? null,
    passwordSalt: user.passwordSalt ?? null,
    customClaims: user.customClaims ?? null,
  };
}

// Ghi 1 dòng, chờ drain khi buffer đầy (không bỏ đường dẫn fast — stdout/file như nhau)
async function writeLine(out: Writable, line: string): Promise<void> {
  if (!out.write(line + '\n')) await once(out, 'drain');
}

function openOutput(path?: string): Writable {
  if (!path || path === '-') return process.stdout;
  return createWriteStream(path, { encoding: 'utf8' });
}

async function main(): Promise<void> {
  const outputPath = process.argv[2] ?? process.env.EXPORT_OUTPUT_PATH;
  const out = openOutput(outputPath);
  const target = outputPath && outputPath !== '-' ? outputPath : 'stdout';

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (getApps().length === 0) {
    initializeApp({ credential: serviceAccountPath ? cert(serviceAccountPath) : applicationDefault() });
  }
  const auth = getAuth();

  let pageToken: string | undefined;
  let total = 0;
  let missingHash = 0;
  do {
    const page = await auth.listUsers(PAGE_SIZE, pageToken);
    for (const user of page.users) {
      const record = toExported(user);
      if (record.passwordHash === null) missingHash++;
      await writeLine(out, JSON.stringify(record));
      total++;
    }
    pageToken = page.pageToken;
    process.stderr.write(`[export-firebase] đã export ${total} users…\n`);
  } while (pageToken);

  if (total > 0 && missingHash === total) {
    // Tổng blanket: khả năng cao project chưa bật Identity Platform password export
    process.stderr.write(
      `[export-firebase] CẢNH BÁO: ${total}/${total} user đều thiếu passwordHash — bật ` +
        '"Password hash export" (Identity Platform) trong Firebase Auth settings rồi chạy lại.\n',
    );
  }

  if (out !== process.stdout) {
    out.end();
    await once(out, 'finish');
  }
  process.stderr.write(
    `[export-firebase] xong: ${total} users → ${target}` +
      `${missingHash > 0 ? ` (${missingHash} thiếu passwordHash/passwordSalt — xem cảnh báo trên)` : ''}\n`,
  );
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(
    `[export-firebase] THẤT BẠI: ${message}\n` +
      'Gợi ý: kiểm tra credential (FIREBASE_SERVICE_ACCOUNT_PATH / GOOGLE_APPLICATION_' +
      'CREDENTIALS), bật Identity Toolkit API + "Password hash export" trên project.\n',
  );
  process.exitCode = 1;
});
