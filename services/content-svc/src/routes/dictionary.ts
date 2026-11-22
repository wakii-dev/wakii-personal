// dictionary.ts — EV dictionary surface, port 4 m2m fetcher của doltech
// (pages-landing.m2m.ts):
//   GET /v1/dictionary/new      ← GET /dictionary/new?size=6 (fetchNewDictionary)
//   GET /v1/dictionary/stats    ← GET /dictionary/statistic (fetchDictionaryStatistic)
//   GET /v1/dictionary/:slug    ← GET /dictionary:url?url=... (fetchDictionaryDetail)
//   GET /v1/dictionary/search   ← search-service DICTIONARY_SEARCH_RESULT (fetchDictionarySuggest)
// Static segment (/new, /stats, /search) đăng KÝ TRƯỚC param :slug — Fastify
// static-params trie ưu tiên static, nhưng giữ thứ tự cho rõ nghĩa.
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import { composeDictionaryDetail, searchDictionary, toLite } from '../domain/compose.js';
import { safeDecode } from '../domain/decode.js';
import type { ContentStore } from '../repo.js';

export function registerDictionaryRoutes(app: FastifyInstance, opts: { jwtSecret: string; store: ContentStore }): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/dictionary/new',
    { preHandler: [guard] },
    async (request) => {
      const q = request.query as { size?: string };
      const parsed = Number(q.size ?? '6');
      const size = Number.isInteger(parsed) && parsed >= 1 && parsed <= 20 ? parsed : 6;
      const words = await opts.store.listNewDictionaryWords(size);
      return { words };
    },
  );

  app.get(
    '/v1/dictionary/stats',
    { preHandler: [guard] },
    async () => {
      const stats = await opts.store.dictionaryStats();
      return stats;
    },
  );

  app.get(
    '/v1/dictionary/search',
    { preHandler: [guard] },
    async (request, reply) => {
      const q = request.query as { q?: string; size?: string };
      const query = (q.q ?? '').trim();
      if (query === '') {
        reply.status(400);
        return {
          error: { code: 'VALIDATION_ERROR', message: 'query q không được rỗng', requestId: request.id, details: null },
        };
      }
      const parsed = Number(q.size ?? '6');
      const size = Number.isInteger(parsed) && parsed >= 1 && parsed <= 20 ? parsed : 6;
      const entries = await opts.store.listDictionaryEntries();
      return { query, results: searchDictionary(entries, query, size) };
    },
  );

  app.get(
    '/v1/dictionary/:slug',
    { preHandler: [guard] },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const entry = await opts.store.getDictionaryEntry(safeDecode(slug));
      if (!entry) {
        reply.status(404);
        return {
          error: {
            code: 'NOT_FOUND',
            message: 'dictionary entry ' + slug + ' không tồn tại',
            requestId: request.id,
            details: null,
          },
        };
      }
      const detail = composeDictionaryDetail(entry);
      return {
        slug: detail.slug,
        word: detail.word,
        viWord: detail.viWord,
        pronunciation: detail.pronunciation ?? null,
        definition: detail.definition ?? null,
        examples: detail.examples,
        relatives: detail.relatives.map(toLite),
        suggestions: detail.suggestions.map(toLite),
        stats: detail.stats,
      };
    },
  );
}
