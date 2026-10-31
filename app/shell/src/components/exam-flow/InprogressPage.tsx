// InprogressPage — màn IN_PROGRESS (WEAVER port doltech InprogressTestPage):
// ảnh + "Tiếp tục làm bài" + tên part đang dở + thời gian còn lại (MM:SSs —
// formatTimer examModel) + nút tiếp tục căn giữa.
import { Button, Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { formatTimer } from '../exam/examModel';
import { ExamFlowStatePageLayout, FixedWidthContent } from './ExamFlowLayout';

export const INPROGRESS_IMAGE_URL =
  'https://dol-english-resource-dev.s3.ap-southeast-1.amazonaws.com/PUBLIC/MEDIA/continue_test_entrance_b1bff30d98.png';

export interface InprogressPageProps {
  /** Tên part đang làm dở — port getSkillEnumTextByKey(namePart). */
  skillLabel: string;
  /** Giây còn lại của part — port remainTime. */
  remainingSec: number;
  onContinue: () => void;
}

export function InprogressPage({ skillLabel, remainingSec, onContinue }: InprogressPageProps) {
  return (
    <ExamFlowStatePageLayout>
      <FixedWidthContent width={460}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ maxWidth: 460, textAlign: 'center', width: '100%' }}>
            <img src={INPROGRESS_IMAGE_URL} alt="expired-test" style={{ maxWidth: '100%' }} />
            <p
              style={{
                margin: '48px 0 16px',
                fontSize: 24,
                lineHeight: '32px',
                fontWeight: 600,
                color: colorsV2.black100,
              }}
            >
              Tiếp tục làm bài
            </p>
            <p style={{ margin: '0 0 32px', fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
              Bạn đã thoát ra giữa chừng trong lúc làm bài <b>{skillLabel}</b>. Bạn có muốn làm bài tiếp ?
            </p>
            <p
              style={{
                margin: '0 0 32px',
                fontSize: 14,
                lineHeight: '20px',
                color: colorsV2.black80,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Icon name="clock" size={18} style={{ color: colorsV2.black60 }} />
              Thời gian còn lại: {formatTimer(Math.max(remainingSec, 0))}
            </p>
            <span style={{ display: 'inline-block' }}>
              <Button type="primary" onClick={onContinue}>
                Tiếp tục làm bài
              </Button>
            </span>
          </div>
        </div>
      </FixedWidthContent>
    </ExamFlowStatePageLayout>
  );
}
