// repo.pg.test.ts — transactional outbox wiring của PgAttemptsRepo.submit (T4).
// Không postgres local → mock NodePgDatabase: transaction() chạy callback trên
// working-copy, COMMIT chỉ khi callback thành công; throw (seam fail ở bước
// outbox insert) = ROLLBACK — answers + outbox CÙNG biến mất. Rollback thật của
// postgres được chứng minh ở integration test (submit.contract.test.ts, real pg).
import { describe, expect, it } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { answers, attempts, idempotencyKeys, outbox } from './schema.js';
import { PgAttemptsRepo } from './repo.pg.js';
import { AttemptAlreadySubmittedError, AttemptNotFoundError } from '../attempts.repo.js';

const OPEN_ROW = {
  id: 'b1a2c3d4-e5f6-4a70-8b90-c1d2e3f4a5b6',
  userId: 'demo-user',
  testId: 'form-toeic-mock-001',
  vertical: 'toeic',
  status: 'open',
  startedAt: new Date('2026-11-14T08:00:00Z'),
  submittedAt: null,
  submissionId: null,
  idempotencyKey: '11111111-2222-4333-8444-555555555555', // seed key tạm
};

const CLOSED_ROW = (key: string, submissionId: string) => ({
  ...OPEN_ROW,
  status: 'pending',
  submittedAt: new Date('2026-11-14T09:00:00Z'),
  submissionId,
  idempotencyKey: key,
});

type Row = Record<string, unknown>;

/** Mock db đủ bề mặt repo.submit dùng: transaction/update().set().where().
 *  returning()/select().from().where()/insert().values()[.onConflictDoNothing()]. */
class MockDb {
  committed: Row[] = [];
  private pending: Row[] = [];
  /** Row trả về cho update(attempts) — [] = attempt không còn open. */
  updateResult: Row[] = [ { ...OPEN_ROW } ];
  /** Row trả về cho insert(idempotency_keys).onConflictDoNothing().returning() —
   *  [] = key đã tồn tại (conflict → replay/409 path); null = claim OK (persist). */
  claimResult: Row[] | null = null;
  /** Row trả về cho select(idempotency_keys) — owner của key (replay path). */
  ownerResult: Row[] = [];
  /** Row trả về cho select(attempts). */
  selectResult: Row[] = [];
  failOnTable: unknown | null = null;
  transactionCalls = 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async transaction(cb: (tx: any) => Promise<any>): Promise<any> {
    this.transactionCalls++;
    this.pending = this.committed.map((r) => ({ ...r }));
    try {
      const out = await cb(this.makeTx());
      this.committed = this.pending;
      return out;
    } catch (err) {
      this.pending = []; // ROLLBACK — mọi thứ trong tx biến mất
      throw err;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private makeTx(): any {
    const self = this;
    return {
      update: (table: unknown) => ({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        set: (v: any) => ({
          where: (_expr: unknown) => ({
            returning: async () => {
              // RETURNING semantics: trả về row SAU update (merge set values)
              const rows = self.updateResult.map((r) => ({ ...r, ...v, id: (r as { id: string }).id }));
              for (const m of rows) self.pending.push({ table, row: { ...m } });
              return rows;
            },
          }),
        }),
      }),
      select: () => ({
        from: (table: unknown) => ({
          where: async () => (table === idempotencyKeys ? self.ownerResult : self.selectResult).map((r) => ({ ...r })),
        }),
      }),
      insert: (table: unknown) => ({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        values: (v: any) => {
          const rows = (Array.isArray(v) ? v : [v]).map((r) => ({ ...r }));
          const persist = async (): Promise<Row[]> => {
            if (table === self.failOnTable) throw new Error('seam: insert failed');
            const result = rows.map((r) => ({ ...r }));
            for (const r of result) self.pending.push({ table, row: r });
            return result;
          };
          const conflictPersist = async (): Promise<Row[]> => {
            if (self.claimResult !== null) return self.claimResult.map((r) => ({ ...r }));
            return persist();
          };
          return {
            onConflictDoNothing: () => ({ returning: conflictPersist }),
            returning: persist,
            then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
              persist().then(resolve, reject),
          };
        },
      }),
    };
  }

  rowsOf(table: unknown): Row[] {
    return this.committed.filter((r) => r.table === table).map((r) => r.row);
  }
}

const ANSWER = { questionUuid: '22222222-2222-4222-8222-000000000001', value: 'b' };

function makeRepo(mock: MockDb): PgAttemptsRepo {
  return new PgAttemptsRepo(mock as unknown as NodePgDatabase);
}

describe('PgAttemptsRepo.submit — durable-accept trong MỘT tx (§3.5)', () => {
  it('202 path: claim key → pending + answers + outbox exam.submitted CÙNG committed', async () => {
    const mock = new MockDb();
    const repo = makeRepo(mock);
    const view = await repo.submit(OPEN_ROW.id, '99999999-9999-4999-8999-999999999999', [ANSWER], 'user-1');

    expect(view.status).toBe('pending');
    expect(view.submissionId).toBeTruthy();
    expect(view.result).toBeNull(); // 202 KHÔNG trả score

    const outboxRows = mock.rowsOf(outbox);
    expect(outboxRows).toHaveLength(1);
    expect(outboxRows[0]).toMatchObject({ type: 'exam.submitted' });
    const payload = outboxRows[0]!.payload as Record<string, unknown>;
    expect(payload).toMatchObject({
      attemptId: OPEN_ROW.id,
      submissionId: view.submissionId,
      formId: 'form-toeic-mock-001',
      vertical: 'toeic',
      userId: 'user-1',
      answerCount: 1,
    });
    expect(mock.rowsOf(answers)).toHaveLength(1);
    expect(mock.rowsOf(idempotencyKeys)).toHaveLength(1); // claim trong cùng tx
  });

  it('seam fail ở outbox insert → ROLLBACK: claim + answers + outbox CÙNG biến mất', async () => {
    const mock = new MockDb();
    mock.failOnTable = outbox;
    const repo = makeRepo(mock);
    await expect(
      repo.submit(OPEN_ROW.id, '99999999-9999-4999-8999-999999999999', [ANSWER], 'user-1'),
    ).rejects.toThrow('seam: insert failed');
    expect(mock.committed).toHaveLength(0); // không dư data
  });

  it('replay CÙNG key (registry owner = cùng attempt) → CÙNG submissionId, KHÔNG outbox thứ hai', async () => {
    const key = '99999999-9999-4999-8999-999999999999';
    const handle = 'c2d3e4f5-a6b7-4b80-9c01-d2e3f4a5b6c7';
    const mock = new MockDb();
    mock.claimResult = []; // key đã tồn tại (conflict)
    mock.ownerResult = [{ key, attemptId: OPEN_ROW.id, submissionId: handle }];
    mock.selectResult = [CLOSED_ROW(key, handle)];
    const repo = makeRepo(mock);
    const view = await repo.submit(OPEN_ROW.id, key, [ANSWER], 'user-1');
    expect(view.submissionId).toBe(handle); // cùng handle
    expect(view.status).toBe('pending');
    expect(mock.rowsOf(outbox)).toHaveLength(0); // không emit event thứ hai
  });

  it('key dùng CHÉO attempt khác (registry owner khác) → 409, không đè submission thật', async () => {
    const mock = new MockDb();
    mock.claimResult = []; // conflict
    mock.ownerResult = [
      { key: '99999999-9999-4999-8999-999999999999', attemptId: 'aaaaaaaa-1111-4111-8111-111111111111', submissionId: 'c2d3e4f5-a6b7-4b80-9c01-d2e3f4a5b6c7' },
    ];
    const repo = makeRepo(mock);
    await expect(
      repo.submit(OPEN_ROW.id, '99999999-9999-4999-8999-999999999999', [], 'user-1'),
    ).rejects.toBeInstanceOf(AttemptAlreadySubmittedError);
  });

  it('KHÁC key sau khi attempt đóng → claim rollback + AttemptAlreadySubmittedError (409)', async () => {
    const mock = new MockDb();
    mock.updateResult = []; // attempt không còn open
    mock.selectResult = [CLOSED_ROW('99999999-9999-4999-8999-999999999999', 'c2d3e4f5-a6b7-4b80-9c01-d2e3f4a5b6c7')];
    const repo = makeRepo(mock);
    await expect(
      repo.submit(OPEN_ROW.id, '88888888-8888-4888-8888-888888888888', [], 'user-1'),
    ).rejects.toBeInstanceOf(AttemptAlreadySubmittedError);
    expect(mock.rowsOf(idempotencyKeys)).toHaveLength(0); // claim đã rollback
  });

  it('attempt không tồn tại → AttemptNotFoundError (404)', async () => {
    const mock = new MockDb();
    mock.updateResult = [];
    mock.selectResult = [];
    const repo = makeRepo(mock);
    await expect(
      repo.submit(OPEN_ROW.id, '99999999-9999-4999-8999-999999999999', [], 'user-1'),
    ).rejects.toBeInstanceOf(AttemptNotFoundError);
  });
});
