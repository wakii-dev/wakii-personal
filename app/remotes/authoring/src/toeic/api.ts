// api — transport dữ liệu TOEIC data-entry KHÔNG gọi API thật (brief: fixture +
// localStorage ok). Method mirror toeic-apis doltech: getToeicListing / getDetailToeic /
// createBasicInfoToeic / updateBasicInfoToeic / updateContentFullTestToeic /
// updatePublishForFullTestToeic / publishFullTestToeic / deleteToeic — đủ cho luồng
// create → edit → preview 1:1, khi nối exams-svc chỉ thay class này.
import { StatusTypeEnum, ToeicTestTypeEnum } from './constants';
import { TOEIC_SEED_FIXTURES } from './fixtures';
import type { ToeicListingPage, ToeicTestRecord } from './model';

/** Mirror FilterPayloadModel (useToeicListingFilter doltech). */
export interface ToeicFilterQuery {
  testType?: string;
  mini?: boolean;
  pageable?: { pageNumber?: number; pageSize?: number; sort?: string };
  searchKey?: string | null;
  level?: string | null;
  part?: string | null;
  examSource?: string | null;
  status?: string | null;
  publishFor?: string | null;
  isUsed?: boolean | null;
}

const STORAGE_KEY = 'wk.toeic.data-entry.tests';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class ToeicDataApi {
  private tests: ToeicTestRecord[];

  constructor(seed: ToeicTestRecord[] = TOEIC_SEED_FIXTURES) {
    this.tests = this.load(seed);
  }

  private load(seed: ToeicTestRecord[]): ToeicTestRecord[] {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) return JSON.parse(raw) as ToeicTestRecord[];
    } catch {
      // corrupt storage → rơi về seed
    }
    return clone(seed);
  }

  private persist() {
    try {
      localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.tests));
    } catch {
      // jsdom/private-mode có thể chặn storage — in-memory vẫn chạy
    }
  }

  /** getToeicListing — filter + sort "lastModifiedAt,desc" + phân trang pageable. */
  getListing(query: ToeicFilterQuery = {}): ToeicListingPage {
    const { testType, mini, searchKey, level, part, status, publishFor, isUsed, pageable } = query;
    let rows = [...this.tests];

    if (testType === ToeicTestTypeEnum.FULL_TEST) {
      rows = rows.filter((t) => t.testType === ToeicTestTypeEnum.FULL_TEST);
    } else if (testType === ToeicTestTypeEnum.FULL_LISTENING) {
      rows = rows.filter((t) => t.testType === ToeicTestTypeEnum.FULL_LISTENING);
    } else if (testType === ToeicTestTypeEnum.FULL_READING) {
      rows = rows.filter((t) => t.testType === ToeicTestTypeEnum.FULL_READING);
    } else if (testType === ToeicTestTypeEnum.LISTENING || testType === ToeicTestTypeEnum.READING) {
      // practice/mini 1 skill — skill filter (ToeicPracticeTestTypeOptions) + cờ mini
      rows = rows.filter((t) => t.testType === testType && (mini ? Boolean(t.mini) : !t.mini));
    } else if (mini !== undefined && mini !== null) {
      // listing practice/mini gộp 2 skill (mode toeic-practice/toeic-mini — không filter typeId)
      const skills: string[] = [ToeicTestTypeEnum.LISTENING, ToeicTestTypeEnum.READING];
      rows = rows.filter((t) => skills.includes(t.testType) && Boolean(t.mini) === Boolean(mini));
    }
    if (part) rows = rows.filter((t) => t.parts.some((p) => p.partType === part) || t.partType === part);
    if (level) rows = rows.filter((t) => t.levelCode === level);
    if (status) rows = rows.filter((t) => t.documentStatus === status);
    if (publishFor) rows = rows.filter((t) => t.publishFor === publishFor);
    if (isUsed !== null && isUsed !== undefined) {
      rows = rows.filter((t) => (isUsed ? t.usedCount > 0 : t.usedCount < 1));
    }
    if (searchKey) {
      const key = searchKey.toLowerCase();
      rows = rows.filter(
        (t) => t.testName.toLowerCase().includes(key) || t.testId.toLowerCase().includes(key),
      );
    }

    const sort = pageable?.sort ?? 'lastModifiedAt,desc';
    const field = sort.split(',')[0];
    const dir = sort.split(',')[1] === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const av = String(a[field as keyof ToeicTestRecord] ?? '');
      const bv = String(b[field as keyof ToeicTestRecord] ?? '');
      return av.localeCompare(bv) * dir;
    });

    const pageNumber = pageable?.pageNumber ?? 0;
    const pageSize = pageable?.pageSize ?? 10;
    const totalElements = rows.length;
    const content = rows.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
    return { content, page: { totalPages: Math.max(1, Math.ceil(totalElements / pageSize)), totalElements } };
  }

  /** getDetailToeic — load đề theo id (edit/preview). */
  getDetail(id: string): ToeicTestRecord | null {
    return this.tests.find((t) => t.id === id) ?? null;
  }

  /** Danh sách đề khả dụng cho modal "Chọn Listening TOEIC" / "Chọn Reading TOEIC". */
  listSelectable(opts: { testType: string; partType?: string | null }): ToeicTestRecord[] {
    return this.tests.filter(
      (t) =>
        t.testType === opts.testType &&
        (!opts.partType || t.parts.some((p) => p.partType === opts.partType) || t.partType === opts.partType),
    );
  }

  /** createBasicInfoToeic → resource mới DRAFT + trả id (navigateEditPath doltech). */
  create(payload: Partial<ToeicTestRecord>): Pick<ToeicTestRecord, 'id' | 'testId'> {
    const seq = this.tests.length + 1;
    const id = `tf-new-${Date.now()}`;
    const record: ToeicTestRecord = {
      id,
      testId: `TF_NEW_${String(seq).padStart(3, '0')}`,
      testName: payload.testName ?? '',
      testType: payload.testType ?? ToeicTestTypeEnum.FULL_TEST,
      levelCode: payload.levelCode,
      examSource: payload.examSource,
      cover: payload.cover,
      typeLabel: payload.typeLabel ?? 'Full test 2 skills',
      partType: payload.partType ?? null,
      directions: payload.directions,
      totalQuestion: payload.totalQuestion ?? 0,
      testDuration: payload.testDuration ?? 0,
      documentStatus: StatusTypeEnum.DRAFT,
      publishFor: null,
      usedCount: 0,
      createdBy: 'lan.de',
      createdAt: new Date().toISOString(),
      lastModifiedAt: new Date().toISOString(),
      mini: payload.mini,
      parts: payload.parts ?? [],
      contentIds: payload.contentIds ?? [],
    };
    this.tests = [record, ...this.tests];
    this.persist();
    return { id: record.id, testId: record.testId };
  }

  /** updateBasicInfoToeic — step Basic info. */
  updateBasicInfo(
    id: string,
    payload: Partial<ToeicTestRecord>,
  ): ToeicTestRecord {
    const record = this.mustGet(id);
    Object.assign(record, payload, { lastModifiedAt: new Date().toISOString() });
    this.persist();
    return clone(record);
  }

  /** updateContentFullTestToeic — step Select part (contentIds order 1..n). */
  updateContent(id: string, contentIds: Array<string | null>): ToeicTestRecord {
    const record = this.mustGet(id);
    record.contentIds = contentIds;
    record.lastModifiedAt = new Date().toISOString();
    this.persist();
    return clone(record);
  }

  /** updatePublishForFullTestToeic + publishFullTestToeic — step Publish for. */
  updatePublishFor(id: string, publishFor: ToeicTestRecord['publishFor']): ToeicTestRecord {
    const record = this.mustGet(id);
    record.publishFor = publishFor;
    record.lastModifiedAt = new Date().toISOString();
    this.persist();
    return clone(record);
  }

  publishTest(id: string): ToeicTestRecord {
    const record = this.mustGet(id);
    record.documentStatus = StatusTypeEnum.PUBLISH;
    record.lastModifiedAt = new Date().toISOString();
    this.persist();
    return clone(record);
  }

  delete(id: string): void {
    this.tests = this.tests.filter((t) => t.id !== id);
    this.persist();
  }

  private mustGet(id: string): ToeicTestRecord {
    const record = this.getDetail(id);
    if (!record) throw new Error(`Toeic test not found: ${id}`);
    return record;
  }
}
