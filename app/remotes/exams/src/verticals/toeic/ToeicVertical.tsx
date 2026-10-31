// ─────────────────────────────────────────────────────────────────────────────
// HOI-7 — ToeicVertical: TOEIC full-test grid runner (Part 1–7), port
// doltech `do-toeic-entrance-test/question-pages`:
//
//  LISTENING (Parts 1–4, audio-driven — ToeicListeningFullTestPage):
//   một cột max-width 720 (doltech CONTENT_MAX_WIDTH) + audio placeholder
//   (footer NavbarBotTOEICFullTestListening: player ListeningAudioProgressBar
//   — bar 2px gray20 / fill primary100 / time-tag pill) + lưới part 1–4.
//
//  READING (Parts 5–7 — ToeicReadingFullTestPage + SectionTOEICReading
//  QuestionList): P5 một cột (`one-side`), P6/P7 two-pane `45%|55%` — wakii
//  dùng drag-divider pattern của app/shell ReadingTwoPane.tsx (port: grid
//  `minmax(375px, W) 5px minmax(375px, 1fr)` từ 768px, dưới 768px xếp dọc).
//
//  Thanh guide đỏ (QuestionGroupWithoutGuideline): bg primary100, radius 8,
//  title Bold 16/24 white100 + guide Regular 14/20 white80.
//  Render câu hỏi reuse QuestionRenderer của @wakii/fe-shared/question.
//  Màu 100% từ colorsV2 (dol-theme) — không hardcoded color.
// ─────────────────────────────────────────────────────────────────────────────
import { QuestionRenderer } from '@wakii/fe-shared/question/renderers';
import type { AnyQuestion } from '@wakii/fe-shared/question';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { ToeicPartGrid } from './ToeicPartGrid';
import {
  TOEIC_LISTENING_PARTS,
  TOEIC_READING_PARTS,
  TOEIC_TOTAL_QUESTIONS,
  partOfQuestion,
  questionRangeText,
  type ToeicSkill,
} from './parts-model';

const LISTENING_MAX_WIDTH = 720; // doltech CONTENT_MAX_WIDTH (fromScreen 769)
const MIN_PANE_PX = 375; // ReadingTwoPane — doltech minmax(375px, …)
const MAX_CONTENT_PX = 1780; // ReadingTwoPane — doltech fromScreen(1681) 1780

export interface ToeicVerticalProps {
  /**
   * Câu hỏi theo thứ tự chuẩn TOEIC: index 0 = câu 1 … index 199 = câu 200
   * (full test host cấp đủ 200; thiếu câu nào thì ô đó render placeholder).
   */
  questions: readonly AnyQuestion[];
  /** Đáp án renderer-shape keyed by uuid (controlled). */
  answers?: Readonly<Record<string, unknown>>;
  /** Bắt sự kiện đổi đáp án (uuid, value). */
  onAnswerChange?: (uuid: string, value: unknown) => void;
  /** Câu hiện tại (1-based) — controlled; mặc định internal state = câu 1. */
  currentNo?: number;
  /** Bắt sự kiện chọn câu (chip grid / tab skill). */
  onSelectQuestion?: (no: number) => void;
  /** Host cấp audio player thật — thay placeholder (Listening audio-driven). */
  audioSlot?: ReactNode;
  /** Tiến độ audio 0..1 cho placeholder (doltech `percentage`). */
  audioProgress?: number;
  /** Nhãn thời gian hiện tại cho placeholder (doltech `currentTime` → MM:SS). */
  audioTimeLabel?: string;
  /** Host cấp panel bài đọc — thay placeholder (Reading passage pane). */
  passageSlot?: ReactNode;
}

/** Answer có nội dung hay chưa (đếm `Đã làm`) — shape renderer chung. */
function hasAnswerValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

// ── Reading two-pane (port app/shell ReadingTwoPane — drag divider) ─────────

function ReadingDragDivider({ startResizing }: { startResizing: () => void }) {
  const line: CSSProperties = {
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
      className="wkq-toeic-2pane-divider"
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

// ── Component chính ──────────────────────────────────────────────────────────

export function ToeicVertical(props: ToeicVerticalProps) {
  const {
    questions,
    answers,
    onAnswerChange,
    currentNo,
    onSelectQuestion,
    audioSlot,
    audioProgress = 0,
    audioTimeLabel = '00:00',
    passageSlot,
  } = props;

  const [internalNo, setInternalNo] = useState(1);
  const activeNo = currentNo ?? internalNo;

  const select = useCallback(
    (no: number) => {
      setInternalNo(no);
      onSelectQuestion?.(no);
    },
    [onSelectQuestion],
  );

  const part = partOfQuestion(activeNo);
  const skill: ToeicSkill = part.skill;
  const question = questions[activeNo - 1];

  const answered = useMemo(() => {
    const set = new Set<number>();
    questions.forEach((q, i) => {
      if (hasAnswerValue(answers?.[q.uuid])) set.add(i + 1);
    });
    return set;
  }, [questions, answers]);

  // ── Drag divider state (port ReadingTwoPane) ──────────────────────────────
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

  function onMouseMove(e: MouseEvent) {
    if (isResizing.current) resize(e.clientX);
  }
  function onTouchMove(e: TouchEvent) {
    if (isResizing.current) resize(e.touches[0]?.clientX ?? 0);
  }
  const stopResizing = useCallback(() => {
    isResizing.current = false;
    document.body.style.userSelect = 'auto';
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', stopResizing);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', stopResizing);
  }, [onMouseMove, onTouchMove]);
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
      document.body.style.userSelect = 'auto';
    };
  }, []);

  const leftColumn =
    leftWidth > 0 ? `minmax(${MIN_PANE_PX}px, ${leftWidth}px)` : `minmax(${MIN_PANE_PX}px, 1fr)`;

  // ── Các mảnh dùng chung ────────────────────────────────────────────────────

  /** Thanh guide đỏ — port QuestionGroupWithoutGuideline (doltech). */
  const guideBar = (
    <div className="wkq-toeic-guide">
      <span className="wkq-toeic-guide__title">Question {questionRangeText(part)}</span>
      <span className="wkq-toeic-guide__text">{part.directive ?? part.testName}</span>
    </div>
  );

  /** Câu hiện tại qua QuestionRenderer (shared renderers của wakii). */
  const questionCard = question ? (
    <div className="wkq-toeic-question">
      <QuestionRenderer
        question={question}
        value={answers?.[question.uuid]}
        onChange={(value) => onAnswerChange?.(question.uuid, value)}
      />
    </div>
  ) : (
    <div className="wkq-toeic-question wkq-toeic-question--missing">
      Câu {activeNo}: host chưa cấp question cho vị trí này (questions[{activeNo - 1}]).
    </div>
  );

  /** Tab chuyển skill — split TOEICTestType (Listening | Reading) doltech. */
  const skillTab = (tabSkill: ToeicSkill, label: string, firstNo: number) => (
    <button
      type="button"
      className="wkq-toeic-tab"
      data-active={skill === tabSkill}
      onClick={() => select(firstNo)}
    >
      {label}
    </button>
  );

  const css = `
.wkq-toeic-runner {
  background-color: ${colorsV2.neutral10};
  min-height: 100%;
  font-family: inherit;
}
.wkq-toeic-header {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 16px 24px; background-color: ${colorsV2.white100};
  border-bottom: 1px solid ${colorsV2.neutral20};
}
.wkq-toeic-header__title { font-weight: 600; font-size: 20px; line-height: 28px; color: ${colorsV2.black100}; }
.wkq-toeic-header__test { font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; }
.wkq-toeic-header__spacer { flex: 1 1 auto; }
.wkq-toeic-header__count { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.gray180}; }
.wkq-toeic-tab {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 40px; padding: 8px 16px; border-radius: 8px; cursor: pointer;
  border: 2px solid ${colorsV2.grey10};
  background-color: ${colorsV2.white100};
  color: ${colorsV2.grey180}; font-family: inherit;
  font-weight: 600; font-size: 14px; line-height: 20px;
}
.wkq-toeic-tab[data-active='true'] {
  border-color: ${colorsV2.primary100};
  color: ${colorsV2.primary100};
}
.wkq-toeic-body { padding: 16px 24px; }
@media (min-width: 769px) {
  .wkq-toeic-listening { max-width: ${LISTENING_MAX_WIDTH}px; margin: 0 auto; }
}
.wkq-toeic-audio {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 16px; margin-bottom: 16px;
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.neutral20}; border-radius: 8px;
}
.wkq-toeic-audio__play {
  width: 40px; height: 40px; flex: none; border-radius: 40px;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid ${colorsV2.grey20};
  background-color: ${colorsV2.white100};
  color: ${colorsV2.grey180}; font-size: 14px; line-height: 1;
}
.wkq-toeic-audio__meta { display: flex; flex-direction: column; gap: 6px; min-width: 20px; flex: 1; }
.wkq-toeic-audio__label { font-size: 12px; line-height: 16px; color: ${colorsV2.gray120}; }
.wkq-toeic-audio__bar {
  position: relative; height: 2px; width: 100%; border-radius: 2px;
  background-color: ${colorsV2.gray20};
}
.wkq-toeic-audio__fill {
  position: absolute; left: 0; top: 0; bottom: 0;
  width: ${Math.max(0, Math.min(1, audioProgress)) * 100}%;
  border-radius: 2px; background-color: ${colorsV2.primary100};
  transition: width 0.2s linear;
}
.wkq-toeic-audio__time {
  position: absolute; right: 0; top: 50%; transform: translate(50%, -50%);
  background-color: ${colorsV2.primary100}; color: ${colorsV2.white100};
  border-radius: 12px; padding: 0 4px;
  font-size: 10px; line-height: 20px; font-weight: 600; white-space: nowrap;
}
.wkq-toeic-guide {
  display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px;
  align-items: center; padding: 10px 16px; border-radius: 8px;
  background-color: ${colorsV2.primary100};
}
.wkq-toeic-guide__title { font-weight: 700; font-size: 16px; line-height: 24px; color: ${colorsV2.white100}; }
.wkq-toeic-guide__text { font-size: 14px; line-height: 20px; color: ${colorsV2.white80}; }
.wkq-toeic-question {
  margin-top: 16px; padding: 24px; border-radius: 8px;
  background-color: ${colorsV2.white100};
}
.wkq-toeic-question--missing { font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; }
.wkq-toeic-gridwrap { margin-top: 24px; }
.wkq-toeic-2pane { display: grid; grid-template-columns: 1fr; margin: 0 auto; height: 100%; max-width: 100%; }
.wkq-toeic-2pane > .wkq-toeic-passage {
  overflow-y: auto; padding: 20px; box-sizing: border-box;
  background-color: ${colorsV2.neutral5};
  box-shadow: 4px 4px 4px ${colorsV2.blackShadow4};
}
.wkq-toeic-2pane > .wkq-toeic-2pane-divider {
  display: none; width: 100%; cursor: col-resize; touch-action: none;
  grid-template-rows: minmax(0, 1fr) 40px minmax(0, 1fr); gap: 6px;
}
.wkq-toeic-2pane > .wkq-toeic-questions { overflow: auto; }
@media (min-width: 768px) {
  .wkq-toeic-2pane { grid-template-columns: ${leftColumn} 5px minmax(${MIN_PANE_PX}px, 1fr); }
  .wkq-toeic-2pane > .wkq-toeic-2pane-divider { display: grid; }
}
@media (min-width: 1681px) {
  .wkq-toeic-2pane { max-width: ${MAX_CONTENT_PX}px; }
}
`;

  // ── Views ─────────────────────────────────────────────────────────────────

  /** Placeholder audio — port ListeningAudioProgressBar + IconBox (doltech). */
  const audioPlaceholder = (
    <div className="wkq-toeic-audio" role="complementary" aria-label="Listening audio">
      <span className="wkq-toeic-audio__play" aria-hidden="true">
        ▶
      </span>
      <div className="wkq-toeic-audio__meta">
        <span className="wkq-toeic-audio__label">Listening — audio-driven (Parts 1–4)</span>
        <span className="wkq-toeic-audio__bar">
          <span className="wkq-toeic-audio__fill">
            <span className="wkq-toeic-audio__time">{audioTimeLabel}</span>
          </span>
        </span>
      </div>
    </div>
  );

  /** Nội dung question pane Reading (guide + câu hiện tại + grid P5–7). */
  const readingQuestions = (
    <>
      {guideBar}
      {questionCard}
      <div className="wkq-toeic-gridwrap">
        <ToeicPartGrid
          parts={TOEIC_READING_PARTS}
          currentNo={activeNo}
          answered={answered}
          onSelect={select}
        />
      </div>
    </>
  );

  /** Passage pane — P6/P7 (doltech SentenceBox/ToeicReadingImageAndPassage). */
  const passagePane = passageSlot ?? (
    <div>
      <div style={{ fontWeight: 700, fontSize: 16, lineHeight: 24, color: colorsV2.grey200 }}>
        Bài đọc
      </div>
      <p style={{ fontSize: 14, lineHeight: 20, color: colorsV2.gray120 }}>
        Passage placeholder — Parts 6–7 hiển thị bài đọc ở ô trái (kéo divider để đổi kích thước).
      </p>
    </div>
  );

  return (
    <section className="wkq-toeic-runner" data-skill={skill}>
      <style>{css}</style>
      <header className="wkq-toeic-header">
        <span className="wkq-toeic-header__title">TOEIC Practice Test</span>
        <span className="wkq-toeic-header__test">Làm bài · {part.testName}</span>
        <span className="wkq-toeic-header__spacer" />
        {skillTab('listening', 'Listening', 1)}
        {skillTab('reading', 'Reading', 101)}
        <span className="wkq-toeic-header__count">
          Đã làm {answered.size}/{TOEIC_TOTAL_QUESTIONS}
        </span>
      </header>

      {skill === 'listening' ? (
        /* ── LISTENING — một cột, audio-driven (doltech listening page) ── */
        <div className="wkq-toeic-body">
          <div className="wkq-toeic-listening">
            {audioSlot ?? audioPlaceholder}
            {guideBar}
            {questionCard}
            <div className="wkq-toeic-gridwrap">
              <ToeicPartGrid
                parts={TOEIC_LISTENING_PARTS}
                currentNo={activeNo}
                answered={answered}
                onSelect={select}
              />
            </div>
          </div>
        </div>
      ) : part.id === 'PART_5' ? (
        /* ── READING P5 — một cột `one-side` (doltech SectionTOEICReading) ── */
        <div className="wkq-toeic-body">
          <div className="wkq-toeic-listening">{readingQuestions}</div>
        </div>
      ) : (
        /* ── READING P6/P7 — two-pane drag divider (ReadingTwoPane port) ── */
        <div className="wkq-toeic-body">
          <div className="wkq-toeic-2pane">
            <div className="wkq-toeic-passage">{passagePane}</div>
            <ReadingDragDivider startResizing={startResizing} />
            <div className="wkq-toeic-questions">{readingQuestions}</div>
          </div>
        </div>
      )}
    </section>
  );
}
