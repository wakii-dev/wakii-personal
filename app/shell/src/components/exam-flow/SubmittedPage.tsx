// SubmittedPage — màn SUBMITTED (WEAVER port doltech SubmittedTestPage):
// ảnh + "Chúc mừng bạn đã hoàn thành bài test {program} đầu vào!" + hướng dẫn
// nhận kết quả + 2 kênh liên hệ (m.me + hotline) giữ nguyên copy/link doltech.
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { ExamFlowStatePageLayout, FixedWidthContent } from './ExamFlowLayout';

export const SUBMITTED_IMAGE_URL =
  'https://dol-english-resource-dev.s3.ap-southeast-1.amazonaws.com/PUBLIC/MEDIA/finished_test_entrance_5ad67c59b6.png';

const MESSENGER_URL = 'https://m.me/dolenglish.ieltsdinhluc';
const HOTLINE_URL = 'tel:1800969639';
const HOTLINE_TEXT = '1800 96 96 39';

/** Link liên hệ — port TextLink medium (doltech icon messenger/phone → icon
 * link chung của ui-kit vì bộ Icon chưa có 2 icon đó). */
function ContactLink({ href, text }: { href: string; text: string }) {
  return (
    <a
      href={href}
      rel="nofollow noreferrer"
      target="_blank"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 16,
        lineHeight: '24px',
        fontWeight: 500,
        color: colorsV2.primary100,
        textDecoration: 'none',
      }}
    >
      <Icon name="external-link" size={16} style={{ color: colorsV2.primary100 }} />
      {text}
    </a>
  );
}

export interface SubmittedPageProps {
  /** Tên chương trình — doltech `program` (entranceTest.program). */
  program?: string;
}

export function SubmittedPage({ program }: SubmittedPageProps) {
  return (
    <ExamFlowStatePageLayout>
      <FixedWidthContent width={460}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
          <div style={{ maxWidth: 460, textAlign: 'center', display: 'grid', justifyItems: 'center' }}>
            <img src={SUBMITTED_IMAGE_URL} alt="" style={{ maxWidth: '100%' }} />
            <p
              style={{
                margin: '48px 0 16px',
                fontSize: 24,
                lineHeight: '32px',
                fontWeight: 700,
                color: colorsV2.black100,
              }}
            >
              Chúc mừng bạn đã hoàn thành bài test {program} đầu vào!
            </p>
            <p style={{ margin: '0 0 8px', fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
              Kết quả sẽ được tư vấn viên gửi đến cho bạn trong khoảng 1-2 ngày. Nếu có thêm bất kỳ thắc
              mắc nào, bạn hãy liên hệ với DOL qua các kênh sau:
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              <ContactLink href={MESSENGER_URL} text="m.me/dolenglish.ieltsdinhluc" />
              <ContactLink href={HOTLINE_URL} text={HOTLINE_TEXT} />
            </div>
          </div>
        </div>
      </FixedWidthContent>
    </ExamFlowStatePageLayout>
  );
}
