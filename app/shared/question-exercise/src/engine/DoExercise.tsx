// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question-exercise — DoExercise engine (batch 4).
//
// Port 1:1 flow doltech libs/domains/exercise-v2/src/lib/do-exercise/
// DoExercise.tsx + pages/*: máy trạng thái
//   LOADING → INTRODUCTION → {QUESTION | BREAK | TEXT}* → CONCLUSION (→ redo*)
// với MAX_REDO_ATTEMPT = 2 (apps/course-exercise-v2/pages/user-exercise/
// [exerciseId]/index.tsx — "Bài này đã được làm lại tối đa 2 lần"; redo = làm
// lại TOÀN bài như start-over.tsx).
//
// doltech dùng MST store + observer; wakii fe-shared consumed qua source —
// engine là React state thuần (useReducer), question render qua registry
// (ExerciseRenderer). Footer nav port ui/ExerciseFooterNavigation (container
// padding 16 border-top 1px borderColorNeutralPrimary, grid auto/1fr/auto
// max-920) + FooterNavigationBack (secondary x-large) + ButtonGeneral
// primary x-large (padding 12px 20px radius 16 600/14-20).
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useReducer, type ReactNode } from 'react';

import type {
  AnyExerciseQuestion,
  ExerciseFlow,
  ExerciseImageAsset,
  ExerciseOutcome,
  ExerciseQuestionResult,
} from '../types';
import { MAX_REDO_ATTEMPT } from '../types';
import { ExerciseRenderer } from '../ExerciseRenderer';
import { colorsV2 } from '../../../dol-theme';
import { ensureExerciseStyles } from '../renderers/shared';

// ── Chấm đáp án (đủ shape contract — engine dùng cho footer + conclusion) ────

/** So 2 tập key (ordered không quan trọng với group/correct sets). */
function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((key) => b.includes(key));
}

/**
 * Question có kèm đáp án để engine tự chấm không? (thuần question — probes
 * footer Kiểm tra/Tiếp tục, không phụ thuộc value).
 */
export function canAutoCheck(question: AnyExerciseQuestion): boolean {
  switch (question.type) {
    case 'single-answer-gap-fill':
    case 'dictation-with-text-area':
    case 'vocab-word-multiple-choice':
    case 'vocab-word-multiple-choice-audio':
    case 'completion-conversation-multiple-choice':
    case 'completion-sentence-multiple-choice':
    case 'vocab-listening-multiple-choice':
    case 'vocab-illustrated-listening-text-area':
    case 'vocab-illustrated-listening-word-multiple-choice':
    case 'predicting-answers-by-sentence':
    case 'simplify-sentence':
    case 'vocab-spot':
    case 'sentence-building':
    case 'multiple-choice':
      return Boolean((question as { correctAnswers?: string[] }).correctAnswers?.length);
    case 'connection-reading':
      return Boolean(question.correctGroups?.length);
    case 'vocab-categorize':
      return Boolean(question.correctPairs);
    case 'predicting-answers-full-question':
    case 'completion-with-hint':
    case 'vocab-matching-image':
    case 'vocab-matching-text':
    case 'vocab-matching-audio':
    case 'matching-info':
      return Boolean((question.correctPairs as Record<string, string> | undefined));
    default:
      // pairs-map điền tự do — chấm text là việc của scorer, engine không đoán
      return false;
  }
}

/**
 * Chấm 1 question theo đúng value contract của type (registry).
 * Trả `null` khi question không kèm đáp án (không chấm được — doltech chỉ
 * check khi có correctAnswers/correctOptions).
 */
export function checkExerciseAnswer(
  question: AnyExerciseQuestion,
  value: unknown,
): boolean | null {
  if (value === undefined || value === null || value === '') return null;
  switch (question.type) {
    case 'single-answer-gap-fill':
    case 'dictation-with-text-area':
    case 'vocab-word-multiple-choice':
    case 'vocab-word-multiple-choice-audio':
    case 'completion-conversation-multiple-choice':
    case 'completion-sentence-multiple-choice':
    case 'vocab-listening-multiple-choice':
    case 'vocab-illustrated-listening-text-area':
    case 'vocab-illustrated-listening-word-multiple-choice': {
      const correct = (question as { correctAnswers?: string[] }).correctAnswers;
      if (!correct?.length) return null;
      return correct.includes(String(value));
    }
    case 'predicting-answers-by-sentence':
    case 'simplify-sentence':
    case 'vocab-spot':
    case 'sentence-building':
    case 'multiple-choice': {
      const correct = (question as { correctAnswers?: string[] }).correctAnswers;
      if (!correct?.length) return null;
      const picked = Array.isArray(value) ? value.map(String) : [];
      return sameSet(picked, correct);
    }
    case 'connection-reading': {
      const groups = (question as { correctGroups?: Array<{ items: string[] }> }).correctGroups;
      if (!groups?.length) return null;
      const picked = Array.isArray(value) ? value.map(String) : [];
      return groups.every((group) => group.items.every((key) => picked.includes(key)));
    }
    case 'vocab-categorize': {
      const correct = question.correctPairs;
      if (!correct) return null;
      const answers = (value ?? {}) as Record<string, string>;
      const byCategory: Record<string, string[]> = {};
      for (const [optionKey, categoryKey] of Object.entries(answers)) {
        (byCategory[categoryKey] ??= []).push(optionKey);
      }
      return Object.entries(correct).every(([categoryKey, optionKeys]) =>
        sameSet(byCategory[categoryKey] ?? [], optionKeys),
      );
    }
    case 'predicting-answers-full-question':
    case 'completion-with-hint': {
      const correct = question.correctPairs as Record<string, string> | undefined;
      if (!correct) return null;
      const answers = (value ?? {}) as Record<string, string>;
      return Object.entries(correct).every(
        ([key, answerKey]) => answers[key] === answerKey,
      );
    }
    case 'vocab-matching-image':
    case 'vocab-matching-text':
    case 'vocab-matching-audio':
    case 'matching-info': {
      const correct = question.correctPairs as Record<string, string> | undefined;
      if (!correct) return null;
      const answers = (value ?? {}) as Record<string, string>;
      return Object.entries(correct).every(
        ([key, matchKey]) => answers[key] === matchKey,
      );
    }
    case 'vocab-word-completion':
    case 'vocab-listening-completion':
    case 'completion-sentence-gap-fill':
    case 'completion-with-given-letters':
    case 'completion-without-hint': {
      // pairs-map điền tự do — chỉ coi là "có đáp án" khi đủ blank đã điền
      // (chấm text đúng/sai là việc của scorer — engine không đoán nội dung).
      const answers = (value ?? {}) as Record<string, string>;
      return Object.keys(answers).length > 0 ? true : null;
    }
    default:
      return null;
  }
}

// ── State machine ────────────────────────────────────────────────────────────

type Phase = 'LOADING' | 'STEP' | 'CONCLUSION';

interface EngineState {
  phase: Phase;
  stepIndex: number;
  /** Đáp án theo questionId — shape theo value contract từng type. */
  answers: Record<string, unknown>;
  /** Kết quả đã chấm theo questionId (null = chưa chấm / không chấm được). */
  checked: Record<string, boolean | null>;
  redoCount: number;
}

type EngineAction =
  | { type: 'START' }
  | { type: 'ANSWER'; questionId: string; value: unknown }
  | { type: 'CHECK'; questionId: string; isCorrect: boolean | null }
  | { type: 'NEXT'; total: number }
  | { type: 'PREV' }
  | { type: 'REDO' };

function engineReducer(state: EngineState, action: EngineAction): EngineState {
  switch (action.type) {
    case 'START':
      return { ...state, phase: 'STEP' }; // LOADING → INTRODUCTION (doltech mount xong data)
    case 'ANSWER': {
      const checked = { ...state.checked };
      delete checked[action.questionId]; // đổi đáp án → cần check lại
      return {
        ...state,
        answers: { ...state.answers, [action.questionId]: action.value },
        checked,
      };
    }
    case 'CHECK':
      return { ...state, checked: { ...state.checked, [action.questionId]: action.isCorrect } };
    case 'NEXT':
      return state.stepIndex + 1 >= action.total
        ? { ...state, phase: 'CONCLUSION' }
        : { ...state, stepIndex: state.stepIndex + 1 };
    case 'PREV':
      return state.stepIndex > 0 ? { ...state, stepIndex: state.stepIndex - 1 } : state;
    case 'REDO':
      // start-over: làm lại TOÀN bài — xoá đáp án, về INTRODUCTION
      return {
        phase: 'STEP',
        stepIndex: 0,
        answers: {},
        checked: {},
        redoCount: state.redoCount + 1,
      };
    default:
      return state;
  }
}

// ── Buttons port (ButtonGeneral primary/secondary x-large) ───────────────────

const X_LARGE_BUTTON = {
  padding: '12px 20px',
  borderRadius: 16,
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 600,
  border: 'none',
  cursor: 'pointer',
  userSelect: 'none',
} as const;

/** ButtonGeneral primary x-large — nền blue100 chữ trắng (disabled mờ). */
export function ExercisePrimaryButton({
  text,
  onClick,
  disabled,
  testId,
}: {
  text: string;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      className="button-general button-check"
      data-testid={testId}
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      style={{
        ...X_LARGE_BUTTON,
        backgroundColor: disabled ? colorsV2.blue60 : colorsV2.blue100,
        color: colorsV2.white100,
        opacity: disabled ? 0.6 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {text}
    </button>
  );
}

/** FooterNavigationBack — ButtonGeneral secondary x-large (viền blue100). */
function ExerciseBackButton({
  onClick,
  disabled,
}: {
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="button-back-desktop"
      data-testid="do-exercise-back"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      style={{
        ...X_LARGE_BUTTON,
        backgroundColor: colorsV2.white100,
        border: `1px solid ${disabled ? colorsV2.gray20 : colorsV2.blue100}`,
        color: disabled ? colorsV2.gray80 : colorsV2.blue100,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      Trở về
    </button>
  );
}

/**
 * ExerciseFooterNavigationLayout — container padding 16 (≥744 32px 0) nền
 * neutral0 border-top 1px borderColorNeutralPrimary; grid auto/1fr/auto
 * max-width 920 (left | middle | right).
 */
function FooterNavigation({
  left,
  middle,
  right,
  testId,
}: {
  left?: ReactNode;
  middle?: ReactNode;
  right?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="exercise-footer-navigation-layout"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        padding: 16,
        backgroundColor: colorsV2.neutral0,
        borderTop: `1px solid ${colorsV2.neutral20}`,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
          alignItems: 'center',
          columnGap: 24,
          width: '100%',
          maxWidth: 920,
        }}
      >
        <span style={{ display: 'grid' }}>{left}</span>
        <span style={{ display: 'grid' }}>{middle}</span>
        <span style={{ display: 'grid', justifyItems: 'end' }}>{right}</span>
      </div>
    </div>
  );
}

// ── Nhân vật + heading các trang ngoài question (Introduction/Break) ─────────

/** ExerciseH1 — 800/32-40 black100 (doltech shared/typography/ExerciseH1). */
const exerciseH1Style = {
  fontSize: 32,
  lineHeight: '40px',
  fontWeight: 800,
  color: colorsV2.black100,
} as const;

/**
 * Layout Introduction/Break — Container (padding 20px 16px ≥744 32px 0, bg
 * white100, center) + Layout (grid 1 cột center row-gap 24 max-712; ≥744
 * `150px minmax(0,1fr)` column-gap 28 text-left) + Character 130×156 (≥744
 * 150×180) object-fit contain.
 */
function IntroBreakLayout({
  title,
  description,
  character,
  action,
  testId,
}: {
  title: string;
  description?: string;
  character?: ExerciseImageAsset;
  action: ReactNode;
  testId: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100%',
        padding: '20px 16px',
        backgroundColor: colorsV2.white100,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          justifyItems: 'center',
          textAlign: 'center',
          rowGap: 24,
          width: '100%',
          maxWidth: 712,
        }}
      >
        <div style={{ width: 130, height: 156 }}>
          {character ? (
            <img
              src={character.path}
              alt={character.name ?? ''}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : null}
        </div>
        <div style={{ display: 'grid', gap: 24, justifyItems: 'center' }}>
          <div style={{ padding: '0 12px', display: 'grid', gap: 16, justifyItems: 'center' }}>
            <h1 style={{ ...exerciseH1Style, margin: 0 }}>{title}</h1>
            {description ? (
              <p
                style={{
                  margin: 0,
                  fontSize: 16,
                  lineHeight: '28px',
                  fontWeight: 500,
                  color: colorsV2.black80,
                }}
              >
                {description}
              </p>
            ) : null}
          </div>
          {action}
        </div>
      </div>
    </div>
  );
}

// ── DoExercise component ─────────────────────────────────────────────────────

export interface DoExerciseProps {
  /** Exercise + các trang ngoài question (steps theo thứ tự playing). */
  flow: ExerciseFlow;
  /** Gọi 1 lần khi tới CONCLUSION (kèm outcome tổng kết). */
  onComplete?: (outcome: ExerciseOutcome) => void;
  onExit?: () => void;
  className?: string;
}

export function DoExercise({ flow, onComplete, onExit, className }: DoExerciseProps) {
  ensureExerciseStyles();
  const [state, dispatch] = useReducer(engineReducer, {
    phase: 'LOADING',
    stepIndex: 0,
    answers: {},
    checked: {},
    redoCount: 0,
  });

  const questionSteps = useMemo(
    () => flow.steps.filter((step) => step.type === 'QUESTION'),
    [flow.steps],
  );

  // LOADING → INTRODUCTION (doltech: store boot xong chuyển trang đầu).
  useEffect(() => {
    dispatch({ type: 'START' });
  }, []);

  // tới CONCLUSION → tổng kết + onComplete (mỗi lần đạt conclusion).
  useEffect(() => {
    if (state.phase !== 'CONCLUSION') return;
    const results: ExerciseQuestionResult[] = questionSteps.map((step) => {
      if (step.type !== 'QUESTION') return { questionId: step.id, isCorrect: null };
      const question = step.question;
      const checked = state.checked[question.id];
      const computed = checked === undefined ? checkExerciseAnswer(question, state.answers[question.id]) : checked;
      return { questionId: question.id, isCorrect: computed };
    });
    onComplete?.({
      flowId: flow.id,
      redoCount: state.redoCount,
      total: results.length,
      correct: results.filter((result) => result.isCorrect === true).length,
      results,
      answers: state.answers,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  useEffect(() => {
    if (!onExit) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onExit();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  if (state.phase === 'LOADING') {
    // doltech LoadingScreen (SpokeSpin) — wakii khối spinner tối giản
    return (
      <div
        className={`do-exercise ${className ?? ''}`}
        data-testid="do-exercise-loading"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 240 }}
      >
        <span style={{ fontSize: 14, lineHeight: '20px', fontWeight: 600, color: colorsV2.neutral120 }}>
          Đang tải bài tập…
        </span>
      </div>
    );
  }

  if (state.phase === 'CONCLUSION') {
    const canRedo = state.redoCount < MAX_REDO_ATTEMPT;
    const correct = questionSteps.filter((step) => {
      if (step.type !== 'QUESTION') return false;
      const question = step.question;
      const checked = state.checked[question.id];
      const computed = checked === undefined ? checkExerciseAnswer(question, state.answers[question.id]) : checked;
      return computed === true;
    }).length;
    return (
      <div className={`do-exercise ${className ?? ''}`} data-testid="do-exercise-conclusion">
        <IntroBreakLayout
          testId="do-exercise-conclusion-body"
          title={flow.conclusionTitle ?? 'Hoàn thành bài tập'}
          description={`Bạn trả lời đúng ${correct}/${questionSteps.length} câu.${
            canRedo ? '' : ' Bài này đã được làm lại tối đa ' + MAX_REDO_ATTEMPT + ' lần.'
          }`}
          character={undefined}
          action={
            <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
              {canRedo ? (
                <ExercisePrimaryButton
                  testId="do-exercise-redo"
                  text={`Làm lại bài (còn ${MAX_REDO_ATTEMPT - state.redoCount} lần)`}
                  onClick={() => dispatch({ type: 'REDO' })}
                />
              ) : null}
              <ExercisePrimaryButton
                testId="do-exercise-finish"
                text="Hoàn thành"
                onClick={() => onExit?.()}
              />
            </div>
          }
        />
      </div>
    );
  }

  const step = flow.steps[state.stepIndex];
  if (!step) return null;
  const progress = Math.round(((state.stepIndex + 1) / flow.steps.length) * 100);

  // ── INTRODUCTION (doltech IntroductionPage — nút "Ok! Let's linear it") ──
  if (step.type === 'INTRODUCTION') {
    return (
      <div className={`do-exercise ${className ?? ''}`} data-testid="do-exercise-introduction">
        <IntroBreakLayout
          testId="do-exercise-introduction-body"
          title={step.title}
          description={step.description}
          character={step.character}
          action={
            <ExercisePrimaryButton
              testId="do-exercise-introduction-next"
              text={step.buttonLabel ?? "Ok! Let's linear it"}
              onClick={() => dispatch({ type: 'NEXT', total: flow.steps.length })}
            />
          }
        />
      </div>
    );
  }

  // ── BREAK (doltech BreakPage — layout Introduction + footer nav Next) ────
  if (step.type === 'BREAK') {
    return (
      <div className={`do-exercise break-page ${className ?? ''}`} data-testid="do-exercise-break">
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <NavbarProgress progress={progress} />
          <div style={{ flex: 1 }}>
            <IntroBreakLayout
              testId="do-exercise-break-body"
              title={step.title}
              description={step.description}
              character={step.character}
              action={<span />}
            />
          </div>
          <FooterNavigation
            testId="do-exercise-break-footer"
            right={
              <ExercisePrimaryButton
                testId="do-exercise-break-next"
                text={step.buttonLabel ?? 'Next'}
                onClick={() => dispatch({ type: 'NEXT', total: flow.steps.length })}
              />
            }
          />
        </div>
      </div>
    );
  }

  // ── TEXT (doltech TextPage — body 500/16-24 + footer Trở về/Next) ────────
  if (step.type === 'TEXT') {
    return (
      <div className={`do-exercise text-page ${className ?? ''}`} data-testid="do-exercise-text">
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <NavbarProgress progress={progress} />
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '24px 16px',
              backgroundColor: colorsV2.white100,
            }}
          >
            <div style={{ width: '100%', maxWidth: 712 }} data-testid="do-exercise-text-body">
              {step.title ? <h2 style={{ fontSize: 32, lineHeight: '40px', fontWeight: 800, margin: '0 0 16px' }}>{step.title}</h2> : null}
              <p style={{ margin: 0, fontSize: 16, lineHeight: '24px', fontWeight: 500, whiteSpace: 'pre-wrap' }}>
                {step.body}
              </p>
            </div>
          </div>
          <FooterNavigation
            testId="do-exercise-text-footer"
            left={<ExerciseBackButton disabled={state.stepIndex === 0} onClick={() => dispatch({ type: 'PREV' })} />}
            right={
              <ExercisePrimaryButton
                testId="do-exercise-text-next"
                text={step.buttonLabel ?? 'Next'}
                onClick={() => dispatch({ type: 'NEXT', total: flow.steps.length })}
              />
            }
          />
        </div>
      </div>
    );
  }

  // ── QUESTION (doltech QuestionPage — renderer theo registry + footer) ────
  const question = step.question;
  const answered = state.answers[question.id] !== undefined && state.answers[question.id] !== null;
  const checkedResult = state.checked[question.id];
  const wasChecked = checkedResult !== undefined;
  const canCheck = answered && checkedResult === undefined;
  const autoCheckable = canAutoCheck(question);
  const answerIndex = questionSteps.findIndex((entry) => entry.type === 'QUESTION' && entry.question.id === question.id);
  const canPrev = state.stepIndex > 0;

  const handleCheck = () => {
    dispatch({ type: 'CHECK', questionId: question.id, isCorrect: checkExerciseAnswer(question, state.answers[question.id]) });
  };

  return (
    <div className={`do-exercise question-page ${className ?? ''}`} data-testid="do-exercise-question">
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <NavbarProgress
          progress={progress}
          label={`Câu ${answerIndex + 1}/${questionSteps.length}`}
        />
        <div style={{ flex: 1, padding: '20px 16px', display: 'grid', gap: 16, alignContent: 'start' }}>
          <ExerciseRenderer
            question={question}
            value={state.answers[question.id]}
            onChange={(next) => dispatch({ type: 'ANSWER', questionId: question.id, value: next })}
          />
        </div>
        <FooterNavigation
          testId="do-exercise-question-footer"
          left={<ExerciseBackButton disabled={!canPrev} onClick={() => dispatch({ type: 'PREV' })} />}
          middle={
            wasChecked ? (
              <span
                data-testid="do-exercise-question-state"
                style={{
                  fontSize: 14,
                  lineHeight: '20px',
                  fontWeight: 700,
                  color: checkedResult === true ? colorsV2.green100 : checkedResult === false ? colorsV2.red100 : colorsV2.neutral120,
                }}
              >
                {checkedResult === true ? 'Chính xác!' : checkedResult === false ? 'Chưa đúng' : ''}
              </span>
            ) : null
          }
          right={
            wasChecked || !autoCheckable ? (
              <ExercisePrimaryButton
                testId="do-exercise-next"
                text={state.stepIndex + 1 >= flow.steps.length ? 'Hoàn thành' : 'Tiếp tục'}
                onClick={() => dispatch({ type: 'NEXT', total: flow.steps.length })}
              />
            ) : (
              <ExercisePrimaryButton
                testId="do-exercise-check"
                text="Kiểm tra"
                disabled={!canCheck}
                onClick={handleCheck}
              />
            )
          }
        />
      </div>
    </div>
  );
}

/** MultiplePageNavbar rút gọn — progress bar + nhãn câu (question pages). */
function NavbarProgress({ progress, label }: { progress: number; label?: string }) {
  return (
    <div
      data-testid="do-exercise-navbar"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderBottom: `1px solid ${colorsV2.gray20}`,
        backgroundColor: colorsV2.white100,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', height: 4, borderRadius: 999, backgroundColor: colorsV2.gray20 }}>
        <span
          data-testid="do-exercise-progress"
          style={{
            width: `${progress}%`,
            height: 4,
            borderRadius: 999,
            backgroundColor: colorsV2.blue100,
            transition: 'width 150ms ease-out',
          }}
        />
      </span>
      {label ? (
        <span style={{ fontSize: 14, lineHeight: '20px', fontWeight: 700, color: colorsV2.neutral120 }}>{label}</span>
      ) : null}
    </div>
  );
}
