// useListingFilter — port useToeicListingFilter doltech (listing/shared/hooks): state
// filter + methods (reset/updateFilter/setPage/setSize/setSearch/setSort/…) + filterQuery
// payload cùng shape (pageable/searchKey/level/part/examSource/status/publishFor/isUsed).
import { useCallback, useMemo, useState } from 'react';

import type { ToeicFilterQuery } from './api';

interface FilterModel {
  testType: string;
  page: number;
  size: number;
  sort: string;
  search: string;
  level: string | null;
  part: string | null;
  examSource: string | null;
  status: string | null;
  publishFor: string | null;
  isUsed: boolean | null;
}

/** initialState doltech — sort mặc định "lastModifiedAt,desc". */
const INITIAL: FilterModel = {
  testType: '',
  page: 0,
  size: 10,
  sort: 'lastModifiedAt,desc',
  search: '',
  level: null,
  part: null,
  examSource: null,
  status: null,
  publishFor: null,
  isUsed: null,
};

export function useListingFilter(toeicTestType: string, mini?: boolean) {
  const [filter, setFilter] = useState<FilterModel>({ ...INITIAL });

  const reset = useCallback(() => setFilter({ ...INITIAL }), []);
  const updateFilter = useCallback(
    (updated: Partial<FilterModel>) =>
      setFilter((prev) => ({ ...prev, page: 0, ...updated })),
    [],
  );
  const setPage = useCallback((page: number) => setFilter((prev) => ({ ...prev, page })), []);
  const setSize = useCallback(
    (size: number) => setFilter((prev) => ({ ...prev, page: 0, size })),
    [],
  );
  const setSearch = useCallback(
    (search: string | null) => setFilter((prev) => ({ ...prev, page: 0, search: search ?? '' })),
    [],
  );
  const setSort = useCallback(
    (sort: string | null) =>
      setFilter((prev) => ({ ...prev, page: 0, sort: sort || INITIAL.sort })),
    [],
  );

  const filterQuery = useMemo<ToeicFilterQuery>(
    () => ({
      testType: toeicTestType,
      mini,
      pageable: { pageNumber: filter.page, pageSize: filter.size, sort: filter.sort },
      searchKey: filter.search,
      level: filter.level,
      part: filter.part,
      examSource: filter.examSource,
      status: filter.status,
      publishFor: filter.publishFor,
      isUsed: filter.isUsed,
    }),
    [toeicTestType, mini, filter],
  );

  const isFiltered = useMemo(
    () => JSON.stringify(filter) !== JSON.stringify(INITIAL),
    [filter],
  );

  return { filter, filterQuery, isFiltered, reset, updateFilter, setPage, setSize, setSearch, setSort };
}
