// pages/tuhoc/static/[...testPath].tsx — CATCH-ALL thay cho ~52 file literal
// pages/static/** doltech (full-test/practice-test/toeic/sat/dictation/
// virtual-exam/my-*/search/test): resolve qua bảng TUHOC_STATIC_ROUTES
// (lib/tuhoc-lib.ts) → TuhocTestPlayerPage (template duy nhất). Tất cả route
// này là user-state/player — noindex,nofollow + không cache (parity doltech
// NextSeo noindex trên từng trang static).
import type { GetServerSideProps } from 'next';
import { TuhocLayout } from '../../../components/tuhoc-Layout';
import { SeoTags } from '../../../components/SeoTags';
import {
  resolveTuhocStaticPath,
  tuhocPlayerUrlInfo,
  type TuhocPlayerKind,
} from '../../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../../lib/seo';
import { TuhocTestPlayerPage } from '../../../templates/tuhoc-TestPlayerPage';

export interface TuhocStaticPageProps {
  kind: string;
  label: string;
  path: string;
  ids: string[];
  userState: boolean;
  relatedKinds: Array<{ label: string; href: string }>;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

/** Link chéo kind — sinh candidate sibling (thay thư mục kind bằng kind khác
 *  cùng id) và chỉ giữ candidate resolve được bởi bảng route. */
const KIND_DIR_LINKS: Record<string, string> = {
  'do-test': 'Vào bài thi',
  'start-test': 'Vào bài thi',
  'test-result': 'Điểm & Answer key',
  'test-result-v2': 'Điểm & Answer key',
  'view-result': 'Điểm & Answer key',
  'view-result-v2': 'Điểm & Answer key',
  'view-overall': 'Điểm & Answer key',
  complete: 'Điểm & Answer key',
  result: 'Điểm & Answer key',
  explanation: 'Giải thích và Hướng dẫn',
  history: 'Lịch sử làm bài',
  'history-v2': 'Lịch sử làm bài',
};

function relatedKindsFor(segments: string[]): Array<{ label: string; href: string }> {
  if (segments.length < 3) return [];
  const kindDir = segments[segments.length - 2];
  const base = segments.slice(0, segments.length - 2);
  const id = segments[segments.length - 1];
  const links: Array<{ label: string; href: string }> = [];
  for (const [dir, label] of Object.entries(KIND_DIR_LINKS)) {
    if (dir === kindDir) continue;
    const candidate = [...base, dir, id];
    if (!resolveTuhocStaticPath(candidate)) continue;
    links.push({ label, href: `/tuhoc/static/${candidate.join('/')}` });
    if (links.length >= 3) break;
  }
  return links;
}

export const getServerSideProps: GetServerSideProps<TuhocStaticPageProps> = async (context) => {
  const raw = context.params?.testPath;
  const segments: string[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const resolved = resolveTuhocStaticPath(segments);

  if (!resolved) {
    context.res.statusCode = 404;
    return { notFound: true };
  }

  // Trang user-state — không cache CDN (doltech mặc định private cho static/**).
  context.res.setHeader('Cache-Control', 'private, no-store');
  const urlInfo = tuhocPlayerUrlInfo(resolved.label, resolved.path);
  return {
    props: {
      kind: resolved.kind,
      label: resolved.label,
      path: resolved.path,
      ids: resolved.ids,
      userState: Boolean(resolved.userState),
      relatedKinds: relatedKindsFor(segments),
      seo: buildSeoMeta(urlInfo, `${resolved.label} | tuhoc.dolenglish.vn`, resolved.path),
      ogImageAlt: resolved.label,
    },
  };
};

export default function TuhocStaticCatchAll(props: TuhocStaticPageProps) {
  const route = {
    segments: props.path.replace('/tuhoc/static/', '').split('/'),
    kind: props.kind as TuhocPlayerKind,
    label: props.label,
    userState: props.userState,
  };
  return (
    <TuhocLayout pageType={props.kind}>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <TuhocTestPlayerPage
        route={route}
        path={props.path}
        ids={props.ids}
        relatedKinds={props.relatedKinds}
      />
    </TuhocLayout>
  );
}
