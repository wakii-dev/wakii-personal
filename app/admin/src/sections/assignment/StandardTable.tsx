// StandardTable — port doltech StandardTableV1 (libs/ui/src/lib/standard/table/
// StandardTableV1.tsx): section-top (search + table-top filters + top-right actions)
// + table + footer pagination. Wakii dựng trên @wakii/ui-kit (Input.Search + Select +
// DatePicker range + Table paginator) — pagination client-side trên mock (doltech
// server-side qua react-query, parity hiển thị giữ nguyên).
//
// Table header doltech: uppercase 12px/600 màu neutralSecondary trên neutral5 —
// restyle qua slot classNames.header (class asm-table-head, CSS ở cells.tsx mức console).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DatePicker, Input, Select, Table, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

/** Filter select đầu toolbar (doltech type 'selectOption' — prefix + options). */
export interface TopFilter {
  key: string;
  ariaLabel: string;
  options: ReadonlyArray<{ label: string; value: string }>;
  value: string;
  onChange: (value: string) => void;
}

/** Date range đầu toolbar (doltech type 'datePicker' — placeholder + [from, to]). */
export interface TopDateRange {
  label: string;
  value: [Date, Date] | null;
  onChange: (range: [Date, Date] | null) => void;
}

export interface StandardTableProps<T> {
  columns: Array<TableColumn<T>>;
  dataSource: T[];
  rowKey: keyof T;
  loading?: boolean;
  searchPlaceholder?: string;
  /** Fields client-side search (doltech search param → server). */
  searchFields?: (record: T) => string[];
  topFilters?: TopFilter[];
  dateRange?: TopDateRange;
  /** doltech renderExtraFilters (ButtonModalInfoGuide) / renderTopRightActions (Last updated). */
  extraFilters?: ReactNode;
  topRightActions?: ReactNode;
  pageSize?: number;
  emptyMessage?: string;
}

/** useMockLatency — 150ms simulated fetch để loading skeleton chạy thật (pattern Users). */
export function useMockLatency(deps: unknown[] = []): boolean {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return loading;
}

export function StandardTable<T extends object>({
  columns,
  dataSource,
  rowKey,
  loading = false,
  searchPlaceholder,
  searchFields,
  topFilters = [],
  dateRange,
  extraFilters,
  topRightActions,
  pageSize = 10,
  emptyMessage,
}: StandardTableProps<T>) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !searchFields) {
      return dataSource;
    }
    return dataSource.filter((record) =>
      searchFields(record).some((field) => field.toLowerCase().includes(q)),
    );
  }, [dataSource, search, searchFields]);

  return (
    <div className="asm-standard-table">
      <div className="asm-table-top">
        <div className="asm-table-filters">
          {searchPlaceholder && (
            <div className="asm-table-search">
              <Input.Search
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                allowClear
                onSearch={setSearch}
              />
            </div>
          )}
          {topFilters.map((filter) => (
            <Select
              key={filter.key}
              ariaLabel={filter.ariaLabel}
              options={filter.options.map((o) => ({ ...o }))}
              value={filter.value}
              onChange={(value) => filter.onChange(String(value))}
              className="asm-table-filter-select"
            />
          ))}
          {dateRange && (
            <DatePicker
              range
              placeholder={dateRange.label}
              value={dateRange.value ?? undefined}
              onChange={(range) => dateRange.onChange(range)}
            />
          )}
          {extraFilters}
        </div>
        {topRightActions && <div className="asm-table-top-right">{topRightActions}</div>}
      </div>
      <Table<T>
        columns={columns}
        dataSource={filtered}
        rowKey={rowKey}
        striped
        loading={loading}
        paginator
        pageSize={pageSize}
        emptyMessage={
          <p className="asm-table-empty">{emptyMessage ?? 'Không có dữ liệu'}</p>
        }
        classNames={{ header: 'asm-table-head' }}
      />
    </div>
  );
}

/** Header uppercase doltech (TitleWrapper 12px/600 neutralSecondary trên neutral5). */
export const STANDARD_TABLE_CSS = `
.asm-standard-table { display: grid; gap: 16px; min-width: 0; }
.asm-table-top { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.asm-table-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-width: 0; }
.asm-table-search { width: 226px; }
.asm-table-filter-select { width: 168px; }
.asm-table-top-right { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; display: inline-flex; align-items: center; gap: 8px; }
.asm-table-empty { margin: 0; padding: 24px 16px; text-align: center; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.asm-table-head th { text-transform: uppercase; font-size: 12px; line-height: 16px; letter-spacing: 0.2px; color: ${colorsV2.gray120}; background-color: ${colorsV2.neutral5}; }
`;
