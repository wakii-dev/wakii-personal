// templates/BlogListingPage.tsx — port 2 lớp doltech:
//   1. Listing layout variant — PremadeLayout/LandingLayoutListing.tsx →
//      LandingLayoutSubListingV2.tsx (section-sub-header: SectionHeroV2 breadcrumb
//      + title + description; section-sub-content: LimitContainer margin 44/60).
//   2. Listing body — modules/blog-landing/BlogPracticeTestLanding.tsx →
//      landing-blog/ListingForLandingBlog.tsx (search header + list + pagination)
//      renderCard = BlogCard; pageData.blogData = envelope PageBlogDTO content-svc.
import Link from 'next/link';
import { BlogCard } from '../components/BlogCard';
import type { BlogPage, UrlInfo } from '../lib/models';

export interface BlogListingPageProps {
  /** Envelope GET /v1/blogs (doltech pageData.blogData). */
  blogData: BlogPage;
  /** Hero title/description — từ urlInfo.seo.dol (page) hoặc bảng listing route. */
  urlInfo: UrlInfo;
  /** Breadcrumb label — doltech: `IELTS ${skill} Practice`. */
  breadcrumb?: string;
  /** Path hiện tại (tạo link phân trang `/path/page/2`). */
  currentPageUrl?: string;
}

/** PaginationComponent doltech — link SEO-friendly `/path/page/N`. */
const Pagination = ({ blogData, currentPageUrl }: { blogData: BlogPage; currentPageUrl?: string }) => {
  const { totalPages, number } = blogData;
  if (totalPages <= 1) return null;
  const base = (currentPageUrl ?? '/').replace(/\/$/, '');
  const pages = Array.from({ length: totalPages }, (_, i) => i);
  return (
    <nav className="pagination" aria-label="Pagination">
      {pages.map((p) =>
        p === 0 ? (
          <Link key={p} href={base || '/'} className={`pagination-item${p === number ? ' active' : ''}`}>
            1
          </Link>
        ) : (
          <Link key={p} href={`${base}/page/${p + 1}`} className={`pagination-item${p === number ? ' active' : ''}`}>
            {p + 1}
          </Link>
        ),
      )}
    </nav>
  );
};

/** Port SectionHeroV2 (section-sub-header): breadcrumb + title + description. */
export const SectionHero = ({
  breadcrumb,
  title,
  description,
}: {
  breadcrumb?: string;
  title: string;
  description?: string;
}) => (
  <div className="section-hero">
    <div className="breadcrumb">
      <Link href="/">Trang chủ</Link>
      {breadcrumb && (
        <>
          <span className="breadcrumb-separator" aria-hidden="true">
            /
          </span>
          <span className="breadcrumb-current">{breadcrumb}</span>
        </>
      )}
    </div>
    <h1 className="section-hero-title">{title}</h1>
    {description && <p className="section-hero-description">{description}</p>}
  </div>
);

export const BlogListingPage = ({ blogData, urlInfo, breadcrumb, currentPageUrl }: BlogListingPageProps) => {
  const title = String(urlInfo.seo?.dol?.title ?? '');
  const description = urlInfo.seo?.dol?.description;

  return (
    <div className="landing-layout-listing" id="landing-blog-listing">
      <div className="section-sub-header">
        <div className="limit-container">
          <SectionHero breadcrumb={breadcrumb} title={title} description={description} />
        </div>
      </div>
      <div className="section-sub-content">
        <div className="limit-container section-sub-content-child">
          <div className="listing-for-landing-blog">
            <div className="search-header">
              <input type="search" placeholder="Nhập chủ đề hoặc từ khóa cần tìm" aria-label="Tìm kiếm bài viết" />
              <span className="icon-wrapper" aria-hidden="true">
                🔍
              </span>
            </div>
            {blogData.content.length > 0 ? (
              <div className="list">
                {blogData.content.map((item) => (
                  <BlogCard key={item.slug} data={item} />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <p>Không tìm thấy bài viết phù hợp.</p>
              </div>
            )}
            <Pagination blogData={blogData} currentPageUrl={currentPageUrl} />
          </div>
        </div>
      </div>
    </div>
  );
};
