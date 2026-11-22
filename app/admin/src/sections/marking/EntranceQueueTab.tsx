// Tab 'Entrance marking queue' — port 1:1 doltech entrance-test-v2 test-marker pages
// (3 queue gộp 1 tab — mirror menu TATM 'Entrance test'):
//   waiting-for-mark/index.tsx → queue 'Đang chờ chấm'   (statuses SUBMITTED + TAKEN_BY_SYSTEM,
//     cột Ngày nộp bài / Status / EC in charge, action 'Nhận chấm')
//   marking/index.tsx          → queue 'Bài đang chấm của tôi' (statuses IN_MARKING,
//     cột Ngày chấm xong (+ Có chấm lại · EC), action 'Chấm tiếp')
//   marked/index.tsx           → queue 'Đã chấm xong của tôi' (statuses DONE + CS_SENT_*,
//     action 'Xem bài chấm' — doltech mở tab chi tiết; wakii Drawer view-only).
// Chấm theo part/skill: Drawer 'Chấm bài' (band 0–9 + note từng part — port marking form
// rút gọn). Filter Program → Level cascade (AllTestRightMenuFilter port) + search
// 'Search by name, email, ID, phone' (SharedTableListing placeholder verbatim).
// Bảng tái dùng StandardTable QUA IMPORT (sections/assignment — không sửa).
import { useMemo, useState } from 'react';
import { Drawer, Input, Select, Segmented, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  ENTRANCE_LEVELS_BY_PROGRAM,
  ENTRANCE_PROGRAMS,
  ENTRANCE_QUEUE_ROWS,
  TA_NGOC_HA,
  type EntranceMarkingPart,
  type EntranceMarkingRow,
  type EntranceMarkerPerson,
} from '../../data/marking-entrance.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import { ViewLink } from '../assignment/cells.js';
import {
  CellCompany,
  CellContact,
  CellEcInCharge,
  CellEntranceStatus,
  CellNgayChamXong,
  CellNgayNop,
  CellTestInfo,
  MARKING_CELLS_CSS,
} from './cells.js';

export type EntranceQueueId = 'waiting-for-mark' | 'in-marking' | 'marked';

export const ENTRANCE_QUEUES: ReadonlyArray<{
  key: EntranceQueueId;
  label: string;
  emptyMessage: string;
}> = [
  {
    key: 'waiting-for-mark',
    label: 'Đang chờ chấm',
    emptyMessage: 'Không có bài chờ chấm nào khớp bộ lọc',
  },
  {
    key: 'in-marking',
    label: 'Bài đang chấm của tôi',
    emptyMessage: 'Không có bài đang chấm nào khớp bộ lọc',
  },
  {
    key: 'marked',
    label: 'Đã chấm xong của tôi',
    emptyMessage: 'Không có bài đã chấm nào khớp bộ lọc',
  },
];

const QUEUE_STATUSES: Record<EntranceQueueId, string[]> = {
  'waiting-for-mark': ['SUBMITTED', 'TAKEN_BY_SYSTEM'],
  'in-marking': ['IN_MARKING'],
  marked: ['DONE', 'CS_PLAN_TO_SEND_TO_STUDENT', 'CS_SENT_TO_STUDENT', 'CS_SENT_TO_STUDENT_LATE'],
};

/** Band IELTS 4.0–9.0 step 0.5 (marking form — Select band). */
const BAND_OPTIONS = Array.from({ length: 11 }, (_, i) => {
  const band = 4 + i * 0.5;
  return { label: band.toFixed(1), value: band.toFixed(1) };
});

export function contactFullName(row: EntranceMarkingRow): string {
  return `${row.contact.firstName} ${row.contact.lastName}`.trim();
}

export interface EntranceQueueTabProps {
  /** Rows override cho test/standalone — mặc định mock ENTRANCE_QUEUE_ROWS. */
  rows?: EntranceMarkingRow[];
  /** Marker 'tôi' — Nhận chấm gán user này (default TA Ngọc Hà). */
  currentMarker?: EntranceMarkerPerson;
  onViewDetail?: (row: EntranceMarkingRow) => void;
}

export function EntranceQueueTab({
  rows: rowsProp,
  currentMarker = TA_NGOC_HA,
  onViewDetail,
}: EntranceQueueTabProps) {
  const [store, setStore] = useState<EntranceMarkingRow[]>(rowsProp ?? ENTRANCE_QUEUE_ROWS);
  const rows = rowsProp ?? store;
  const [queueId, setQueueId] = useState<EntranceQueueId>('waiting-for-mark');
  const [program, setProgram] = useState('');
  const [level, setLevel] = useState('');
  const [marking, setMarking] = useState<EntranceMarkingRow | null>(null);
  const [draft, setDraft] = useState<Record<string, { band: string; note: string }>>({});
  const loading = useMockLatency([queueId, program, level]);

  const queue = ENTRANCE_QUEUES.find((q) => q.key === queueId) ?? ENTRANCE_QUEUES[0];

  const queueRows = useMemo(
    () => rows.filter((r) => QUEUE_STATUSES[queueId].includes(r.status)),
    [rows, queueId],
  );

  const filtered = useMemo(
    () =>
      queueRows.filter((r) => {
        if (program && r.entranceTest.program !== program) {
          return false;
        }
        if (level && r.entranceTest.level !== level) {
          return false;
        }
        return true;
      }),
    [queueRows, program, level],
  );

  // Cascade Program → Level (AllTestRightMenuFilter subs — level options theo program).
  const levelOptions = useMemo(() => {
    const pool = program ? (ENTRANCE_LEVELS_BY_PROGRAM[program] ?? []) : Object.values(ENTRANCE_LEVELS_BY_PROGRAM).flat();
    return [
      { label: 'All', value: '' },
      ...[...new Set(pool)].map((l) => ({ label: l, value: l })),
    ];
  }, [program]);

  const filters: TopFilter[] = [
    {
      key: 'program',
      ariaLabel: 'Lọc Program',
      options: [
        { label: 'All', value: '' },
        ...ENTRANCE_PROGRAMS.map((p) => ({ label: p, value: p })),
      ],
      value: program,
      onChange: (value) => {
        setProgram(value);
        setLevel('');
      },
    },
    {
      key: 'level',
      ariaLabel: 'Lọc Level',
      options: levelOptions,
      value: level,
      onChange: setLevel,
    },
  ];

  const takeOver = (row: EntranceMarkingRow) => {
    setStore((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? { ...r, status: 'IN_MARKING' as const, markedBy: currentMarker }
          : r,
      ),
    );
  };

  const openMarking = (row: EntranceMarkingRow) => {
    setMarking(row);
    const initial: Record<string, { band: string; note: string }> = {};
    for (const part of row.parts) {
      initial[partKey(part)] = { band: part.band != null ? part.band.toFixed(1) : '', note: part.note ?? '' };
    }
    setDraft(initial);
  };

  const doneMarking = () => {
    if (!marking) {
      return;
    }
    setStore((prev) =>
      prev.map((r) => {
        if (r.id !== marking.id) {
          return r;
        }
        return {
          ...r,
          status: 'DONE' as const,
          markedBy: currentMarker,
          markedAt: new Date().toISOString(),
          parts: r.parts.map((p) => {
            const d = draft[partKey(p)];
            return {
              ...p,
              band: d?.band ? Number(d.band) : p.band,
              note: d?.note || p.note,
            };
          }),
        };
      }),
    );
    setMarking(null);
  };

  const columns: Array<TableColumn<EntranceMarkingRow>> = useMemo(() => {
    const base: Array<TableColumn<EntranceMarkingRow>> = [
      {
        key: 'contact',
        title: 'Contact name',
        render: (r) => (
          <CellContact
            row={r}
            onOpen={(row) => {
              if (queueId === 'waiting-for-mark') {
                onViewDetail?.(row);
              } else {
                openMarking(row);
              }
            }}
          />
        ),
      },
      { key: 'contactId', title: 'Contact ID', render: (r) => <span className="mk-cell-sub">{r.contact.contactId}</span> },
      { key: 'company', title: 'Từ', render: (r) => <CellCompany company={r.company} /> },
      { key: 'testInfo', title: 'Test info', render: (r) => <CellTestInfo row={r} /> },
    ];
    if (queueId === 'waiting-for-mark') {
      base.push(
        { key: 'submittedAt', title: 'Ngày nộp bài', render: (r) => <CellNgayNop submittedAt={r.submittedAt} /> },
        { key: 'status', title: 'Status', render: (r) => <CellEntranceStatus row={r} /> },
        { key: 'ec', title: 'EC in charge', render: (r) => <CellEcInCharge person={r.inChargeUser} createdAt={r.createdAt} /> },
        {
          key: 'action',
          title: '',
          render: (r) => (
            <ViewLink
              text="Nhận chấm"
              ariaLabel={`Nhận chấm bài ${contactFullName(r)}`}
              disabled={loading}
              onClick={() => takeOver(r)}
            />
          ),
        },
      );
    } else if (queueId === 'in-marking') {
      base.push(
        { key: 'markedAt', title: 'Ngày chấm xong', render: (r) => <CellNgayChamXong row={r} /> },
        { key: 'status', title: 'Status', render: (r) => <CellEntranceStatus row={r} /> },
        {
          key: 'action',
          title: '',
          render: (r) => (
            <ViewLink
              text="Chấm tiếp"
              ariaLabel={`Chấm tiếp bài ${contactFullName(r)}`}
              disabled={loading}
              onClick={() => openMarking(r)}
            />
          ),
        },
      );
    } else {
      base.push(
        { key: 'markedAt', title: 'Ngày chấm xong', render: (r) => <CellNgayChamXong row={r} /> },
        { key: 'status', title: 'Status', render: (r) => <CellEntranceStatus row={r} /> },
        {
          key: 'action',
          title: '',
          render: (r) => (
            <ViewLink
              text="Xem bài chấm"
              ariaLabel={`Xem bài chấm ${contactFullName(r)}`}
              disabled={loading}
              onClick={() => openMarking(r)}
            />
          ),
        },
      );
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueId, loading]);

  const readOnly = queueId === 'marked';
  const allBandsSet = marking
    ? marking.parts.every((p) => draft[partKey(p)]?.band !== undefined && draft[partKey(p)]?.band !== '')
    : false;

  return (
    <div className="mk-queue" data-testid="marking-tab-entrance-queue">
      <div className="mk-queue-switch">
        <Segmented
          ariaLabel="Chọn hàng đợi chấm"
          options={ENTRANCE_QUEUES.map((q) => ({ label: q.label, value: q.key }))}
          value={queueId}
          onChange={(value) => setQueueId(value as EntranceQueueId)}
        />
        <span className="mk-queue-count">{filtered.length} bài</span>
      </div>
      <StandardTable<EntranceMarkingRow>
        columns={columns}
        dataSource={filtered}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by name, email, ID, phone"
        searchFields={(r) => [
          contactFullName(r),
          r.contact.email,
          r.contact.contactId,
          r.contact.phone ?? '',
        ]}
        topFilters={filters}
        emptyMessage={queue.emptyMessage}
      />
      <Drawer
        open={marking !== null}
        onClose={() => setMarking(null)}
        title={`${readOnly ? 'Bài đã chấm' : 'Chấm bài'} — ${marking ? contactFullName(marking) : ''}`}
        width={520}
        footer={
          readOnly ? undefined : (
            <div className="mk-drawer-actions">
              <button type="button" className="mk-btn-secondary" onClick={() => setMarking(null)}>
                Huỷ
              </button>
              <button
                type="button"
                className="mk-btn-primary"
                disabled={!allBandsSet}
                onClick={doneMarking}
              >
                Chấm xong
              </button>
            </div>
          )
        }
      >
        {marking && (
          <div className="mk-marking-form">
            <p className="mk-form-desc">
              {marking.entranceTest.name} · {marking.mode === 'ONLINE' ? 'Online' : 'Offline'} ·{' '}
              {marking.progress.submittedSkillCount}/{marking.progress.totalSkill} sections
            </p>
            {marking.parts.map((part) => {
              const key = partKey(part);
              const d = draft[key] ?? { band: '', note: '' };
              return (
                <div key={key} className="mk-part-row" data-testid={`marking-part-${key}`}>
                  <div className="mk-part-head">
                    <span className="mk-cell-primary">{part.part}</span>
                    <span className="mk-skill-tag">{part.skill}</span>
                  </div>
                  {readOnly ? (
                    <span className="mk-band-done">Band {part.band != null ? part.band.toFixed(1) : '-'}</span>
                  ) : (
                    <Select
                      ariaLabel={`Band ${part.part}`}
                      placeholder="Chọn band"
                      options={BAND_OPTIONS.map((o) => ({ ...o }))}
                      value={d.band || undefined}
                      onChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], band: String(value) },
                        }))
                      }
                    />
                  )}
                  {readOnly ? (
                    part.note && <span className="mk-cell-sub">{part.note}</span>
                  ) : (
                    <Input
                      aria-label={`Note ${part.part}`}
                      placeholder="Ghi chú cho phần này (tuỳ chọn)"
                      value={d.note}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], note: e.target.value },
                        }))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Drawer>
    </div>
  );
}

function partKey(part: EntranceMarkingPart): string {
  return `${part.skill}-${part.part}`;
}

export const ENTRANCE_QUEUE_TAB_CSS = `
.mk-queue { display: grid; gap: 16px; min-width: 0; }
.mk-queue-switch { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.mk-queue-count { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.mk-marking-form { display: grid; gap: 16px; }
.mk-form-desc { margin: 0; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.mk-part-row { display: grid; gap: 8px; padding: 12px 0; border-bottom: 1px solid ${colorsV2.gray20}; }
.mk-part-row:last-child { border-bottom: none; }
.mk-part-head { display: flex; align-items: center; gap: 8px; }
.mk-skill-tag { font-size: 11px; line-height: 16px; font-weight: 600; letter-spacing: 0.4px; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; }
.mk-band-done { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.green100}; }
.mk-drawer-actions { display: flex; justify-content: flex-end; gap: 8px; }
.mk-btn-primary { border: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; background: ${colorsV2.primary100}; color: ${colorsV2.white100}; }
.mk-btn-primary:disabled { opacity: 0.5; cursor: default; }
.mk-btn-secondary { border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
`;
