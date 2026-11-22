// FinalTestTable — port StandardTableV1 (doltech libs/ui/lib/standard/table/
// StandardTableV1) thu gọn cho marking console: toolbar (search + table top
// filters + slot actions bên phải) · bảng · loading skeleton · empty state ·
// pagination + tổng số dòng. Mock data lọc/paging local (wakii chưa có LMS API).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { EmptyState, Icon, Pagination, Select } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { FilterOption } from '../../data/final-test-shared.js';

const tableCss = `
.ft-table-wrap { background: ${colorsV2.white100}; border-radius: 12px; overflow: hidden; }
.ft-toolbar { display: flex; align-items: center; gap: 12px; padding: 16px 20px; flex-wrap: wrap; }
.ft-toolbar-search { position: relative; }
.ft-toolbar-search .ft-search-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: ${colorsV2.gray120}; line-height: 0; display: inline-flex; }
.ft-toolbar-search input { height: 40px; width: 260px; max-width: 100%; border: 1px solid ${colorsV2.gray40}; border-radius: 8px; padding: 0 12px 0 34px; font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; background: ${colorsV2.white100}; }
.ft-toolbar-search input::placeholder { color: ${colorsV2.gray100}; }
.ft-toolbar-search input:focus { outline: none; border-color: ${colorsV2.blue100}; }
.ft-toolbar-spacer { flex: 1; }
.ft-toolbar-actions { display: flex; align-items: center; gap: 16px; }
.ft-filter-select { width: 150px; }
.ft-table-scroll { overflow-x: auto; }
.ft-table { width: 100%; border-collapse: collapse; }
.ft-table th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 600; color: ${colorsV2.gray120}; padding: 12px 16px; background: ${colorsV2.neutral5}; border-top: 1px solid ${colorsV2.gray20}; border-bottom: 1px solid ${colorsV2.gray20}; white-space: nowrap; }
.ft-table td { font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; padding: 14px 16px; border-bottom: 1px solid ${colorsV2.gray20}; vertical-align: middle; }
.ft-table tr.clickable { cursor: pointer; }
.ft-table tr.clickable:hover td { background: ${colorsV2.neutral10}; }
.ft-table-footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 20px; flex-wrap: wrap; }
.ft-table-total { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-skeleton-row { display: grid; gap: 12px; }
.ft-skeleton-bar { height: 14px; border-radius: 6px; background: ${colorsV2.gray20}; animation: ft-skeleton-pulse 1.2s ease-in-out infinite; }
.ft-skeleton-bar.w40 { width: 40%; } .ft-skeleton-bar.w60 { width: 60%; } .ft-skeleton-bar.w80 { width: 80%; }
@keyframes ft-skeleton-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
`;

export interface FinalTestColumn<T> {
  title: string;
  key: string;
  width?: number;
  render: (row: T) => ReactNode;
}

export interface FinalTestFilterItem<T> {
  key: string;
  /** Prefix doltech filter (Skill / Course / Program / Level / Mode). */
  prefix: string;
  options: FilterOption[];
  /** Lọc local trên mock rows — value null = All. */
  predicate: (row: T, value: string | null) => boolean;
}

interface FinalTestTableProps<T> {
  /** aria-label bảng (tên tab doltech). */
  tableLabel: string;
  columns: FinalTestColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  getSearchText: (row: T) => string;
  searchPlaceholder?: string;
  filterItems?: FinalTestFilterItem<T>[];
  loading?: boolean;
  emptyTitle: string;
  emptyDescription?: string;
  /** Nhãn tổng số dòng — vd (n) => `Tổng ${n} bài test`. */
  totalLabel: (count: number) => string;
  pageSize?: number;
  onRowClick?: (row: T) => void;
  /** Slot phải toolbar — meta 'Last updated' / nút guide (teacher statistic). */
  toolbarActions?: ReactNode;
}

const PAGE_SIZE_DEFAULT = 10;

export function FinalTestTable<T>({
  tableLabel,
  columns,
  rows,
  rowKey,
  getSearchText,
  searchPlaceholder = 'Search by name, email, sdt',
  filterItems = [],
  loading = false,
  emptyTitle,
  emptyDescription,
  totalLabel,
  pageSize = PAGE_SIZE_DEFAULT,
  onRowClick,
  toolbarActions,
}: FinalTestTableProps<T>) {
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(1);

  // Đổi search/filter → về trang 1 (doltech updateFilter reset page: 1, size: 10).
  useEffect(() => {
    setPage(1);
  }, [search, filterValues]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (query && !getSearchText(row).toLowerCase().includes(query)) {
        return false;
      }
      return filterItems.every((item) => {
        const value = filterValues[item.key] ?? null;
        return value === null || item.predicate(row, value);
      });
    });
  }, [rows, search, filterItems, filterValues, getSearchText]);

  const pageCount = Math.max(Math.ceil(filteredRows.length / pageSize), 1);
  const currentPage = Math.min(page, pageCount);
  const pagedRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="ft-table-wrap">
      <style>{tableCss}</style>
      <div className="ft-toolbar">
        <span className="ft-toolbar-search">
          <span aria-hidden className="ft-search-icon">
            <Icon name="search" size={14} />
          </span>
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </span>
        {filterItems.map((item) => (
          <Select
            key={item.key}
            className="ft-filter-select"
            ariaLabel={`Lọc ${item.prefix}`}
            value={filterValues[item.key] ?? undefined}
            placeholder={item.prefix}
            options={item.options.map((option) => ({
              value: option.value ?? '__all__',
              label: option.label,
            }))}
            onChange={(value) =>
              setFilterValues((prev) => ({
                ...prev,
                [item.key]: value === '__all__' ? null : (value as string),
              }))
            }
          />
        ))}
        <span className="ft-toolbar-spacer" />
        {toolbarActions && <div className="ft-toolbar-actions">{toolbarActions}</div>}
      </div>
      {loading ? (
        <div className="ft-skeleton-row" role="status" aria-label="Đang tải dữ liệu" data-testid="ft-table-loading">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ padding: '14px 16px', borderTop: `1px solid ${colorsV2.gray20}` }}>
              <span className="ft-skeleton-bar w40" />
              <span className="ft-skeleton-bar w80" />
              <span className="ft-skeleton-bar w60" />
            </div>
          ))}
        </div>
      ) : filteredRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="ft-table-scroll">
          <table className="ft-table" aria-label={tableLabel}>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                    {col.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={onRowClick ? 'clickable' : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((col) => (
                    <td key={col.key}>{col.render(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="ft-table-footer">
        <span className="ft-table-total">{totalLabel(filteredRows.length)}</span>
        {!loading && pageCount > 1 && (
          <Pagination current={currentPage} pageSize={pageSize} total={filteredRows.length} onChange={setPage} />
        )}
      </div>
    </div>
  );
}
