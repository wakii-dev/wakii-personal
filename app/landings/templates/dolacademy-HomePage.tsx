// templates/dolacademy-HomePage.tsx — port K12AllSubjectsLanding +
// HSALanding/HSAAllSchoolsLanding essentials: hero + lưới 11 môn (K12/G12) +
// khối HSA 3 trường + k10 + tin tức (home-news mapping shape).
import Link from 'next/link';
import {
  DOLACADEMY_HOME_NEWS,
  DOLACADEMY_HSA_SCHOOLS,
  DOLACADEMY_SUBJECT_CARDS,
} from '../lib/dolacademy-lib';

export interface DolacademyHomePageProps {
  /** SectionHomeHero CMS html — giữ render qua dangerouslySetInnerHTML như doltech. */
  seoTitle: string;
  seoDescription: string;
}

export const DolacademyHomePage = ({ seoTitle, seoDescription }: DolacademyHomePageProps) => {
  return (
    <div id="dolacademy-home">
      <section className="dolacademy-hero" id="section-home-hero">
        <h1 dangerouslySetInnerHTML={{ __html: seoTitle }} />
        <p>{seoDescription}</p>
        <Link href="/dolacademy/static/k12/math/do-test/demo" className="hero-cta">
          Vào phòng thi ngay
        </Link>
      </section>

      <section className="dolacademy-section" id="k12-g12">
        <h2>Đề thi K12 - G12 theo môn</h2>
        <p className="section-sub">
          Kho đề 11 môn THPT kèm answer key, giải thích chi tiết và lịch sử làm bài được lưu lại.
        </p>
        <div className="dolacademy-card-grid">
          {DOLACADEMY_SUBJECT_CARDS.map((subject) => (
            <div key={subject.slug} className="dolacademy-card">
              <h3 className="card-title">{subject.label}</h3>
              <p className="card-meta">{subject.noOfTests} đề</p>
              <Link href={`/dolacademy/static/k12/${subject.slug}/do-test/demo`} className="card-link">
                Vào phòng thi
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="dolacademy-section" id="hsa">
        <h2>Thi đánh giá năng lực HSA</h2>
        <p className="section-sub">
          Luyện đề theo mẫu của 3 trường: ĐH Bách Khoa Hà Nội, ĐHQG TP.HCM và ĐHQG Hà Nội.
        </p>
        <div className="dolacademy-card-grid">
          {DOLACADEMY_HSA_SCHOOLS.map((school) => (
            <div key={school.key} className="dolacademy-card">
              <h3 className="card-title">{school.label}</h3>
              <p className="card-meta">Full test + luyện tập theo phần</p>
              <Link href={school.url} className="card-link">
                Xem đề
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="dolacademy-section" id="k10">
        <h2>Thi lớp 10</h2>
        <div className="dolacademy-card-grid">
          <div className="dolacademy-card">
            <h3 className="card-title">Đề thi lớp 10</h3>
            <p className="card-meta">Luyện đề chuyển cấp kèm đáp án</p>
            <Link href="/dolacademy/static/k10/do-test/demo" className="card-link">
              Vào phòng thi
            </Link>
          </div>
        </div>
      </section>

      <section className="dolacademy-section" id="section-home-news">
        <h2>Kiến thức luyện thi mới nhất</h2>
        <div className="dolacademy-card-grid">
          {DOLACADEMY_HOME_NEWS.map((news) => (
            <div key={news.title} className="dolacademy-card">
              <h3 className="card-title">{news.title}</h3>
              <p className="card-meta">{new Date(news.createdAt).toLocaleDateString('vi-VN')}</p>
              <Link href={news.url} className="card-link">
                Xem chi tiết
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
