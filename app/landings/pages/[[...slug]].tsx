// pages/[[...slug]].tsx — port doltech apps/landing-blog/pages/[...slug].tsx
// (catch-all: getServerSideProps resolve url → PageTemplate switch theo
// urlInfo.type; SEO meta từ urlInfo — buildSeoMeta + hardCodedSeoMetaData).
// Optional catch-all để phục vụ cả `/` (LANDING_HOME).
import type { GetServerSideProps } from 'next';
import { LandingHeader } from '../components/LandingHeader';
import { SeoTags } from '../components/SeoTags';
import { SharedFooter } from '../components/SharedFooter';
import { SectionBlocks } from '../components/SectionBlocks';
import { BlogDetailPage } from '../templates/BlogDetailPage';
import { BlogListingPage } from '../templates/BlogListingPage';
import type { ResolveRouteResult } from '../lib/routing';
import { isListingPageType, resolveRoute } from '../lib/routing';
import { buildSeoMeta } from '../lib/seo';

export interface SlugPageProps extends ResolveRouteResult {
  seo: ReturnType<typeof buildSeoMeta>;
  /** Slug path gốc (sau khi strip /page/N) — cho pagination + canonical fallback. */
  slugPath: string;
  breadcrumb?: string;
  /** Override render body (test/preview) — mặc định PageTemplate. */
  children?: React.ReactNode;
}

/**
 * Port PageTemplate (routers/route.template.tsx) — switch theo pageType:
 * listing types → BlogListingPage (LandingLayoutListing variant); VIEW_BLOG →
 * BlogDetailPage; type khác → generic sections page (content-svc Page.sections).
 */
export const PageTemplate = ({ pageProps }: { pageProps: SlugPageProps }) => {
  const { pageType, page, blog, blogPage, slugPath, breadcrumb } = pageProps;

  return (
    <div className="common-layout">
      <LandingHeader activePageType={isListingPageType(pageType) ? pageType : undefined} />
      <main id="landing-layout">
        {isListingPageType(pageType) && blogPage && (
          <BlogListingPage
            blogData={blogPage}
            urlInfo={pageProps.urlInfo}
            breadcrumb={breadcrumb}
            currentPageUrl={slugPath}
          />
        )}
        {pageType === 'VIEW_BLOG' && blog && <BlogDetailPage blog={blog} />}
        {!isListingPageType(pageType) && pageType !== 'VIEW_BLOG' && page && (
          <div className="generic-sections-page">
            <div className="limit-container">
              <SectionBlocks sections={page.sections} />
            </div>
          </div>
        )}
      </main>
      <SharedFooter />
    </div>
  );
};

/** Port SlugPage — SEO head (urlInfo, React 19 hoist title/meta/link) + template. */
export const SlugPage = (props: SlugPageProps) => {
  const { seo, urlInfo, children } = props;
  const ogImageAlt = urlInfo.seo?.dol?.title ?? '';
  return (
    <>
      <SeoTags seo={seo} ogImageAlt={ogImageAlt} />
      {children ?? <PageTemplate pageProps={props} />}
      {/* google.schemaHtml — JSON-LD inject verbatim (doltech schemaScript) */}
      {seo.schemaHtml && <div hidden dangerouslySetInnerHTML={{ __html: seo.schemaHtml }} />}
    </>
  );
};

/** Breadcrumb theo route listing — `IELTS ${skill} Practice` (doltech capitalize). */
function breadcrumbFor(pageType: string): string | undefined {
  if (!isListingPageType(pageType)) return undefined;
  const skill = /READING|WRITING|SPEAKING|LISTENING/.exec(pageType)?.[0];
  return skill ? `IELTS ${skill.charAt(0)}${skill.slice(1).toLowerCase()} Practice` : 'Kiến thức IELTS';
}

export const getServerSideProps: GetServerSideProps<SlugPageProps> = async (context) => {
  // [[...slug]] optional catch-all: params.slug string[] | string | undefined
  const rawSlug = context.params?.slug;
  const parts: string[] = Array.isArray(rawSlug) ? rawSlug : rawSlug ? [rawSlug] : [];
  // doltech: normalize //, strip /page/N trong resolveRoute
  const rawPath = `/${parts.join('/')}`.replace(/([^:])\/{2,}/g, '$1/');
  const resolved = await resolveRoute(rawPath);

  if (resolved.kind === 'not-found') {
    context.res.statusCode = 404;
    return { notFound: true };
  }

  // SSR cache — published content serve CDN-cached (par doltech sitemap cache;
  // doltech page không set header riêng, wakii thêm cho landing tĩnh).
  context.res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');

  const fallbackTitle =
    resolved.kind === 'blog' ? (resolved.blog?.title ?? '') : (resolved.page?.title ?? 'Wakii Landing');

  const { pageIndex, ...rest } = resolved;
  const props: SlugPageProps = {
    ...rest,
    pageIndex,
    seo: buildSeoMeta(resolved.urlInfo, fallbackTitle, rawPath),
    slugPath: rawPath,
    breadcrumb: breadcrumbFor(resolved.pageType),
  };
  return { props };
};

export default function SlugPageDefault(props: SlugPageProps) {
  return <SlugPage {...props} />;
}
