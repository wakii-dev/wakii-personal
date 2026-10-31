// LoadingMarkingModal — port doltech
// libs/ui/.../virtual-exam/ui/waiting-for-ai-marking/AIVirtualExamModalLoadingMarking
// (mirror thêm ModalLoadingMarking của domain ai-mock-test): overlay full màn,
// illustration magic (wakii: Spinner large + Icon 'star' — ui-kit chưa có
// IllustrationMagic), tiêu đề "Đang chấm bài..." + copy doltech nguyên văn + nút
// primary "Làm tiếp bài khác". Poll interval do ResultPollPage (react-query
// refetchInterval) — component thuần presentational.
import { Button, Modal, Spinner } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

const css = `
.wkq-amt-loading-marking {
  display: grid;
  justify-items: center;
  gap: 24px;
  text-align: center;
  padding: 32px 16px;
}
.wkq-amt-loading-marking__title {
  margin: 0 0 16px;
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  color: ${colorsV2.gray180};
}
.wkq-amt-loading-marking__body {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.gray140};
}
`;

interface LoadingMarkingModalProps {
  /** Làm gì khi user chọn làm bài khác (doltech onBackToMarking). */
  onViewOtherTest?: () => void;
}

export function LoadingMarkingModal({ onViewOtherTest }: LoadingMarkingModalProps) {
  return (
    <>
      <style>{css}</style>
      <Modal open title="Đang chấm bài" footer={null} onCancel={onViewOtherTest}>
        <div className="wkq-amt-loading-marking" role="status" aria-live="polite">
          <Spinner label="Đang chấm bài bằng AI" size="large" />
          <div>
            <p className="wkq-amt-loading-marking__title">Đang chấm bài...</p>
            <p className="wkq-amt-loading-marking__body">
              Hệ thống đang chấm điểm bài làm của bạn. Trong lúc chờ kết quả, bạn có thể tiếp tục
              làm bài khác nhé!
            </p>
          </div>
          <Button type="primary" onClick={onViewOtherTest}>
            Làm tiếp bài khác
          </Button>
        </div>
      </Modal>
    </>
  );
}
