// pages/dolacademy/static/[...testPath].tsx — CATCH-ALL thay cho toàn bộ cây
// pages/static/** dolacademy ("112 trang lõi": k12 + g12 × 11 môn × 4 kind +
// k10 + hsa full/practice-single/practice + my-*/search/test — doltech copy
// cùng 1 page cho từng môn chỉ khác K12OtherCoursesEnum +
// k12LandingRoutingUrls): resolve qua bảng DOLACADEMY_STATIC_ROUTES
// (lib/dolacademy-lib.ts) → DolacademyK12ExamPage (template duy nhất). Mọi
// route là player/user-state — noindex,nofollow + không cache (parity doltech
// `NextSeo noindex nofollow` trên từng trang static, ví dụ k12/math/test-result).
import type { GetServerSideProps } from 'next';
import { DolacademyLayout } from '../../../components/dolacademy-Layout';
import { SeoTags } from '../../../components/SeoTags';
import {
  DOLACADEMY_KIND_LABEL,
  resolveDolacademyStaticPath,
  dolacademyPlayerUrlInfo,
  type DolacademyKind,
  type K12SubjectId,
} from '../../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../../lib/seo';
import { DolacademyK12ExamPage } from '../../../templates/dolacademy-K12ExamPage';

export interface DolacademyStaticPageProps {
  kind: string;
  grade: string;
  /** Slug môn (k12/g12) — DolacademyK12ExamPage map sang tên hiển thị. */
  subject?: string;
  path: string;
  ids: string[];
  userState: boolean;
  relatedKinds: Array<{ label: string; href: string }>;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

/** Link chéo kind (navbar doltech: Điểm & Answer key / Giải thích và Hướng dẫn /
 *  Lịch sử làm bài / Đề thi & Đáp án) — chỉ giữ candidate resolve được. */
function relatedKindsFor(segments: string[]): Array<{ label: string; href: string }> {
  if (segments.length < 3) return [];
  // hsa/practice có 2 id ([examTestId]/[id]) — kind dir ở vị trí len-3.
  const isHsaPractice = segments[0] === 'hsa' && segments[1] === 'practice';
  const kindIndex = isHsaPractice ? segments.length - 3 : segments.length - 2;
  const kindDir = segments[kindIndex];
  const base = segments.slice(0, kindIndex);
  const idTail = segments.slice(kindIndex + 1);
  const links: Array<{ label: string; href: string }> = [];
  for (const [dir, labelKey] of Object.entries(DOLACADEMY_KIND_LABEL)) {
    if (dir === kindDir) continue;
    const candidate = [...base, dir, ...idTail];
    if (!resolveDolacademyStaticPath(candidate)) continue;
    links.push({ label: labelKey, href: `/dolacademy/static/${candidate.join('/')}` });
    if (links.length >= 3) break;
  }
  return links;
}

export const getServerSideProps: GetServerSideProps<DolacademyStaticPageProps> = async (context) => {
  const raw = context.params?.testPath;
  const segments: string[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const resolved = resolveDolacademyStaticPath(segments);

  if (!resolved) {
    context.res.statusCode = 404;
    return { notFound: true };
  }

  // Trang player/user-state — không cache CDN.
  context.res.setHeader('Cache-Control', 'private, no-store');
  const label = DOLACADEMY_KIND_LABEL[resolved.kind];
  const urlInfo = dolacademyPlayerUrlInfo(label, resolved.path);
  return {
    props: {
      kind: resolved.kind,
      grade: resolved.grade,
      subject: resolved.subject,
      path: resolved.path,
      ids: resolved.ids,
      userState: Boolean(resolved.userState),
      relatedKinds: relatedKindsFor(segments),
      seo: buildSeoMeta(urlInfo, `${label} | dolacademy.vn`, resolved.path),
      ogImageAlt: label,
    },
  };
};

export default function DolacademyStaticCatchAll(props: DolacademyStaticPageProps) {
  return (
    <DolacademyLayout pageType={props.kind}>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DolacademyK12ExamPage
        kind={props.kind as DolacademyKind}
        grade={props.grade as 'k12' | 'g12' | 'k10' | 'hsa'}
        subject={props.subject as K12SubjectId | undefined}
        path={props.path}
        ids={props.ids}
        relatedKinds={props.relatedKinds}
      />
    </DolacademyLayout>
  );
}
