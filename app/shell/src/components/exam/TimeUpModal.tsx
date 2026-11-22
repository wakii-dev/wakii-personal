// TimeUpModal — hết giờ (WEAVER port 1:1 doltech TimeUpModal.tsx):
//  - icon tròn 72px bg gray10, alarm vàng 36px (doltech IconAlertsAlarm/yellow100)
//  - title "Time's up", desc "We will redirect you to home page"
//  - countdown đỏ (red100) "in Ns seconds" — 15s, update 500ms
//  - delay 1s TRƯỚC khi bắt đầu đếm (better ux — doltech DELAY_TIME_COUNTDOWN)
//  - hết 15s → onTimeout (runner auto-submit + flip sang scoring view)
//  - closable=false, không footer — học sinh không thoát được.
import { Icon, Modal } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useEffect, useRef, useState } from 'react';

export const TIME_UP_COUNTDOWN_MS = 15_000; // doltech TIME_COUNTDOWN
const DELAY_BEFORE_COUNTDOWN_MS = 1_000; // doltech DELAY_TIME_COUNTDOWN
const COUNTDOWN_UPDATE_MS = 500; // doltech COUNTDOWN_UPDATE_INTERVAL

export interface TimeUpModalProps {
  open: boolean;
  /** Hết 15s — auto-submit (không thể huỷ). */
  onTimeout: () => void;
}

export function TimeUpModal({ open, onTimeout }: TimeUpModalProps) {
  const [remainingMs, setRemainingMs] = useState(TIME_UP_COUNTDOWN_MS);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    if (!open) return;
    setRemainingMs(TIME_UP_COUNTDOWN_MS);
    let deadline = 0;
    let intervalId = 0;
    // delay 1s trước khi đếm (doltech: better ux)
    const delayId = window.setTimeout(() => {
      deadline = Date.now() + TIME_UP_COUNTDOWN_MS;
      intervalId = window.setInterval(() => {
        const next = Math.max(deadline - Date.now(), 0);
        setRemainingMs(next);
        if (next <= 0) {
          window.clearInterval(intervalId);
          onTimeoutRef.current();
        }
      }, COUNTDOWN_UPDATE_MS);
    }, DELAY_BEFORE_COUNTDOWN_MS);
    return () => {
      window.clearTimeout(delayId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [open]);

  if (!open) return null;
  const seconds = Math.ceil(remainingMs / 1000);

  return (
    // closable=false port: ui-kit Modal luôn có nút × — ẩn qua slot class
    // 'hidden' (onCancel undefined nên click cũng không làm gì, đây chỉ visual).
    <Modal
      open={open}
      title="Time's up"
      footer={null}
      onCancel={undefined}
      classNames={{ closeButton: 'hidden' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <span
          style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            backgroundColor: colorsV2.gray10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
          }}
          aria-hidden="true"
        >
          <Icon name="bell" size={36} style={{ color: colorsV2.yellow100 }} />
        </span>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colorsV2.black100 }}>
          We will redirect you to home page{' '}
          <span
            role="timer"
            aria-label={`Tự động nộp sau ${seconds} giây`}
            style={{ color: colorsV2.red100, fontVariantNumeric: 'tabular-nums' }}
          >
            in {seconds} seconds
          </span>
        </p>
      </div>
    </Modal>
  );
}
