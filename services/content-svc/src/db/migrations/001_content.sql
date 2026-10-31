-- 001_content.sql — schema `content`: Wakii port của doltech Page Management
-- content model (SMITH BE — prerequisite cho 6 landing sites).
--   content.pages             — published pages keyed by URL (locale/region
--                               variants — doltech page-management/-china/-global
--                               hosts gom thành 2 trục variant), urlInfo (SEO +
--                               google.schemaHtml) + sections jsonb (page-builder
--                               blocks — doltech PageSectionDTO[])
--   content.blog_posts        — blog list/detail (doltech PageBlogDTO/BlogDTO —
--                               ielts-blogs fetchers)
--   content.dictionary_entries— EV dictionary (doltech /dictionary:new|statistic|:url)
-- Corpus seed KHÔNG nằm ở đây — boot-seed idempotent từ src/seed.data.ts qua
-- PgContentStore.seed (ON CONFLICT DO NOTHING) để mock mode cùng 1 nguồn.
-- Mỗi statement 1 block marker "statement-breakpoint" (drizzle-kit format) —
-- runner chạy qua drizzle execute (extended protocol: 1 execute = 1 statement).

CREATE SCHEMA IF NOT EXISTS content;

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS content.pages (
    id            uuid PRIMARY KEY,
    slug          text NOT NULL,
    type          text NOT NULL,
    locale        text NOT NULL DEFAULT 'vi',
    region        text NOT NULL DEFAULT 'global',
    status        varchar(20) NOT NULL DEFAULT 'published'
                  CHECK (status IN ('published', 'unpublished', 'editing')),
    title         text NOT NULL,
    metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
    canonical     text,
    seo           jsonb NOT NULL DEFAULT '{}'::jsonb,
    redirect_urls text[] NOT NULL DEFAULT '{}',
    sections      jsonb NOT NULL DEFAULT '[]'::jsonb,
    data          jsonb NOT NULL DEFAULT '{}'::jsonb,
    published_at  timestamptz,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (slug, locale, region)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_pages_slug ON content.pages (slug);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_pages_type ON content.pages (type);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_pages_published ON content.pages (slug, locale, region)
    WHERE status = 'published';

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS content.blog_posts (
    id           uuid PRIMARY KEY,
    slug         text NOT NULL,
    locale       text NOT NULL DEFAULT 'vi',
    status       varchar(20) NOT NULL DEFAULT 'published'
                 CHECK (status IN ('published', 'unpublished', 'editing')),
    title        text NOT NULL,
    category     text,
    summary      text,
    cover        jsonb,
    author       text,
    views        integer NOT NULL DEFAULT 0,
    url_info     jsonb NOT NULL DEFAULT '{}'::jsonb,
    body         jsonb NOT NULL DEFAULT '[]'::jsonb,
    published_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (slug, locale)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_blogs_category ON content.blog_posts (category);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_blogs_published ON content.blog_posts (published_at DESC)
    WHERE status = 'published';

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS content.dictionary_entries (
    id            uuid PRIMARY KEY,
    slug          text NOT NULL UNIQUE,
    word          text NOT NULL,
    vi_word       text NOT NULL,
    pronunciation text,
    definition    text,
    examples      jsonb NOT NULL DEFAULT '[]'::jsonb,
    relatives     jsonb NOT NULL DEFAULT '[]'::jsonb,
    stats         jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

--> statement-breakpoint
-- Typeahead search (prefix/substring trên word + vi_word) — searchDictionary
-- chạy in-memory trên corpus; index giúp list query lớn hơn về sau.
CREATE INDEX IF NOT EXISTS idx_dictionary_word ON content.dictionary_entries (word);
