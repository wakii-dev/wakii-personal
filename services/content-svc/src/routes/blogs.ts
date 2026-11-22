// blogs.ts — GET /v1/blogs (paged list) + GET /v1/blogs/:slug (detail/overview).
// Port doltech GET /ielts-blogs/landing + /ielts-blogs/listed (list) và
// GET /blogs/overview + detail (fetchBlogOverview / fetchBlogDetail). Response
// list mirror Spring page envelope PageBlogDTO (content/totalElements/
// totalPages/number/size) để landing list components port 1:1.
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import { safeDecode } from '../domain/decode.js';
import type { BlogPostRecord, ContentStore } from '../repo.js';

function toListItem(b: BlogPostRecord) {
  return {
    slug: b.slug,
    title: b.title,
    category: b.category ?? null,
    summary: b.summary ?? null,
    cover: b.cover ?? null,
    author: b.author ?? null,
    views: b.views,
    publishedAt: b.publishedAt ?? null,
  };
}

function toDetail(b: BlogPostRecord) {
  return {
    ...toListItem(b),
    urlInfo: {
      metadata: b.urlInfo.metadata ?? {},
      canonical: b.urlInfo.canonical ?? b.slug,
      redirectUrls: b.urlInfo.redirectUrls ?? [],
      seo: b.urlInfo.seo ?? {},
    },
    body: [...b.body].sort((a, c) => (a.ordering ?? 0) - (c.ordering ?? 0)),
  };
}

export function registerBlogRoutes(app: FastifyInstance, opts: { jwtSecret: string; store: ContentStore }): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/blogs',
    { preHandler: [guard] },
    async (request) => {
      const q = request.query as { page?: string; size?: string; category?: string };
      const page = Number(q.page ?? '0');
      const size = Number(q.size ?? '10');
      const category = q.category?.trim() ? q.category.trim() : undefined;
      const { items, totalElements } = await opts.store.listBlogs({
        page: Number.isInteger(page) && page >= 0 ? page : 0,
        size: Number.isInteger(size) && size >= 1 && size <= 50 ? size : 10,
        category,
      });
      const totalPages = Math.ceil(totalElements / size);
      return {
        content: items.map(toListItem),
        totalElements,
        totalPages,
        number: Number.isInteger(page) && page >= 0 ? page : 0,
        size,
      };
    },
  );

  app.get(
    '/v1/blogs/:slug',
    { preHandler: [guard] },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const blog = await opts.store.getBlogBySlug(safeDecode(slug));
      if (!blog) {
        reply.status(404);
        return {
          error: { code: 'NOT_FOUND', message: 'blog ' + slug + ' không tồn tại', requestId: request.id, details: null },
        };
      }
      return toDetail(blog);
    },
  );
}
