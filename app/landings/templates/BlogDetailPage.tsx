// templates/BlogDetailPage.tsx — port khung detail doltech (BlogHeader +
// LandingBlogContentLayout: breadcrumb + title + meta tác giả/thời gian đọc +
// body composed sections; doltech detail = LandingBlogDetailSampleLayout /
// WritingSampleDetailTemplatePage — wakii dùng SectionBlocks renderer chung).
import Link from 'next/link';
import { SectionBlocks } from '../components/SectionBlocks';
import type { BlogDetail } from '../lib/models';

export interface BlogDetailPageProps {
  /** GET /v1/blogs/{slug} — detail có body sections + urlInfo SEO. */
  blog: BlogDetail;
}

export const BlogDetailPage = ({ blog }: BlogDetailPageProps) => {
  const timeToRead = blog.urlInfo.seo?.dol?.timeToRead;
  return (
    <article className="blog-detail" id="blog-detail">
      <div className="limit-container">
        <div className="breadcrumb">
          <Link href="/">Trang chủ</Link>
          <span className="breadcrumb-separator" aria-hidden="true">
            /
          </span>
          <Link href="/kien-thuc-ielts">Kiến thức IELTS</Link>
          <span className="breadcrumb-separator" aria-hidden="true">
            /
          </span>
          <span className="breadcrumb-current">{blog.title}</span>
        </div>

        <header className="blog-detail-header">
          {blog.category && <span className="blog-detail-category">{blog.category}</span>}
          <h1 className="blog-detail-title">{blog.title}</h1>
          <div className="blog-detail-meta">
            {blog.author && <span className="blog-detail-author">{blog.author}</span>}
            {blog.publishedAt && (
              <time className="blog-detail-published-at" dateTime={blog.publishedAt}>
                {new Date(blog.publishedAt).toLocaleDateString('vi-VN')}
              </time>
            )}
            {timeToRead && <span className="blog-detail-time-to-read">{timeToRead}</span>}
          </div>
          {blog.cover?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="blog-detail-cover" src={blog.cover.url} alt={blog.cover.alt ?? blog.title} />
          )}
        </header>

        {blog.summary && <p className="blog-detail-summary">{blog.summary}</p>}

        <SectionBlocks sections={blog.body} />
      </div>
    </article>
  );
};
