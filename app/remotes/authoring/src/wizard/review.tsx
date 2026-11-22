// review.tsx — governance UI (S3a-T3 Step 3): ReviewPanel (submit/approve/
// reject + audit trail) + RevisionHistoryViewer (diff 2 revision + revert).
// Legacy không có bước này (author tự publish) — toàn bộ panel là MỚI, role
// gate đọc trực tiếp từ review-state lib.
import { useMemo, useState } from 'react';
import { Button, Card, Flex, Input, Tag } from '@wakii/ui-kit';

import {
  diffSnapshots,
  isAuthor,
  isReviewer,
  type Actor,
  type AuditEvent,
  type ContentStatus,
  type FieldDiff,
  type Revision,
} from '@wakii/fe-shared/question-editor';

import type { SectionDraft } from './wizard-api';

export function StatusBadge({ status }: { status: ContentStatus }) {
  return <Tag>{status}</Tag>;
}

export function ReviewPanel(props: {
  actor: Actor;
  status: ContentStatus;
  audit: AuditEvent[];
  disabled?: boolean;
  onSubmitReview: () => Promise<void>;
  onApprove: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}) {
  const { actor, status, audit, disabled, onSubmitReview, onApprove, onReject } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const showSubmit = status === 'draft' && isAuthor(actor);
  const showReview = status === 'in_review' && isReviewer(actor);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card size="small" title={
      <Flex align="center" gap={8}>
        <span>Review &amp; duyệt</span>
        <StatusBadge status={status} />
      </Flex>
    }>
      <Flex vertical gap={10}>
        <Flex gap={8} wrap>
          {showSubmit && (
            <Button type="primary" disabled={disabled || busy} onClick={() => run(onSubmitReview)}>
              Gửi duyệt (in_review)
            </Button>
          )}
          {showReview && (
            <>
              <Button type="primary" disabled={disabled || busy} onClick={() => run(onApprove)}>
                Duyệt (approved)
              </Button>
              <Input
                aria-label="Lý do reject"
                placeholder="Lý do yêu cầu sửa (bắt buộc khi reject)"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                style={{ maxWidth: 280 }}
              />
              <Button
                danger
                disabled={disabled || busy || !rejectReason.trim()}
                onClick={() => run(() => onReject(rejectReason))}
              >
                Trả về (draft)
              </Button>
            </>
          )}
          {status === 'in_review' && !showReview && (
            <span style={{ fontSize: 13, opacity: 0.7 }}>
              Đang chờ reviewer (ONLINE_TESTS_INPUT + ONLINE_TESTS_REVIEWER).
            </span>
          )}
        </Flex>
        {error && (
          <div role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>
            {error}
          </div>
        )}
        <AuditTrail audit={audit} />
      </Flex>
    </Card>
  );
}

export function AuditTrail({ audit }: { audit: AuditEvent[] }) {
  return (
    <div data-audit-trail>
      <strong style={{ fontSize: 13 }}>Audit chain (who/when/from→to)</strong>
      <ol style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
        {audit.map((e) => (
          <li key={e.id}>
            <code>{e.action}</code> {e.from ?? '∅'} → {e.to} — {e.actorId} @ {e.at}
            {e.reason ? ` — ${e.reason}` : ''}
          </li>
        ))}
        {audit.length === 0 && <li>Chưa có audit event.</li>}
      </ol>
    </div>
  );
}

// ── RevisionHistoryViewer — diff view + revert (Simulation B step 7) ────────

export function RevisionHistoryViewer(props: {
  revisions: Array<Revision<SectionDraft>>;
  disabled?: boolean;
  onRevert: (revisionId: string) => Promise<void>;
}) {
  const { revisions, disabled, onRevert } = props;
  const [leftIdx, setLeftIdx] = useState(Math.max(0, revisions.length - 2));
  const [rightIdx, setRightIdx] = useState(revisions.length - 1);
  const [busy, setBusy] = useState(false);

  const diffs: FieldDiff[] = useMemo(() => {
    const left = revisions[leftIdx];
    const right = revisions[rightIdx];
    if (!left || !right) return [];
    return diffSnapshots(left.snapshot, right.snapshot);
  }, [revisions, leftIdx, rightIdx]);

  function select(which: 'left' | 'right', n: number) {
    const idx = revisions.findIndex((r) => r.n === n);
    if (idx === -1) return;
    if (which === 'left') setLeftIdx(idx);
    else setRightIdx(idx);
  }

  return (
    <Card size="small" title="Lịch sử revision (revert = tạo draft mới — không ghi đè)">
      <Flex vertical gap={10}>
        <Flex gap={8} wrap align="center">
          <RevisionSelect label="So sánh từ" revisions={revisions} value={revisions[leftIdx]?.n} onChange={(n) => select('left', n)} />
          <span>→</span>
          <RevisionSelect label="đến" revisions={revisions} value={revisions[rightIdx]?.n} onChange={(n) => select('right', n)} />
        </Flex>
        <div style={{ maxHeight: 240, overflow: 'auto', fontSize: 13 }}>
          {diffs.length === 0 && <span>Không khác nhau (hoặc chưa đủ 2 revision).</span>}
          {diffs.map((d, i) => (
            <div key={i} style={{ padding: '2px 0' }}>
              <code>{d.path}</code>: <del style={{ color: '#b91c1c' }}>{JSON.stringify(d.before)}</del>{' '}
              → <ins style={{ color: '#15803d', textDecoration: 'none' }}>{JSON.stringify(d.after)}</ins>
            </div>
          ))}
        </div>
        <Flex gap={8} align="center" wrap>
          <Button
            disabled={disabled || busy || !revisions[rightIdx]}
            onClick={async () => {
              setBusy(true);
              try {
                await onRevert(revisions[rightIdx].id);
              } finally {
                setBusy(false);
              }
            }}
          >
            Revert về R{revisions[rightIdx]?.n ?? '—'}
          </Button>
          <span style={{ fontSize: 12, opacity: 0.7 }}>{revisions.length} revision</span>
        </Flex>
      </Flex>
    </Card>
  );
}

function RevisionSelect(props: {
  label: string;
  revisions: Array<Revision<SectionDraft>>;
  value?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label style={{ fontSize: 13 }}>
      {props.label}:{' '}
      <select
        aria-label={props.label}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      >
        {props.revisions.map((r) => (
          <option key={r.id} value={r.n}>
            R{r.n} — {r.note ?? r.status} @ {new Date(r.createdAt).toLocaleTimeString()}
          </option>
        ))}
      </select>
    </label>
  );
}
