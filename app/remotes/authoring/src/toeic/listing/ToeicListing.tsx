// ToeicListing — port 1:1 chrome listing doltech (ListingToeicFullTest +
// ToeicFullFilterSearch + ToeicFullTable + useToeicTableColumns + các column cell):
//   Filter: InputGreyStyleSearchBar "Search by name / ID" + FilterLevel + FilterButton
//           (extra-filters drawer) + Button.Primary "Create test"
//   Table:  Test name (sub: id • level • part) · Exam source · Số câu - phút · Status
//           (Editing/Done/Draft) · For (Nobody/All/-) · Used · Created date · action
//           (Preview/Edit/Delete/Clone/History — DropdownListMoreAction)
//   Pagination: hideOnSinglePage doltech.
// Styled-components doltech → scoped CSS `.wk-toeic-*` + colorsV2 (fe-shared/dol-theme).
import { useMemo, useState } from 'react';
import { Button, Input, Pagination, Select, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

import {
  StatusTypeEnum,
  ToeicBookTypeContent,
  ToeicBookTypeEnum,
  ToeicLevelContent,
  ToeicLevelTypeEnum,
  ToeicPartContent,
  ToeicListingLevelOptions,
} from '../constants';
import type { ToeicListingPage, ToeicModeConfig, ToeicTestRecord } from '../model';
import { useListingFilter } from '../useListingFilter';
import type { ToeicDataApi, ToeicFilterQuery } from '../api';

const css = `
.wk-toeic-listing {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 16px;
  padding: 16px 16px 24px;
}
.wk-toeic-listing__toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}
.wk-toeic-listing__filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.wk-toeic-listing__search { width: 246px; }
.wk-toeic-listing__table-wrap {
  overflow-x: auto;
  border: 1px solid ${colorsV2.gray20};
  border-radius: 8px;
  background-color: ${colorsV2.white100};
}
.wk-toeic-listing table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.wk-toeic-listing th {
  font-size: 12px;
  font-weight: 600;
  color: ${colorsV2.gray140};
  text-align: left;
  padding: 12px 16px;
  background-color: ${colorsV2.gray10};
  border-bottom: 1px solid ${colorsV2.gray20};
  cursor: pointer;
  white-space: nowrap;
}
.wk-toeic-listing td {
  padding: 10px 16px;
  border-bottom: 1px solid ${colorsV2.gray20};
  vertical-align: middle;
  font-size: 14px;
  color: ${colorsV2.gray180};
}
.wk-toeic-listing tr:last-child td { border-bottom: none; }
.wk-toeic-listing tbody tr { cursor: pointer; }
.wk-toeic-listing tbody tr:hover { background-color: ${colorsV2.gray10}; }
.wk-toeic-listing__name-main {
  font-weight: 500;
  color: ${colorsV2.gray180};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wk-toeic-listing__name-sub {
  display: flex;
  align-items: center;
  font-size: 12px;
  color: ${colorsV2.gray120};
  white-space: nowrap;
  overflow: hidden;
}
.wk-toeic-listing__dot { color: ${colorsV2.gray40}; margin: 0 8px; }
.wk-toeic-listing__cell-question { font-weight: 500; color: ${colorsV2.gray180}; }
.wk-toeic-listing__cell-minutes { font-size: 12px; color: ${colorsV2.gray120}; }
.wk-toeic-listing__cell-date { color: ${colorsV2.gray180}; }
.wk-toeic-listing__cell-date-sub { font-size: 12px; color: ${colorsV2.gray120}; }
.wk-toeic-listing__actions { position: relative; }
.wk-toeic-listing__more {
  border: 1px solid ${colorsV2.gray20};
  background-color: ${colorsV2.white100};
  border-radius: 8px;
  width: 32px;
  height: 32px;
  cursor: pointer;
  color: ${colorsV2.gray140};
  font-size: 16px;
}
.wk-toeic-listing__menu {
  position: absolute;
  right: 0;
  top: 36px;
  z-index: 20;
  min-width: 180px;
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.gray20};
  border-radius: 8px;
  padding: 4px;
  display: grid;
}
.wk-toeic-listing__menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  border: none;
  background: transparent;
  padding: 8px 12px;
  font-size: 14px;
  color: ${colorsV2.gray180};
  text-align: left;
  cursor: pointer;
  border-radius: 6px;
}
.wk-toeic-listing__menu-item:hover { background-color: ${colorsV2.gray10}; }
.wk-toeic-listing__menu-item--danger { color: ${colorsV2.red140}; }
.wk-toeic-listing__empty {
  padding: 40px 16px;
  text-align: center;
  color: ${colorsV2.gray120};
}
.wk-toeic-listing__pagination { display: flex; justify-content: flex-end; }
`;

/** doltech StatusTypeEnum → ColumnStatus Tag (warning/success/disabled). */
export function ColumnStatus({ status }: { status?: string }) {
  switch (status) {
    case StatusTypeEnum.EDITING:
      return (
        <Tag style={{ color: colorsV2.yellowReadable, borderColor: colorsV2.yellow40, background: colorsV2.yellow10 }}>
          Editing
        </Tag>
      );
    case StatusTypeEnum.PUBLISH:
      return (
        <Tag style={{ color: colorsV2.green140, borderColor: colorsV2.green60, background: colorsV2.green10 }}>
          Done
        </Tag>
      );
    default:
      return (
        <Tag style={{ color: colorsV2.gray140, borderColor: colorsV2.gray40, background: colorsV2.gray10 }}>
          Draft
        </Tag>
      );
  }
}

/** doltech ColumnFor — Nobody/All/'-'. */
export function ColumnFor({ publishFor }: { publishFor?: string | null }) {
  if (publishFor === 'NOBODY') {
    return (
      <Tag style={{ color: colorsV2.gray140, borderColor: colorsV2.gray40, background: colorsV2.gray10 }}>
        Nobody
      </Tag>
    );
  }
  if (publishFor === 'ALL') {
    return (
      <Tag style={{ color: colorsV2.green140, borderColor: colorsV2.green60, background: colorsV2.green10 }}>
        All
      </Tag>
    );
  }
  return <span>-</span>;
}

/** doltech ColumnUsed — Used/Unused. */
export function ColumnUsed({ usedCount }: { usedCount?: number }) {
  return (
    <span style={{ color: usedCount && usedCount > 0 ? colorsV2.green140 : colorsV2.gray120 }}>
      {usedCount && usedCount > 0 ? 'Used' : 'Unused'}
    </span>
  );
}

/** doltech CoulumnName — testName + sub "id • level • part". */
export function ColumnName({ record }: { record: ToeicTestRecord }) {
  const level = record.levelCode ? ToeicLevelContent[record.levelCode as ToeicLevelTypeEnum] : null;
  // ToeicPartContent doltech không map split PART_7_1/PART_7_2 — fallback raw value
  const partName = record.partType
    ? (ToeicPartContent[record.partType as keyof typeof ToeicPartContent] ?? record.partType)
    : null;
  return (
    <div className="wk-toeic-listing__name">
      <div className="wk-toeic-listing__name-main" title={record.testName}>
        {record.testName}
      </div>
      <div className="wk-toeic-listing__name-sub">
        <span>{record.testId}</span>
        {level && (
          <>
            <span className="wk-toeic-listing__dot">•</span>
            <span>{level}</span>
          </>
        )}
        {partName && (
          <>
            <span className="wk-toeic-listing__dot">•</span>
            <span>{partName}</span>
          </>
        )}
      </div>
    </div>
  );
}

/** doltech CellQuestionAndMinutes — "N câu" / "N phút". */
export function CellQuestionAndMinutes({ record }: { record: ToeicTestRecord }) {
  const minutes = Math.floor(record.testDuration / 1000 / 60);
  return (
    <div>
      <div className="wk-toeic-listing__cell-question">{record.totalQuestion > 0 ? `${record.totalQuestion} câu` : '-'}</div>
      <div className="wk-toeic-listing__cell-minutes">{minutes > 0 ? `${minutes} phút` : '-'}</div>
    </div>
  );
}

/** doltech ColumnLastModified — date + by. */
function formatDateString(iso?: string) {
  if (!iso) return '-';
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function ColumnLastModified({ record }: { record: ToeicTestRecord }) {
  return (
    <div>
      <div className="wk-toeic-listing__cell-date">{formatDateString(record.lastModifiedAt)}</div>
      <div className="wk-toeic-listing__cell-date-sub">{record.createdBy || '-'}</div>
    </div>
  );
}

/** doltech DropdownListMoreAction — Preview/Edit/Delete/Clone/History. */
export function DropdownListMoreAction(props: {
  onPreviewTest?: () => void;
  onUpdate?: () => void;
  onDelete?: () => void;
  canReview: boolean;
  canDelete: boolean;
  onClose: () => void;
}) {
  const { onPreviewTest, onUpdate, onDelete, canReview, canDelete, onClose } = props;
  return (
    <div className="wk-toeic-listing__menu" role="menu">
      {canReview && (
        <button
          type="button"
          role="menuitem"
          className="wk-toeic-listing__menu-item"
          onClick={() => {
            onClose();
            onPreviewTest?.();
          }}
        >
          Preview
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        className="wk-toeic-listing__menu-item"
        onClick={() => {
          onClose();
          onUpdate?.();
        }}
      >
        Edit
      </button>
      {canDelete && (
        <button
          type="button"
          role="menuitem"
          className="wk-toeic-listing__menu-item wk-toeic-listing__menu-item--danger"
          onClick={() => {
            onClose();
            onDelete?.();
          }}
        >
          Delete
        </button>
      )}
    </div>
  );
}

export interface ToeicListingProps {
  modeConfig: ToeicModeConfig;
  api: ToeicDataApi;
  onCreateTest: () => void;
  onUpdateTest: (id: string) => void;
  onPreviewTest: (id: string) => void;
}

/** Container listing — FilterSearch + Table + Pagination (ListingToeicFullTest doltech). */
export function ToeicListing(props: ToeicListingProps) {
  const { modeConfig, api, onCreateTest, onUpdateTest, onPreviewTest } = props;
  const { filter, filterQuery, updateFilter, reset, setPage, setSize, setSearch, setSort } =
    useListingFilter(modeConfig.listingTestType, modeConfig.mini);
  // version — refetch sau mutate (delete) vì api in-memory không có cache invalidation
  const [version, setVersion] = useState(0);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const data = useMemo<ToeicListingPage>(
    () => api.getListing(filterQuery as ToeicFilterQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, filterQuery, version],
  );

  function runQuery() {
    setVersion((v) => v + 1);
  }

  const rows = data.content;

  return (
    <div className="wk-toeic-listing" data-mode={modeConfig.mode}>
      <style>{css}</style>
      <div className="wk-toeic-listing__toolbar">
        <div className="wk-toeic-listing__filters">
          <Input.Search
            type="search"
            aria-label="Search by name / ID"
            placeholder="Search by name / ID"
            allowClear
            className="wk-toeic-listing__search"
            onChange={(event) => {
              setSearch(event.target.value);
              runQuery();
            }}
          />
          <Select
            ariaLabel="Level"
            placeholder="Level"
            value={filter.level ?? 'All'}
            options={ToeicListingLevelOptions.map((o) => ({ value: (o.key ?? 'All') as string, label: o.value }))}
            onChange={(value) => {
              const level = Array.isArray(value) ? value[0] : value;
              updateFilter({ level: level === 'All' ? null : level });
              runQuery();
            }}
            className="min-w-[110px]"
          />
          <Button
            onClick={() => {
              reset();
              runQuery();
            }}
          >
            Clear filters
          </Button>
        </div>
        <Button type="primary" onClick={onCreateTest}>
          Create test
        </Button>
      </div>

      <div className="wk-toeic-listing__table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 320 }}>Test name</th>
              <th style={{ width: 110 }}>Exam source</th>
              <th style={{ width: 120 }}>Số câu - phút</th>
              <th style={{ width: 100 }} onClick={() => { setSort(filter.sort.endsWith('asc') ? 'documentStatus,desc' : 'documentStatus,asc'); runQuery(); }}>Status</th>
              <th style={{ width: 100 }}>For</th>
              <th style={{ width: 90 }}>Used</th>
              <th style={{ width: 140 }} onClick={() => { setSort(filter.sort.endsWith('asc') ? 'lastModifiedAt,desc' : 'lastModifiedAt,asc'); runQuery(); }}>Created date</th>
              <th style={{ width: 64 }} aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className="wk-toeic-listing__empty">Không có đề nào khớp bộ lọc.</div>
                </td>
              </tr>
            )}
            {rows.map((record) => (
              <tr key={record.id} onClick={() => onUpdateTest(record.id)}>
                <td><ColumnName record={record} /></td>
                <td>{record.examSource ? ToeicBookTypeContent[record.examSource as ToeicBookTypeEnum] ?? record.examSource : '-'}</td>
                <td><CellQuestionAndMinutes record={record} /></td>
                <td><ColumnStatus status={record.documentStatus} /></td>
                <td><ColumnFor publishFor={record.publishFor} /></td>
                <td><ColumnUsed usedCount={record.usedCount} /></td>
                <td><ColumnLastModified record={record} /></td>
                <td className="wk-toeic-listing__actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="wk-toeic-listing__more"
                    aria-label={`More actions for ${record.testName}`}
                    aria-haspopup="menu"
                    aria-expanded={menuFor === record.id}
                    onClick={() => setMenuFor(menuFor === record.id ? null : record.id)}
                  >
                    ⋯
                  </button>
                  {menuFor === record.id && (
                    <DropdownListMoreAction
                      canReview={record.documentStatus !== StatusTypeEnum.DRAFT}
                      canDelete={record.usedCount < 1}
                      onPreviewTest={() => onPreviewTest(record.id)}
                      onUpdate={() => onUpdateTest(record.id)}
                      onDelete={() => {
                        api.delete(record.id);
                        runQuery();
                      }}
                      onClose={() => setMenuFor(null)}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.page.totalElements > 0 && (
        <div className="wk-toeic-listing__pagination">
          <Pagination
            current={filter.page + 1}
            pageSize={filter.size}
            total={data.page.totalElements}
            onChange={(p) => {
              setPage(p - 1);
              setSize(filter.size);
              runQuery();
            }}
          />
        </div>
      )}
    </div>
  );
}
