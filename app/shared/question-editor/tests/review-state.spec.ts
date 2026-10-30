// Review/approve state machine — S3a-T3 Step 3 (governance gap legacy:
// author self-publishes). Khóa: transition table + role gate (approve đòi
// ONLINE_TESTS_INPUT + ONLINE_TESTS_REVIEWER) + audit chain đầy đủ +
// legacy-import map publish→approved (ADR-0019).
import { describe, expect, it } from 'vitest';

import {
  applyLegacyImportPublish,
  applyReviewAction,
  auditChain,
  canApprove,
  canTransition,
  initialReviewState,
  ReviewStateError,
  ROLE_AUTHOR,
  ROLE_REVIEWER,
  type Actor,
} from '../src/review-state';

const author: Actor = { id: 'author-1', displayName: 'Data Entry A', roles: [ROLE_AUTHOR] };
const reviewer: Actor = { id: 'reviewer-1', displayName: 'Reviewer R', roles: [ROLE_AUTHOR, ROLE_REVIEWER] };
const outsider: Actor = { id: 'x', roles: [] };

const TARGET = { kind: 'cohort' as const, ref: '2026-12-cohort' };

function draftState() {
  return initialReviewState(author);
}

describe('review-state', () => {
  it('create → draft + audit event đầu tiên', () => {
    const s = draftState();
    expect(s.status).toBe('draft');
    expect(s.audit).toHaveLength(1);
    expect(s.audit[0]).toMatchObject({ action: 'create', from: null, to: 'draft', actorId: 'author-1' });
  });

  it('pipeline chuẩn draft→in_review→approved→published (Simulation B)', () => {
    let s = draftState();
    s = applyReviewAction(s, 'submit_review', author);
    expect(s.status).toBe('in_review');
    s = applyReviewAction(s, 'approve', reviewer);
    expect(s.status).toBe('approved');
    s = applyReviewAction(s, 'publish', author, { publishFor: TARGET });
    expect(s.status).toBe('published');
    // audit chain: who/when/from→to đủ 4 transition
    expect(auditChain(s).map((e) => e.to)).toEqual(['draft', 'in_review', 'approved', 'published']);
    expect(auditChain(s).every((e) => e.at && e.actorId && e.actorRoles.length >= 0)).toBe(true);
  });

  it('author THƯỜNG không tự approve (governance fix)', () => {
    let s = draftState();
    s = applyReviewAction(s, 'submit_review', author);
    expect(canApprove(author)).toBe(false);
    expect(() => applyReviewAction(s, 'approve', author)).toThrow(ReviewStateError);
    // outsider với role reviewer-only cũng KHÔNG được: approve cần cả 2 role
    const reviewerOnly: Actor = { id: 'r2', roles: [ROLE_REVIEWER] };
    expect(canApprove(reviewerOnly)).toBe(false);
    expect(() => applyReviewAction(s, 'approve', reviewerOnly)).toThrow(ReviewStateError);
    // reviewer (cả 2 role) approve OK
    expect(canApprove(reviewer)).toBe(true);
    expect(applyReviewAction(s, 'approve', reviewer).status).toBe('approved');
  });

  it('reject cần reason + chỉ reviewer; trả về draft', () => {
    let s = draftState();
    s = applyReviewAction(s, 'submit_review', author);
    expect(() => applyReviewAction(s, 'reject', reviewer)).toThrow(/reason/);
    s = applyReviewAction(s, 'reject', reviewer, { reason: 'đáp án câu 3 sai' });
    expect(s.status).toBe('draft');
    expect(() => applyReviewAction(s, 'reject', author, { reason: 'tự reject' })).toThrow(
      ReviewStateError,
    );
  });

  it('publish cần target + chỉ từ approved', () => {
    const s = draftState();
    // draft → publish = INVALID_TRANSITION (check trước MISSING_TARGET)
    expect(() => applyReviewAction(s, 'publish', author)).toThrow(ReviewStateError);
    // approved mà thiếu target → MISSING_TARGET
    let approved = draftState();
    approved = applyReviewAction(approved, 'submit_review', author);
    approved = applyReviewAction(approved, 'approve', reviewer);
    expect(() => applyReviewAction(approved, 'publish', author)).toThrow(/publishFor/);
    expect(applyReviewAction(approved, 'publish', author, { publishFor: TARGET }).status).toBe(
      'published',
    );
  });

  it('publish ghi nhận target + actor roles vào audit', () => {
    let s = draftState();
    s = applyReviewAction(s, 'submit_review', author);
    s = applyReviewAction(s, 'approve', reviewer);
    s = applyReviewAction(s, 'publish', author, { publishFor: TARGET });
    const last = s.audit[s.audit.length - 1];
    expect(last.publishFor).toEqual(TARGET);
    expect(last.from).toBe('approved');
    expect(last.to).toBe('published');
  });

  it('revert từ bất kỳ status nào → draft (F24 rollback an toàn)', () => {
    let s = draftState();
    s = applyReviewAction(s, 'submit_review', author);
    s = applyReviewAction(s, 'approve', reviewer);
    s = applyReviewAction(s, 'publish', author, { publishFor: TARGET });
    const back = applyReviewAction(s, 'revert', author, { reason: 'quay lại R2' });
    expect(back.status).toBe('draft');
    expect(back.audit[back.audit.length - 1].action).toBe('revert');
  });

  it('legacy-import: publish map → approved (KHÔNG published) + audit ghi ADR-0019', () => {
    let s = draftState();
    s = applyLegacyImportPublish(s, author);
    expect(s.status).toBe('approved');
    const evt = s.audit[s.audit.length - 1];
    expect(evt.action).toBe('import_publish');
    expect(evt.to).toBe('approved');
    expect(evt.reason).toMatch(/ADR-0019/);
    // sau đó publish governed bình thường
    s = applyReviewAction(s, 'publish', author, { publishFor: TARGET });
    expect(s.status).toBe('published');
  });

  it('canTransition phủ đúng bảng cho UI gate', () => {
    expect(canTransition('submit_review', 'draft', author)).toBe(true);
    expect(canTransition('approve', 'in_review', author)).toBe(false);
    expect(canTransition('approve', 'in_review', reviewer)).toBe(true);
    expect(canTransition('publish', 'approved', outsider)).toBe(false);
    expect(canTransition('revert', 'published', author)).toBe(true);
  });
});
