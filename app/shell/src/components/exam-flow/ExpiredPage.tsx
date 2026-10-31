// ExpiredPage — màn EXPIRED (WEAVER port doltech ExpiredTestPage): ảnh + "Bài
// test đã hết hạn" + giờ hết hạn (doltech formatDate DATE_TIME_FORMAT_4 =
// 'HH:mm:ss DD MMM, yyyy' — wakii dùng Intl 'vi-VN' month short).
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { ExamFlowStatePageLayout, FixedWidthContent } from './ExamFlowLayout';

export const EXPIRED_IMAGE_URL =
  'https://dol-english-resource-dev.s3.ap-southeast-1.amazonaws.com/PUBLIC/MEDIA/closed_test_entrance_d375677a52.png';

/** Format 'HH:mm:ss DD MMM, yyyy' (DATE_TIME_FORMAT_4 doltech) — lỗi parse →
 * trả nguyên chuỗi vào. */
export function formatExpiredDate(expiredDate: string | null | undefined): string {
  if (!expiredDate) return '';
  const date = new Date(expiredDate);
  if (Number.isNaN(date.getTime())) return expiredDate;
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export interface ExpiredPageProps {
  expiredDate?: string | null;
}

export function ExpiredPage({ expiredDate }: ExpiredPageProps) {
  return (
    <ExamFlowStatePageLayout>
      <FixedWidthContent width={500}>
        <div style={{ display: 'grid', justifyItems: 'center' }}>
          <div style={{ maxWidth: 500, textAlign: 'center' }}>
            <img src={EXPIRED_IMAGE_URL} alt="" style={{ maxWidth: '100%' }} />
            <p
              style={{
                margin: '48px 0 16px',
                fontSize: 24,
                lineHeight: '32px',
                fontWeight: 600,
                color: colorsV2.black100,
              }}
            >
              Bài test đã hết hạn
            </p>
            <p style={{ margin: 0, fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
              Rất tiếc! Bài test này đã hết hạn vào lúc <b>{formatExpiredDate(expiredDate)}</b>. Bạn hãy
              liên hệ tư vấn viên của bạn để được gia hạn bài test nhé!
            </p>
          </div>
        </div>
      </FixedWidthContent>
    </ExamFlowStatePageLayout>
  );
}
