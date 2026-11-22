// ContinueModal — resume/làm mới (WEAVER port 1:1 doltech
// ContinueOrStartoverModal.tsx):
//  - resume (có draft): title "Tiếp tục làm bài", content "Bạn còn <b>X câu</b>
//    trong vòng <b>Y phút</b>. Bạn có thể chọn làm tiếp.", nút outline
//    "Làm lại từ đầu" + primary "Làm tiếp" (doltech: Làm tiếp; thêm start-over
//    vì draft wakii lưu client-side).
//  - start (chưa có draft): title "Bắt đầu", content "Bấm vào start khi bạn đã
//    sẵn sàng", nút primary "Start" — verbatim doltech.
//  - Không dismiss được (canClickThrough=false) — phải chọn 1 nút.
import { Button, Modal } from '@wakii/ui-kit';

export interface ContinueModalProps {
  open: boolean;
  /** resume = có bản nháp dở · start = lần đầu. */
  mode: 'resume' | 'start';
  /** Số câu còn thiếu (resume). */
  remainingQuestions?: number;
  /** Số phút còn lại (resume; undefined → doltech bản không-thời-gian). */
  remainingMinutes?: number;
  loading?: boolean;
  onContinue: () => void;
  onStartOver?: () => void;
}

export function ContinueModal({
  open,
  mode,
  remainingQuestions = 0,
  remainingMinutes,
  loading = false,
  onContinue,
  onStartOver,
}: ContinueModalProps) {
  const content =
    mode === 'resume' ? (
      <p style={{ margin: 0 }}>
        {remainingMinutes !== undefined ? (
          <>
            Bạn còn <b>{remainingQuestions} câu</b> trong vòng <b>{remainingMinutes} phút</b>. Bạn có
            thể chọn làm tiếp.
          </>
        ) : (
          <>
            Bạn còn <b>{remainingQuestions} câu</b>. Bạn có thể chọn làm tiếp.
          </>
        )}
      </p>
    ) : (
      <p style={{ margin: 0 }}>Bấm vào start khi bạn đã sẵn sàng</p>
    );

  return (
    <Modal
      open={open}
      title={mode === 'resume' ? 'Tiếp tục làm bài' : 'Bắt đầu'}
      onCancel={undefined}
      footer={
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          {mode === 'resume' && onStartOver && (
            <Button type="default" disabled={loading} onClick={onStartOver}>
              Làm lại từ đầu
            </Button>
          )}
          <Button type="primary" loading={loading} onClick={onContinue}>
            {mode === 'resume' ? 'Làm tiếp' : 'Start'}
          </Button>
        </div>
      }
    >
      {content}
    </Modal>
  );
}
