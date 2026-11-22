// pages.ts — GET /v1/pages/:slug (contract: contracts/openapi/content.yaml).
// Port doltech GET /page/find?url=... (m2m fetchPublishedPagesWithFilter):
// published page theo url key, variant locale/region resolve bằng domain
// fallback chain (compose.ts resolvePage). Bearer JWT (m2m profile — landing
// SSR gọi server-side như doltech m2mApi).
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import { resolvePage } from '../domain/compose.js';
import { safeDecode } from '../domain/decode.js';
import type { ContentStore } from '../repo.js';

export function registerPageRoutes(
  app: FastifyInstance,
  opts: { jwtSecret: string; store: ContentStore; defaultLocale: string; defaultRegion: string },
): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/pages/:slug',
    { preHandler: [guard] },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const query = request.query as { locale?: string; region?: string };
      const locale = (query.locale ?? opts.defaultLocale).trim() || opts.defaultLocale;
      const region = (query.region ?? opts.defaultRegion).trim() || opts.defaultRegion;

      const pages = await opts.store.listPages();
      const page = resolvePage(
        pages,
        { slug: safeDecode(slug), locale, region },
        { locale: opts.defaultLocale, region: opts.defaultRegion },
      );
      if (!page) {
        reply.status(404);
        return {
          error: {
            code: 'NOT_FOUND',
            message: 'page ' + slug + ' không tồn tại hoặc chưa xuất bản',
            requestId: request.id,
            details: null,
          },
        };
      }
      return {
        id: page.id,
        slug: page.slug,
        type: page.type,
        locale: page.locale,
        region: page.region,
        status: 'published',
        title: page.title,
        urlInfo: {
          metadata: page.urlInfo.metadata ?? {},
          canonical: page.urlInfo.canonical ?? page.slug,
          redirectUrls: page.urlInfo.redirectUrls ?? [],
          seo: page.urlInfo.seo ?? {},
        },
        sections: [...page.sections].sort((a, b) => (a.ordering ?? 0) - (b.ordering ?? 0)),
        data: page.data ?? {},
        publishedAt: page.publishedAt ?? null,
        updatedAt: page.updatedAt ?? null,
      };
    },
  );
}
