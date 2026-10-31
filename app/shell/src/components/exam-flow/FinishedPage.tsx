// FinishedPage — màn FINISH (WEAVER port doltech FinishedTestPage): ảnh +
// "Bạn đã hoàn thành bài test !!!" + dòng trạng thái đang chấm. Ở wakii đây là
// attempt pending/partial (đã nộp, chờ chấm — analog "đang chấm và sớm gửi lại").
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { ExamFlowStatePageLayout, FixedWidthContent } from './ExamFlowLayout';

/** Ảnh minh hoạ — giữ nguyên asset CDN doltech (s3ToCDN bỏ qua, dùng URL gốc). */
export const FINISHED_IMAGE_URL =
  'https://dol-english-resource-dev.s3.ap-southeast-1.amazonaws.com/PUBLIC/MEDIA/finished_test_entrance_5ad67c59b6.png';

export function FinishedPage() {
  return (
    <ExamFlowStatePageLayout>
      <FixedWidthContent width={460}>
        <div style={{ textAlign: 'center' }}>
          <img src={FINISHED_IMAGE_URL} alt="" style={{ maxWidth: '100%' }} />
          <p
            style={{
              margin: '24px 0 0',
              fontSize: 24,
              lineHeight: '32px',
              fontWeight: 700,
              color: colorsV2.black100,
            }}
          >
            Bạn đã hoàn thành bài test !!!
          </p>
          <p style={{ margin: '12px 0 0', fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
            Bài thi đang được chấm và sớm gửi lại kết quả cho bạn
          </p>
        </div>
      </FixedWidthContent>
    </ExamFlowStatePageLayout>
  );
}
