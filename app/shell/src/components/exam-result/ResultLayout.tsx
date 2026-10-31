// ResultLayout — khung màn kết quả (port doltech TestResultV2 layout +
// footer/practice bottom navigation):
//   * grid sidebar trái (#sidebar-left: điểm) + body (#body-container: câu +
//     giải thích), cả hai cuộn độc tục, padding-bottom chừa footer fixed;
//   * bottom navigation fixed (white100, viền trên shadow inset như doltech):
//     trái = info "Làm đúng X/Y" + audio replay (placeholder disabled — wakii
//     chưa có audio data), giữa = palette chip, phải = Trước/Tiếp.
// scrollAction port: click chip → scrollIntoView `question-result-{no}` center.
import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Icon } from '@wakii/ui-kit';
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import type { SkillSummary } from './model';
import { paletteStatusOf } from './model';
import { ResultPalette, type PaletteGroup } from './ResultPalette';
import { QuestionResultList, type QuestionResultEntry } from './QuestionResultList';
import { ResultScoreSidebar } from './ResultScoreSidebar';

/** Chiều cao thanh dưới — doltech BOTTOM_BAR_HEIGHT (125) + dư Scroll. */
const BOTTOM_BAR_HEIGHT = 125;

/** scrollAction doltech — scroll câu vào giữa viewport (jsdom: no-op guard). */
export function scrollAction(questionNo: number): void {
  setTimeout(() => {
    const el = document.getElementById(`question-result-${questionNo}`);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, 0);
}

export interface ResultLayoutProps {
  title: string;
  /** Dòng meta (thời gian nộp, mã nộp bài…) — header phải. */
  meta?: ReactNode;
  /** Nút về/extra header (Link về trang chủ…) — doltech header quit button. */
  headerExtra?: ReactNode;
  band: number | null;
  correctCount: number;
  totalCount: number;
  cefr?: string | null;
  skills?: SkillSummary[];
  entries: QuestionResultEntry[];
  /** Nhóm section cho palette sidebar (header Passage/Section — QuestionPalletes). */
  sectionGroups?: PaletteGroup[];
}

export function ResultLayout(props: ResultLayoutProps) {
  const { title, meta, headerExtra, band, correctCount, totalCount, cefr, skills, entries, sectionGroups } = props;
  const numbers = entries.map((e) => e.no);
  // Data đến async (fetch form) → initial state có thể bắt undefined; effective
  // no = currentNo nếu còn hợp lệ, else câu đầu (không cần effect re-sync).
  const [currentNo, setCurrentNo] = useState<number | undefined>(undefined);
  const effectiveNo = currentNo !== undefined && numbers.includes(currentNo) ? currentNo : numbers[0];

  const goTo = useCallback((no: number) => {
    setCurrentNo(no);
    scrollAction(no);
  }, []);

  const currentIndex = effectiveNo !== undefined ? numbers.indexOf(effectiveNo) : -1;
  const canPrev = currentIndex > 0;
  const canNext = currentIndex >= 0 && currentIndex < numbers.length - 1;
  // Footer bar = palette phẳng (đánh số liên tục); sidebar dùng nhóm section.
  const flatPaletteItems = (sectionGroups ?? []).flatMap((g) => g.items);
  const barGroups: PaletteGroup[] =
    flatPaletteItems.length > 0
      ? [{ items: flatPaletteItems }]
      : [{ items: entries.map((e) => ({ no: e.no, status: e.result ? paletteStatusOf(e.result) : 'wrong' })) }];

  return (
    <article className="exam-result" style={{ display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 20, lineHeight: '28px', fontWeight: 600, color: colorsV2.neutralPrimary }}>
          Kết quả — {title}
        </h1>
        {meta}
        {headerExtra ? <span style={{ marginLeft: 'auto' }}>{headerExtra}</span> : null}
      </header>

      {/* Grid 2 cột ≥1280 (doltech ReadingTestLayout custom-layout: sidebar-left
          280px | body) — 1 cột mobile. Footer fixed chừa padding-bottom. */}
      <div
        id="test-result-container"
        className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)]"
        style={{ paddingBottom: BOTTOM_BAR_HEIGHT + 24 }}
      >
        <div style={{ position: 'sticky', top: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <ResultScoreSidebar
            band={band}
            correctCount={correctCount}
            totalCount={totalCount}
            cefr={cefr}
            skills={skills}
          />
          {/* Palette sidebar — QuestionPalletes port: nhóm theo section với
              header Passage/Section, chip state correct/wrong/skipped/pending. */}
          {sectionGroups && sectionGroups.length > 0 ? (
            <ResultPalette variant="sidebar" currentNo={effectiveNo} onSelect={goTo} groups={sectionGroups} />
          ) : null}
        </div>
        <div id="body-container">
          <QuestionResultList entries={entries} />
        </div>
      </div>

      {/* bottom-navigation — footer/practice TestResultBottomReadingPracticeNavigationDesktop */}
      <footer
        className="bottom-navigation"
        role="navigation"
        aria-label="Điều hướng câu hỏi"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1,
          background: colorsV2.white100,
          boxShadow: shadows.innerTop,
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: 16,
          padding: '12px 24px',
        }}
      >
        {/* sectionLeft — TestResultPracticeTestBottomInfo + audio controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div>
            <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', fontWeight: 600, color: colorsV2.neutralPrimary }}>
              Practice
            </p>
            <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: colorsV2.neutralSecondary }}>
              Làm đúng {correctCount} / {totalCount}
            </p>
          </div>
          {/* Audio replay placeholder — wakii attempt payload chưa có audio
              (media-svc lands sau); giữ affordance disabled như spec footer. */}
          <Button
            size="small"
            disabled
            icon={<Icon name="info-circle" size={12} aria-hidden={true} />}
            title="Nghe lại bản audio — sẽ mở khi media-svc có dữ liệu"
          >
            Nghe lại
          </Button>
        </div>

        {/* middle — question bar */}
        <ResultPalette variant="bar" currentNo={effectiveNo} onSelect={goTo} groups={barGroups} />

        {/* sectionRight — TestResultButtonQuestionNavigation */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button
            size="small"
            disabled={!canPrev}
            icon={<Icon name="arrow-left" size={12} aria-hidden={true} />}
            onClick={() => canPrev && goTo(numbers[currentIndex - 1])}
          >
            Trước
          </Button>
          <Button
            size="small"
            disabled={!canNext}
            onClick={() => canNext && goTo(numbers[currentIndex + 1])}
          >
            Tiếp
            <Icon name="arrow-right" size={12} aria-hidden={true} />
          </Button>
        </div>
      </footer>
    </article>
  );
}
