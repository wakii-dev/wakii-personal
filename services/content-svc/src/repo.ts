// repo.ts — ContentStore port: mọi api handler chỉ biết interface này.
// 2 implementation: InMemoryContentStore (mock mode + unit tests — seed cùng
// nguồn seed.data.ts) và PgContentStore (db/repo.pg.ts — schema `content`).
// Pattern exams-svc AttemptsStore.
import type { BlogPostRecord, DictionaryEntryRecord, PageRecord } from './domain/types.js';
import { toLite, type DictionaryWordLite } from './domain/compose.js';

// Re-export domain records — repo.ts là import point duy nhất của api layer.
export type { BlogPostRecord, DictionaryEntryRecord, PageRecord };

export interface BlogListQuery {
  page: number;
  size: number;
  category?: string;
}

export interface BlogListResult {
  items: BlogPostRecord[];
  totalElements: number;
}

export interface ContentStore {
  /** Toàn bộ page rows (mock mode: lọc trên RAM — corpus landing nhỏ; DB mode
   * PgContentStore lọc published + slug/locale/region ở WHERE). Domain
   * resolvePage chạy variant fallback chain trên kết quả này. */
  listPages(): Promise<PageRecord[]>;

  getBlogBySlug(slug: string): Promise<BlogPostRecord | null>;

  listBlogs(q: BlogListQuery): Promise<BlogListResult>;

  listNewDictionaryWords(size: number): Promise<DictionaryWordLite[]>;

  getDictionaryEntry(slug: string): Promise<DictionaryEntryRecord | null>;

  listDictionaryEntries(): Promise<DictionaryEntryRecord[]>;

  dictionaryStats(): Promise<{ totalEntries: number; totalViews: number; lastUpdatedAt: string | null }>;

  /** Boot seed (idempotent) — DB mode: ON CONFLICT DO NOTHING; mock: replace. */
  seed(pages: PageRecord[], blogs: BlogPostRecord[], dictionary: DictionaryEntryRecord[]): Promise<void>;

  /** readyz (conventions/02 rule 2): DB mode = ping thật; mock = đã seed. */
  ready(): Promise<void>;
}

/** Mock/in-memory store — mock mode của server.ts + unit tests (no DB). */
export class InMemoryContentStore implements ContentStore {
  private pages: PageRecord[] = [];
  private blogs: BlogPostRecord[] = [];
  private dictionary: DictionaryEntryRecord[] = [];

  async listPages(): Promise<PageRecord[]> {
    return this.pages;
  }

  async getBlogBySlug(slug: string): Promise<BlogPostRecord | null> {
    return this.blogs.find((b) => b.slug === slug && b.status === 'published') ?? null;
  }

  async listBlogs(q: BlogListQuery): Promise<BlogListResult> {
    const listed = this.blogs
      .filter((b) => b.status === 'published' && (!q.category || b.category === q.category))
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    return { items: listed.slice(q.page * q.size, q.page * q.size + q.size), totalElements: listed.length };
  }

  async listNewDictionaryWords(size: number): Promise<DictionaryWordLite[]> {
    return [...this.dictionary]
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, size)
      .map(toLite);
  }

  async getDictionaryEntry(slug: string): Promise<DictionaryEntryRecord | null> {
    return this.dictionary.find((d) => d.slug === slug) ?? null;
  }

  async listDictionaryEntries(): Promise<DictionaryEntryRecord[]> {
    return this.dictionary;
  }

  async dictionaryStats(): Promise<{ totalEntries: number; totalViews: number; lastUpdatedAt: string | null }> {
    const totalViews = this.dictionary.reduce((sum, e) => sum + Number(e.stats.views ?? 0), 0);
    const lastUpdatedAt = this.dictionary.reduce<string | null>(
      (latest, e) => (e.updatedAt && (!latest || e.updatedAt > latest) ? e.updatedAt : latest),
      null,
    );
    return { totalEntries: this.dictionary.length, totalViews, lastUpdatedAt };
  }

  async seed(pages: PageRecord[], blogs: BlogPostRecord[], dictionary: DictionaryEntryRecord[]): Promise<void> {
    this.pages = pages;
    this.blogs = blogs;
    this.dictionary = dictionary;
  }

  async ready(): Promise<void> {
    if (this.pages.length === 0) throw new Error('content store chưa seed');
  }
}
