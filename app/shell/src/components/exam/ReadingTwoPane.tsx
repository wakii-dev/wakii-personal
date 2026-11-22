// ReadingTwoPane — layout 2 ô passage|câu hỏi với divider kéo được (WEAVER port
// doltech ReadingTestSubmission + ReadingTestLayout + ScreenDragDivider):
//  - grid từ 768px: `minmax(375px, W) 5px minmax(375px, 1fr)` — W do drag;
//    dưới 768px xếp dọc (doltech mobile layout riêng, đây giữ stacked đơn giản).
//  - #sidebar-left: bg neutral5 (doltech W2B1) + shadow 4px + padding 20, scroll.
//  - divider: 2 line 1px + indicator 5px radius 8 (rows 1fr/40px/1fr, gap 6),
//    cursor col-resize; drag = mousedown/touchstart → mousemove/touchmove trên
//    document; content max 1780px → trừ offset (innerWidth-1780)/2 khi >1780.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

const MIN_PANE_PX = 375; // doltech minmax(375px, …)
const MAX_CONTENT_PX = 1780; // doltech fromScreen(1681) max-width 1780

/** ScreenDragDivider port — giữ đúng cấu trúc 3 hàng của doltech. */
function ScreenDragDivider({ startResizing }: { startResizing: () => void }) {
  const line: React.CSSProperties = {
    width: 1,
    justifySelf: 'center',
    backgroundColor: colorsV2.neutral40,
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Kéo để đổi kích thước ô đọc"
      onMouseDown={startResizing}
      onTouchStart={(e) => {
        e.preventDefault();
        startResizing();
      }}
      style={{ display: 'none' }}
      className="wkq-exam-divider"
    >
      <div style={line} />
      <div
        style={{
          width: 5,
          borderRadius: 8,
          justifySelf: 'center',
          backgroundColor: colorsV2.neutral40,
        }}
      />
      <div style={line} />
    </div>
  );
}

export interface ReadingTwoPaneProps {
  /** Ô trái — passage. */
  passage: ReactNode;
  /** Ô phải — câu hỏi hiện tại. */
  children: ReactNode;
}

export function ReadingTwoPane({ passage, children }: ReadingTwoPaneProps) {
  const [leftWidth, setLeftWidth] = useState(0); // 0 = auto (1fr)
  const isResizing = useRef(false);

  const resize = useCallback((clientX: number) => {
    if (!clientX) return;
    if (typeof window !== 'undefined' && window.innerWidth > MAX_CONTENT_PX) {
      const offset = (window.innerWidth - MAX_CONTENT_PX) / 2;
      setLeftWidth(Math.max(clientX - offset, MIN_PANE_PX));
      return;
    }
    setLeftWidth(Math.max(clientX, MIN_PANE_PX));
  }, []);

  const stopResizing = useCallback(() => {
    isResizing.current = false;
    document.body.style.userSelect = 'auto';
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', stopResizing);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', stopResizing);
  }, [onMouseMove, onTouchMove]);

  function onMouseMove(e: MouseEvent) {
    if (isResizing.current) resize(e.clientX);
  }
  function onTouchMove(e: TouchEvent) {
    if (isResizing.current) resize(e.touches[0]?.clientX ?? 0);
  }

  const startResizing = useCallback(() => {
    isResizing.current = true;
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', stopResizing);
    document.addEventListener('touchmove', onTouchMove);
    document.addEventListener('touchend', stopResizing);
  }, [onMouseMove, onTouchMove, stopResizing]);

  useEffect(() => {
    return () => {
      // unmount giữa lúc drag — trả userSelect (listener tự dọn qua mouseup;
      // unmount giữa drag là edge hiếm, input của user không bị khoá dài).
      document.body.style.userSelect = 'auto';
    };
  }, []);

  const leftColumn = leftWidth > 0 ? `minmax(${MIN_PANE_PX}px, ${leftWidth}px)` : `minmax(${MIN_PANE_PX}px, 1fr)`;

  return (
    <section
      className="wkq-exam-two-pane"
      style={{ height: '100%', backgroundColor: colorsV2.white100 }}
    >
      <style>{`
        .wkq-exam-two-pane { display: grid; grid-template-columns: 1fr; margin: 0 auto; height: 100%; max-width: 100%; }
        .wkq-exam-two-pane > .wkq-exam-sidebar-left {
          overflow-y: auto; padding: 20px; box-sizing: border-box;
          background-color: ${colorsV2.neutral5};
          box-shadow: 4px 4px 4px ${colorsV2.blackShadow4};
        }
        .wkq-exam-two-pane > .wkq-exam-divider {
          display: none; width: 100%; cursor: col-resize; touch-action: none;
          grid-template-rows: minmax(0, 1fr) 40px minmax(0, 1fr); gap: 6px;
        }
        .wkq-exam-two-pane > .wkq-exam-body { overflow: auto; }
        @media (min-width: 768px) {
          .wkq-exam-two-pane {
            grid-template-columns: ${leftColumn} 5px minmax(${MIN_PANE_PX}px, 1fr);
          }
          .wkq-exam-two-pane > .wkq-exam-divider { display: grid; }
        }
        @media (min-width: 1681px) {
          .wkq-exam-two-pane { max-width: ${MAX_CONTENT_PX}px; }
        }
      `}</style>
      <div id="sidebar-left" className="wkq-exam-sidebar-left">
        {passage}
      </div>
      <ScreenDragDivider startResizing={startResizing} />
      <div id="body-container" className="wkq-exam-body">
        {children}
      </div>
    </section>
  );
}
