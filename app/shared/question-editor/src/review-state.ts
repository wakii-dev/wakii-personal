// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-editor — review/approve state machine (S3a-T3 Step 3)
//
// Governance gap legacy: author tự publish, không reviewer (deep-read §3.9 —
// "authoring ... with a governance gap — author self-publishes, no reviewer
// role"). Máy trạng thái mới: draft → in_review → approved → published, MỌI
// transition là 1 audit event (who/when/from→to/reason — Simulation B step 9).
//
// Role model port từ legacy dept: ONLINE_TESTS_INPUT = Data Entry (author).
// Approve đòi hỏi ONLINE_TESTS_INPUT **và** reviewer (ONLINE_TESTS_REVIEWER) —
// brief S3a-T3: "only ONLINE_TESTS_INPUT+reviewer role approves".
//
// Content migrate (excel import legacy): reviewMode 'legacy-import' map
// `publish` → `approved` — content nhập vào KHÔNG qua review, chờ publish có
// governance sau (decision recorded: docs/adr/0019).
// ─────────────────────────────────────────────────────────────────────────────

export const CONTENT_STATUSES = ['draft', 'in_review', 'approved', 'published'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/** Legacy dept role (Data Entry — author). Giữ nguyên tên legacy để trace. */
export const ROLE_AUTHOR = 'ONLINE_TESTS_INPUT';
/** Reviewer — role MỚI (legacy không có). */
export const ROLE_REVIEWER = 'ONLINE_TESTS_REVIEWER';

export type ReviewAction =
  | 'create'
  | 'submit_review'
  | 'approve'
  | 'reject'
  | 'publish'
  | 'import_publish'
  | 'revert';

export interface Actor {
  id: string;
  displayName?: string;
  roles: string[];
}

export function hasRole(actor: Actor, role: string): boolean {
  return actor.roles.includes(role);
}

export function isAuthor(actor: Actor): boolean {
  return hasRole(actor, ROLE_AUTHOR);
}

export function isReviewer(actor: Actor): boolean {
  return hasRole(actor, ROLE_REVIEWER);
}

/** Approve = ONLINE_TESTS_INPUT + ONLINE_TESTS_REVIEWER (cả hai — brief S3a-T3). */
export function canApprove(actor: Actor): boolean {
  return isAuthor(actor) && isReviewer(actor);
}

export interface AuditEvent {
  id: string;
  at: string;
  actorId: string;
  actorRoles: string[];
  action: ReviewAction;
  from: ContentStatus | null;
  to: ContentStatus;
  reason?: string;
  /** Target publish (cohort/user/listing) khi action = publish. */
  publishFor?: PublishTarget;
  revisionId?: string;
}

export type PublishTargetKind = 'cohort' | 'user' | 'listing';

/** §3.9 publish-target semantics: publishFor (cohort) vs assign-to-user (user)
 * vs listed/ordering (listing) — 1 union, không 3 wizard. */
export interface PublishTarget {
  kind: PublishTargetKind;
  /** cohort id / user id / listing flag-set tuỳ kind. */
  ref: string;
}

export interface ReviewStateInput {
  status: ContentStatus;
  audit: AuditEvent[];
}

export class ReviewStateError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'INVALID_TRANSITION'
      | 'FORBIDDEN_ROLE'
      | 'MISSING_REASON'
      | 'MISSING_TARGET',
  ) {
    super(message);
    this.name = 'ReviewStateError';
  }
}

let auditSeq = 0;
function makeEvent(
  action: ReviewAction,
  from: ContentStatus | null,
  to: ContentStatus,
  actor: Actor,
  extra?: Partial<Pick<AuditEvent, 'reason' | 'publishFor' | 'revisionId'>>,
): AuditEvent {
  auditSeq += 1;
  return {
    id: `audit-${Date.now().toString(36)}-${auditSeq}`,
    at: new Date().toISOString(),
    actorId: actor.id,
    actorRoles: [...actor.roles],
    action,
    from,
    to,
    ...extra,
  };
}

/**
 * Bảng transition — nguồn sự thật của gate. UI và api层 cùng đọc bảng này
 * (publish button disabled khi !canTransition(...)).
 */
export const REVIEW_TRANSITIONS: Record<
  ReviewAction,
  { from: ContentStatus[]; to: ContentStatus; guard: (actor: Actor) => boolean }
> = {
  create: {
    from: [],
    to: 'draft',
    guard: (a) => isAuthor(a),
  },
  submit_review: {
    from: ['draft'],
    to: 'in_review',
    guard: (a) => isAuthor(a),
  },
  approve: {
    from: ['in_review'],
    to: 'approved',
    guard: canApprove,
  },
  reject: {
    from: ['in_review'],
    to: 'draft',
    guard: (a) => isReviewer(a),
  },
  publish: {
    from: ['approved'],
    to: 'published',
    guard: (a) => isAuthor(a),
  },
  /** legacy-import (ADR-0019): publish của content migrate → `approved`
   * (KHÔNG published) — vào thẳng hàng chờ publish có governance. */
  import_publish: {
    from: ['draft'],
    to: 'approved',
    guard: (a) => isAuthor(a),
  },
  revert: {
    from: ['draft', 'in_review', 'approved', 'published'],
    to: 'draft',
    guard: (a) => isAuthor(a),
  },
};

export function canTransition(action: ReviewAction, status: ContentStatus, actor: Actor): boolean {
  const t = REVIEW_TRANSITIONS[action];
  return t.from.includes(status) && t.guard(actor);
}

/**
 * Áp 1 transition lên state — THÔNG THƯỜNG: trả state mới + audit event.
 * Vi phạm (sai trạng thái / sai role / thiếu reason/target) → ReviewStateError
 * (loud — khác legacy silent self-publish).
 */
export function applyReviewAction(
  state: ReviewStateInput,
  action: ReviewAction,
  actor: Actor,
  extra?: { reason?: string; publishFor?: PublishTarget; revisionId?: string },
): ReviewStateInput {
  const t = REVIEW_TRANSITIONS[action];
  if (!t.from.includes(state.status)) {
    throw new ReviewStateError(
      `transition "${action}" không hợp lệ từ status "${state.status}"`,
      'INVALID_TRANSITION',
    );
  }
  if (!t.guard(actor)) {
    throw new ReviewStateError(
      `actor "${actor.id}" thiếu role cho "${action}" (cần ${action === 'approve' ? `${ROLE_AUTHOR}+${ROLE_REVIEWER}` : ROLE_AUTHOR}/${ROLE_REVIEWER})`,
      'FORBIDDEN_ROLE',
    );
  }
  if (action === 'reject' && !extra?.reason) {
    throw new ReviewStateError('reject cần reason (reviewer phải nói lý do)', 'MISSING_REASON');
  }
  if (action === 'publish' && !extra?.publishFor) {
    throw new ReviewStateError('publish cần publishFor target (cohort/user/listing)', 'MISSING_TARGET');
  }
  const event = makeEvent(action, state.status, t.to, actor, extra);
  return { status: t.to, audit: [...state.audit, event] };
}

/** Trạng thái khởi tạo khi POST create (Simulation B step 2: status=draft + audit row). */
export function initialReviewState(actor: Actor, revisionId?: string): ReviewStateInput {
  const event = makeEvent('create', null, 'draft', actor, { revisionId });
  return { status: 'draft', audit: [event] };
}

/**
 * Legacy import step map `publish` → `approved` (reviewMode 'legacy-import'):
 * content migrate KHÔNG qua review — audit event ghi rõ decision ADR-0019.
 * Content thường (reviewMode 'required') KHÔNG được đi cửa này.
 */
export function applyLegacyImportPublish(
  state: ReviewStateInput,
  actor: Actor,
  reason = 'import:publish→approved — content migrate bỏ review (ADR-0019)',
): ReviewStateInput {
  return applyReviewAction(state, 'import_publish', actor, { reason });
}

/** Audit chain đầy đủ cho 1 pipeline chuẩn (Simulation B step 9). */
export function auditChain(state: ReviewStateInput): AuditEvent[] {
  return state.audit;
}
