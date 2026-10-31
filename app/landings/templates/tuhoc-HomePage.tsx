// templates/tuhoc-HomePage.tsx — port IELTSLanding + HomePageComponent
// essentials: hero + kho đề (home-online-test-book) + luyện tập theo kỹ năng +
// tin tức (home-news) + học viên (getAcaStatisticByTemplateType numberDisplayUser 4).
import Link from 'next/link';
import {
  TUHOC_HOME_NEWS,
  TUHOC_ONLINE_TEST_BOOKS,
  TUHOC_SKILL_PRACTICES,
  TUHOC_HOME_STATISTICS,
} from '../lib/tuhoc-lib';

export interface TuhocHomePageProps {
  /** SectionHomeHero CMS html — giữ render qua dangerouslySetInnerHTML như doltech. */
  seoTitle: string;
  seoDescription: string;
}

export const TuhocHomePage = ({ seoTitle, seoDescription }: TuhocHomePageProps) => {
  return (
    <div id="tuhoc-home">
      <section className="tuhoc-hero" id="section-home-hero">
        <h1 dangerouslySetInnerHTML={{ __html: seoTitle }} />
        <p>{seoDescription}</p>
        <Link href="/tuhoc/static/full-test" className="hero-cta">
          Làm bài IELTS Online Test
        </Link>
      </section>

      <section className="tuhoc-section" id="section-online-test-books">
        <h2>Kho đề IELTS Online Test</h2>
        <p className="section-sub">
          Đề thi chuẩn giao diện thi máy, tổng hợp từ các nhà xuất bản uy tín như Cambridge, Oxford,
          Macmillan.
        </p>
        <div className="tuhoc-card-grid">
          {TUHOC_ONLINE_TEST_BOOKS.map((book) => (
            <div key={book.id} className="tuhoc-card">
              <h3 className="card-title">{book.name}</h3>
              <p className="card-meta">
                {book.noOfTests} đề · {book.testTakers.toLocaleString('vi-VN')} lượt thi
              </p>
              <p className="card-meta">{book.description}</p>
              <Link href={book.url} className="card-link">
                Vào phòng thi
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="tuhoc-section" id="section-skill-practices">
        <h2>Luyện tập theo kỹ năng</h2>
        <p className="section-sub">
          Không chỉ có Online Test, mỗi kỹ năng trong bài thi IELTS đều có nền tảng luyện tập riêng.
        </p>
        <div className="tuhoc-card-grid">
          {TUHOC_SKILL_PRACTICES.map((practice) => (
            <div key={practice.skill} className="tuhoc-card">
              <h3 className="card-title">{practice.title}</h3>
              <Link href={practice.url} className="card-link">
                Luyện ngay
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="tuhoc-section" id="section-home-news">
        <h2>Kiến thức IELTS mới nhất</h2>
        <div className="tuhoc-card-grid">
          {TUHOC_HOME_NEWS.map((news) => (
            <div key={news.title} className="tuhoc-card">
              <h3 className="card-title">{news.title}</h3>
              <p className="card-meta">
                {new Date(news.createdAt).toLocaleDateString('vi-VN')}
              </p>
              <Link href={news.url} className="card-link">
                Xem chi tiết
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="tuhoc-section" id="section-aca-statistics">
        <h2>Học viên đạt điểm mục tiêu</h2>
        <div className="tuhoc-card-grid">
          {TUHOC_HOME_STATISTICS.map((stat) => (
            <div key={stat.name} className="tuhoc-card">
              <h3 className="card-title">{stat.name}</h3>
              <p className="card-meta">Điểm mục tiêu: {stat.targetScore}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
