// components/BlogCard.tsx — port cấu trúc doltech BlogCard
// (libs/modules .../blog-landing/components/BlogCard.tsx qua StructuralCard):
// horizontal card — image | (meta: createdAt + timeToRead, title, description).
// BlogCard doltech đọc BlogDTO fields (name/question/page/thumbnail); wakii map
// từ BlogListItem content-svc (title/summary/publishedAt/category).
import Link from 'next/link';
import type { BlogListItem } from '../lib/models';

/** MONTH_NAME_FORMAT doltech — "tháng M, YYYY". */
function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

export const BlogCard = ({ data }: { data: BlogListItem }) => {
  const metadata = [
    data.publishedAt ? { id: 'CREATED_AT', text: formatDate(data.publishedAt) } : null,
    data.category ? { id: 'CATEGORY', text: data.category } : null,
  ].filter(Boolean) as Array<{ id: string; text: string }>;

  return (
    <article className="blog-structural-card">
      <Link href={data.slug} className="card-image-link">
        {data.cover?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="card-image" src={data.cover.url} alt={data.cover.alt ?? data.title} />
        ) : (
          <span className="card-image card-image-placeholder" aria-hidden="true" />
        )}
      </Link>
      <div className="card-content">
        <div className="card-header">
          {metadata.length > 0 && (
            <div className="card-meta">
              {metadata.map((m) => (
                <span key={m.id} className="card-meta-item">
                  {m.text}
                </span>
              ))}
            </div>
          )}
          <h3 className="card-title">
            <Link href={data.slug}>{data.title}</Link>
          </h3>
        </div>
        {data.summary && <p className="card-description">{data.summary}</p>}
      </div>
    </article>
  );
};
