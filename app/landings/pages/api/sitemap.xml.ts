// pages/api/sitemap.xml.ts — port apps/landing-blog/pages/api/sitemap.xml.tsx
// (UrlSet + js2xml thay bằng XML builder tay — giữ deps minimum). Nguồn URL:
// routes listing tĩnh + toàn bộ blog posts từ content-svc (fallback fixture).
import type { NextApiRequest, NextApiResponse } from 'next';
import { fetchBlogs } from '../../lib/contentClient';
import { LISTING_ROUTES } from '../../lib/routing';
import { SITE_URL, toAbsoluteCanonical } from '../../lib/seo';
import type { UrlInfo } from '../../lib/models';

class UrlSet {
  private readonly urls: Array<{ loc: string; lastmod?: string; priority: number }> = [];

  public addUrl({ loc, lastmod, priority = 0.64 }: { loc: string; lastmod?: string; priority?: number }) {
    this.urls.push({ loc, lastmod, priority });
  }

  public toXml(): string {
    const escape = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const entries = this.urls
      .map(
        (u) =>
          `    <url>\n      <loc>${escape(u.loc)}</loc>\n${
            u.lastmod ? `      <lastmod>${escape(u.lastmod)}</lastmod>\n` : ''
          }      <priority>${u.priority}</priority>\n    </url>`,
      )
      .join('\n');
    return `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
  }
}

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  const urlset = new UrlSet();
  urlset.addUrl({ loc: SITE_URL, priority: 1 });

  for (const route of LISTING_ROUTES) {
    urlset.addUrl({
      loc: toAbsoluteCanonical({ canonical: route.path } as UrlInfo, route.path),
      priority: 0.8,
    });
  }

  // Blog posts — đọc hết các trang (corpus nhỏ; doltech chunk 2000/site-map).
  let page = 0;
  let totalPages = 1;
  do {
    const { data } = await fetchBlogs({ page, size: 50 });
    totalPages = data.totalPages;
    for (const item of data.content) {
      urlset.addUrl({
        loc: toAbsoluteCanonical({ canonical: item.slug } as UrlInfo, item.slug),
        lastmod: item.publishedAt ?? undefined,
        priority: 0.64,
      });
    }
    page += 1;
  } while (page < totalPages);

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/xml');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.end(urlset.toXml());
}
