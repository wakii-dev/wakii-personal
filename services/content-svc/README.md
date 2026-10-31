# content-svc — Content domain (Wakii port of doltech Page Management CMS)

Fastify + TS, **port 8084** (conventions/05). Contract-first:
[contracts/openapi/content.yaml](../../contracts/openapi/content.yaml)
(`servers.url: /api/content` — service mount đúng prefix này, conventions/08).

Wakii port của content model doltech — **prerequisite cho việc port 6 landing
sites**. Nguồn spec đã học (repo doltech):

- `libs/core/src/lib/environment/environment.example.ts` L196–323 — page-management
  hosts: `REACT_APP_PAGE_MANAGEMENT_API_HOSTNAME` (m2m), `REACT_PUBLIC_PAGE_MANAGEMENT_SERVICE_API_HOSTNAME`
  (public v2), `REACT_APP_PAGE_MANAGEMENT_{CHINA,GLOBAL}_API_HOSTNAME` (regional
  variants), `REACT_APP_M2M_PAGE_MANAGEMENT_API_HOSTNAME` (m2m nội bộ).
- `@types/ApiPageManagement.generated.d.ts` — `PageResponseDTOObject` (url,
  templateTypeId, pageStatus, extraInfo, redirectUrls, dol/thirdParty/google SEO,
  pageSections, data), `PageSectionDTO` (link/type/linkSettings/description/
  mediaInfo), `GoogleSEOInfoDTO.schemaHtml`, `PageBlogDTO`/`BlogDTO`.
- `libs/ui/src/lib/figma/Layout/Landing/api/pages-landing.m2m.ts` — m2m fetchers:
  published page theo url (`/page` + filter), blog list (`/ielts-blogs/landing`),
  blog overview (`/blogs/overview`), dictionary (`/dictionary/new`,
  `/dictionary/statistic`, `/dictionary/:url`).

**Quyết định port:** doltech chạy 3 host page-management / -china / -global —
wakii gom thành **2 trục variant (locale, region)** trên 1 service; landing hỏi
`(slug, locale, region)` và `domain/compose.ts resolvePage` chạy fallback chain
`(locale,region) → (defLocale,region) → (locale,defRegion) → defaults`. Chỉ
`published` được serve (unpublished/editing = 404).

**Dual-mode** (pattern exams-svc): `DATABASE_URL` có → postgres (migrations
`schema content` chạy lúc boot + boot-seed corpus idempotent `ON CONFLICT DO
NOTHING`); không → mock in-memory cùng corpus (`src/seed.data.ts`), log warn lớn.

**KHÔNG Kafka/outbox:** service read-only (chưa có write side — publish
workflow là việc tiếp theo). conventions/09 là nghĩa vụ của producer; khi thêm
mutation endpoint thì thêm `content.outbox` theo ADR-0008.

## API (đều cần Bearer JWT — m2m profile, service tự verify, conventions/08 rule 4)

| Endpoint | Doltech source | Mô tả |
|---|---|---|
| `GET /api/content/v1/pages/:slug?locale=&region=` | `GET /page/find?url=` (fetchPublishedPagesWithFilter) | Published page theo url key, variant fallback chain; urlInfo {metadata, canonical, redirectUrls, seo{dol,social,google.schemaHtml}} + sections composed |
| `GET /api/content/v1/blogs?page=&size=&category=` | `GET /ielts-blogs/landing` (fetchPagedListBlog) | List paged — envelope mirror Spring `PageBlogDTO` (content/totalElements/totalPages/number/size) |
| `GET /api/content/v1/blogs/:slug` | `GET /blogs/overview` + detail (fetchBlogOverview/fetchBlogDetail) | Blog detail: body sections + urlInfo SEO |
| `GET /api/content/v1/dictionary/new?size=` | `GET /dictionary/new` (fetchNewDictionary) | Từ mới nhất trước (default 6) |
| `GET /api/content/v1/dictionary/stats` | `GET /dictionary/statistic` | `{totalEntries, totalViews, lastUpdatedAt}` |
| `GET /api/content/v1/dictionary/:slug` | `GET /dictionary:url?url=` (fetchDictionaryDetail) | Entry + relatives + **server-composed suggestions** (doltech gọi search-service; scaffold compose từ relatives — single source) |
| `GET /api/content/v1/dictionary/search?q=&size=` | search-service `DICTIONARY_SEARCH_RESULT` (fetchDictionarySuggest) | Typeahead: exact > prefix > substring trên word + viWord |
| `/healthz` `/readyz` (+ mirror `/api/content/*`) | conventions/02 | DB mode readyz = postgres ping + content seeded |

## Schema `content` (migration 001 — boot migrate như exams-svc)

- `content.pages` — UNIQUE (slug, locale, region); `seo`/`metadata`/`data` jsonb;
  `sections` jsonb (PageSectionDTO[] blocks); partial index published lookup.
- `content.blog_posts` — UNIQUE (slug, locale); `url_info`/`body` jsonb; category
  index (doltech contentGroup).
- `content.dictionary_entries` — slug UNIQUE; relatives/examples/stats jsonb.

Role/schema tạo bởi `platform/postgres/init/02-content-svc.sh` (volume cũ: chạy
tay trong container postgres — pattern 02-exams-svc.sh).

## Corpus seed (`src/seed.data.ts` — DB mode boot-seed idempotent + mock mode)

- 3 pages: LANDING_HOME `/` (vi/global — hero/features/testimonials/faq/cta),
  LANDING_HOME `/` (en/global — locale variant), LANDING_DICTIONARY
  `/tra-tu-dien-anh-viet`.
- 3 blog posts (WRITING_IELTS_BLOG + IELTS_INFO_BLOG), 5 dictionary entries
  (communication/community/environment/knowledge/comprehension — relatives chéo).

## TODO (write side + landing port)

- Publish workflow (save/draft/publish — doltech `PUT /page/save`, `POST
  /page/publish`) + outbox events khi có mutation.
- Public anonymous profile (doltech `REACT_PUBLIC_PAGE_MANAGEMENT_*`) — gateway
  route không JWT khi landing client-side cần.
- Page listing endpoint theo type (`/page/landing/all-url` — nav build) khi
  port landing header/footer.
