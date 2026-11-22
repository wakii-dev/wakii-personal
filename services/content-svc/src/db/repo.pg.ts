// repo.pg.ts — PgContentStore: ContentStore trên schema `content` (drizzle +
// pg Pool). Read path đơn giản (landing corpus nhỏ); boot-seed idempotent
// ON CONFLICT DO NOTHING (pattern exams-svc seedActiveForms).
import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { blogPosts, dictionaryEntries, pages, type BlogRow, type DictionaryRow, type PageRow } from './schema.js';
import type { ContentStore, BlogListQuery, BlogListResult } from '../repo.js';
import type {
  BlogPostRecord,
  DictionaryEntryRecord,
  DictionaryRelative,
  PageRecord,
  PageSection,
  PageStatus,
  UrlInfo,
} from '../domain/types.js';
import { toLite, type DictionaryWordLite } from '../domain/compose.js';

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

function mapPage(row: PageRow): PageRecord {
  const urlInfo: UrlInfo = {
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    canonical: row.canonical ?? undefined,
    redirectUrls: row.redirectUrls ?? [],
    seo: (row.seo ?? {}) as UrlInfo['seo'],
  };
  return {
    id: row.id,
    slug: row.slug,
    type: row.type,
    locale: row.locale,
    region: row.region,
    status: row.status as PageStatus,
    title: row.title,
    urlInfo,
    sections: (row.sections ?? []) as PageSection[],
    data: (row.data ?? {}) as Record<string, unknown>,
    publishedAt: iso(row.publishedAt),
    updatedAt: iso(row.updatedAt),
  };
}

function mapBlog(row: BlogRow): BlogPostRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category ?? undefined,
    summary: row.summary ?? undefined,
    cover: (row.cover ?? null) as BlogPostRecord['cover'],
    author: row.author ?? undefined,
    views: row.views,
    urlInfo: {
      metadata: ((row.urlInfo as Record<string, unknown>)?.metadata ?? {}) as Record<string, unknown>,
      canonical: ((row.urlInfo as Record<string, unknown>)?.canonical as string | undefined) ?? undefined,
      redirectUrls: ((row.urlInfo as Record<string, unknown>)?.redirectUrls as string[] | undefined) ?? [],
      seo: ((row.urlInfo as Record<string, unknown>)?.seo ?? {}) as UrlInfo['seo'],
    },
    body: (row.body ?? []) as PageSection[],
    status: row.status as PageStatus,
    locale: row.locale,
    publishedAt: iso(row.publishedAt),
  };
}

function mapDictionary(row: DictionaryRow): DictionaryEntryRecord {
  return {
    id: row.id,
    slug: row.slug,
    word: row.word,
    viWord: row.viWord,
    pronunciation: row.pronunciation ?? undefined,
    definition: row.definition ?? undefined,
    examples: (row.examples ?? []) as string[],
    relatives: (row.relatives ?? []) as DictionaryRelative[],
    stats: (row.stats ?? {}) as Record<string, unknown>,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export class PgContentStore implements ContentStore {
  constructor(private readonly db: NodePgDatabase) {}

  async listPages(): Promise<PageRecord[]> {
    const rows = await this.db.select().from(pages).where(eq(pages.status, 'published'));
    return rows.map(mapPage);
  }

  async getBlogBySlug(slug: string): Promise<BlogPostRecord | null> {
    const rows = await this.db
      .select()
      .from(blogPosts)
      .where(and(eq(blogPosts.slug, slug), eq(blogPosts.status, 'published')))
      .limit(1);
    return rows[0] ? mapBlog(rows[0]) : null;
  }

  async listBlogs(q: BlogListQuery): Promise<BlogListResult> {
    const where = q.category
      ? and(eq(blogPosts.status, 'published'), eq(blogPosts.category, q.category))
      : eq(blogPosts.status, 'published');
    const total = await this.db.select({ n: count() }).from(blogPosts).where(where);
    const rows = await this.db
      .select()
      .from(blogPosts)
      .where(where)
      .orderBy(desc(blogPosts.publishedAt))
      .limit(q.size)
      .offset(q.page * q.size);
    return { items: rows.map(mapBlog), totalElements: total[0]?.n ?? 0 };
  }

  async listNewDictionaryWords(size: number): Promise<DictionaryWordLite[]> {
    const rows = await this.db
      .select()
      .from(dictionaryEntries)
      .orderBy(desc(dictionaryEntries.createdAt))
      .limit(size);
    return rows.map(mapDictionary).map(toLite);
  }

  async getDictionaryEntry(slug: string): Promise<DictionaryEntryRecord | null> {
    const rows = await this.db.select().from(dictionaryEntries).where(eq(dictionaryEntries.slug, slug)).limit(1);
    return rows[0] ? mapDictionary(rows[0]) : null;
  }

  async listDictionaryEntries(): Promise<DictionaryEntryRecord[]> {
    const rows = await this.db.select().from(dictionaryEntries).orderBy(asc(dictionaryEntries.word));
    return rows.map(mapDictionary);
  }

  async dictionaryStats(): Promise<{ totalEntries: number; totalViews: number; lastUpdatedAt: string | null }> {
    const rows = await this.db
      .select({
        n: count(),
        views: sql<number>`coalesce(sum((${dictionaryEntries.stats} ->> 'views')::numeric), 0)::int`,
        last: sql<string | null>`max(${dictionaryEntries.updatedAt})`,
      })
      .from(dictionaryEntries);
    const r = rows[0];
    return {
      totalEntries: r?.n ?? 0,
      totalViews: Number(r?.views ?? 0),
      lastUpdatedAt: r?.last ? new Date(r.last).toISOString() : null,
    };
  }

  /** Boot seed — idempotent: ON CONFLICT DO NOTHING (volume sống + volume mới
   * cùng hành vi; corpus thật do write side quản là nhiệm vụ sau). */
  async seed(p: PageRecord[], b: BlogPostRecord[], d: DictionaryEntryRecord[]): Promise<void> {
    if (p.length > 0) {
      await this.db
        .insert(pages)
        .values(
          p.map((x) => ({
            id: x.id,
            slug: x.slug,
            type: x.type,
            locale: x.locale,
            region: x.region,
            status: x.status,
            title: x.title,
            metadata: x.urlInfo.metadata ?? {},
            canonical: x.urlInfo.canonical ?? null,
            seo: x.urlInfo.seo ?? {},
            redirectUrls: x.urlInfo.redirectUrls ?? [],
            sections: x.sections,
            data: x.data ?? {},
            publishedAt: x.publishedAt ? new Date(x.publishedAt) : null,
            updatedAt: x.updatedAt ? new Date(x.updatedAt) : new Date(),
          })),
        )
        .onConflictDoNothing();
    }
    if (b.length > 0) {
      await this.db
        .insert(blogPosts)
        .values(
          b.map((x) => ({
            id: x.id,
            slug: x.slug,
            locale: x.locale,
            status: x.status,
            title: x.title,
            category: x.category ?? null,
            summary: x.summary ?? null,
            cover: x.cover ?? null,
            author: x.author ?? null,
            views: x.views,
            urlInfo: { metadata: x.urlInfo.metadata ?? {}, canonical: x.urlInfo.canonical ?? x.slug, redirectUrls: x.urlInfo.redirectUrls ?? [], seo: x.urlInfo.seo ?? {} },
            body: x.body,
            publishedAt: x.publishedAt ? new Date(x.publishedAt) : null,
            updatedAt: new Date(),
          })),
        )
        .onConflictDoNothing();
    }
    if (d.length > 0) {
      await this.db
        .insert(dictionaryEntries)
        .values(
          d.map((x) => ({
            id: x.id,
            slug: x.slug,
            word: x.word,
            viWord: x.viWord,
            pronunciation: x.pronunciation ?? null,
            definition: x.definition ?? null,
            examples: x.examples,
            relatives: x.relatives,
            stats: x.stats,
            createdAt: x.createdAt ? new Date(x.createdAt) : new Date(),
            updatedAt: x.updatedAt ? new Date(x.updatedAt) : new Date(),
          })),
        )
        .onConflictDoNothing();
    }
  }

  async ready(): Promise<void> {
    const rows = await this.db.select({ n: count() }).from(pages);
    if (!rows[0] || rows[0].n === 0) throw new Error('content.pages chưa seed');
  }
}
