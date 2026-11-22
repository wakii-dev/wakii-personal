// schema.ts — drizzle definition của schema `content` (PgContentStore dùng
// raw-ish drizzle queries; definition này giữ 1 source of truth cho typed
// inserts + $inferSelect rows mapping sang domain types).
import { index, integer, jsonb, pgSchema, text, timestamp, unique, uuid, varchar } from 'drizzle-orm/pg-core';

export const contentSchema = pgSchema('content');

export const pages = contentSchema.table(
  'pages',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull(),
    type: text('type').notNull(),
    locale: text('locale').notNull().default('vi'),
    region: text('region').notNull().default('global'),
    status: varchar('status', { length: 20 }).notNull().default('published'),
    title: text('title').notNull(),
    metadata: jsonb('metadata').notNull().default({}),
    canonical: text('canonical'),
    seo: jsonb('seo').notNull().default({}),
    redirectUrls: text('redirect_urls').array().notNull().default([]),
    sections: jsonb('sections').notNull().default([]),
    data: jsonb('data').notNull().default({}),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('pages_slug_locale_region_key').on(t.slug, t.locale, t.region),
    index('idx_pages_slug').on(t.slug),
    index('idx_pages_type').on(t.type),
  ],
);

export const blogPosts = contentSchema.table(
  'blog_posts',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull(),
    locale: text('locale').notNull().default('vi'),
    status: varchar('status', { length: 20 }).notNull().default('published'),
    title: text('title').notNull(),
    category: text('category'),
    summary: text('summary'),
    cover: jsonb('cover'),
    author: text('author'),
    views: integer('views').notNull().default(0),
    urlInfo: jsonb('url_info').notNull().default({}),
    body: jsonb('body').notNull().default([]),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('blog_posts_slug_locale_key').on(t.slug, t.locale), index('idx_blogs_category').on(t.category)],
);

export const dictionaryEntries = contentSchema.table(
  'dictionary_entries',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    word: text('word').notNull(),
    viWord: text('vi_word').notNull(),
    pronunciation: text('pronunciation'),
    definition: text('definition'),
    examples: jsonb('examples').notNull().default([]),
    relatives: jsonb('relatives').notNull().default([]),
    stats: jsonb('stats').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_dictionary_word').on(t.word)],
);

export type PageRow = typeof pages.$inferSelect;
export type NewPageRow = typeof pages.$inferInsert;
export type BlogRow = typeof blogPosts.$inferSelect;
export type NewBlogRow = typeof blogPosts.$inferInsert;
export type DictionaryRow = typeof dictionaryEntries.$inferSelect;
export type NewDictionaryRow = typeof dictionaryEntries.$inferInsert;
