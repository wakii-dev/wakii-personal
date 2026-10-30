// InMemoryWizardApi — governance enforcement thật (applyReviewAction), lock
// single-user, revision mỗi save (F20) + revert tạo revision mới (F24).
import { describe, expect, it } from 'vitest';

import {
  ROLE_AUTHOR,
  ROLE_REVIEWER,
  ReviewStateError,
  type Actor,
} from '@wakii/fe-shared/question-editor';

import { createHttpWizardApi, InMemoryWizardApi, MissingEndpointError } from '../src/wizard/wizard-api';
import { EMPTY_DRAFT } from '../src/wizard/useWizard';

const author: Actor = { id: 'a1', roles: [ROLE_AUTHOR] };
const reviewer: Actor = { id: 'r1', roles: [ROLE_AUTHOR, ROLE_REVIEWER] };

function api() {
  return new InMemoryWizardApi();
}

describe('InMemoryWizardApi — review lifecycle', () => {
  it('create → draft + audit create; update mỗi lần = +1 revision (F20)', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S1' } }, author);
    const r1 = await a.detail(id);
    expect(r1.status).toBe('draft');
    expect(r1.audit).toHaveLength(1);
    await a.update(id, { ...r1.content, basicInfo: { ...r1.content.basicInfo, title: 'S1 v2' } }, author);
    await a.update(id, { ...r1.content, basicInfo: { ...r1.content.basicInfo, title: 'S1 v3' } }, author);
    const revs = await a.listRevisions(id);
    expect(revs.map((rev) => rev.n)).toEqual([1, 2, 3]); // revision mỗi save, không ghi đè
  });

  it('author thường approve → ReviewStateError (governance); reviewer 2-role → approved', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    await a.submitReview(id, author);
    await expect(a.approve(id, author)).rejects.toThrow(ReviewStateError);
    await a.approve(id, reviewer);
    expect((await a.detail(id)).status).toBe('approved');
  });

  it('publish từ draft (reviewMode legacy-import) → approved + audit ADR-0019', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    await a.publish(id, { kind: 'cohort', ref: 'import' }, author);
    const r = await a.detail(id);
    expect(r.status).toBe('approved'); // KHÔNG published
    expect(r.audit.at(-1)?.reason).toMatch(/ADR-0019/);
    // approved → publish governed bình thường
    await a.publish(id, { kind: 'cohort', ref: '2026-12' }, author);
    expect((await a.detail(id)).status).toBe('published');
  });

  it('reject cần reason → về draft', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    await a.submitReview(id, author);
    await a.reject(id, reviewer, 'đáp án câu 2 sai');
    expect((await a.detail(id)).status).toBe('draft');
    expect((await a.detail(id)).audit.at(-1)?.action).toBe('reject');
  });

  it('revert → revision MỚI draft từ snapshot cũ; content quay lại', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'v1' } }, author);
    const r1 = await a.detail(id);
    await a.update(id, { ...r1.content, basicInfo: { ...r1.content.basicInfo, title: 'v2' } }, author);
    const revs = await a.listRevisions(id);
    await a.revert(id, revs[0].id, author);
    const after = await a.detail(id);
    expect(after.content.basicInfo.title).toBe('v1');
    expect(after.revisions).toHaveLength(3); // create + update + revert-revision
    expect(after.revisions[2].status).toBe('draft');
  });

  it('lock single-user: người 2 acquire fail + heartbeat của người 1 giữ', async () => {
    const a = api();
    const { id } = await a.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    expect((await a.acquireLock(id, 'u1')).acquired).toBe(true);
    const second = await a.acquireLock(id, 'u2');
    expect(second.acquired).toBe(false);
    expect(second.holder?.userId).toBe('u1');
    expect((await a.heartbeatLock(id, 'u1')).held).toBe(true);
    await a.releaseLock(id, 'u1');
    expect((await a.acquireLock(id, 'u2')).acquired).toBe(true);
  });
});

describe('createHttpWizardApi — loud khi thiếu endpoint', () => {
  it('thiếu submitReview trong config → MissingEndpointError (không silent)', async () => {
    const apiMissing = createHttpWizardApi(
      {
        steps: ['basicInfo'],
        contentEditor: 'flat',
        reviewMode: 'required',
        excelImportMode: 'validate',
        api: {
          create: '/c',
          update: '/u/:id',
          publish: '/p/:id',
          detail: '/d/:id',
          // submitReview/approve cố tình thiếu
        },
      } as never,
      { post: async () => ({}), patch: async () => ({}), get: async () => ({}), delete: async () => undefined } as never,
    );
    await expect(apiMissing.submitReview('s1', author)).rejects.toThrow(MissingEndpointError);
  });
});
