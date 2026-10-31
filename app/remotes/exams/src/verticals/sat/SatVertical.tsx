// ─────────────────────────────────────────────────────────────────────────────
// HOI-8 — SatVertical: exam-runner chrome cho SAT vertical (WAVE P1 T2).
//
// Port 1:1 semantics từ doltech libs/modules/src/lib/sat/user-do-test/:
//  - DoSATFullTest / DoSATModuleTest / DoSATSectionTest — MỘT coordinator switch
//    theo PAGE_TYPE (TEST_INTRODUCTION → DO_TEST → SUBMITTING_TEST → BREAK_TIME
//    → FINISHED_TEST) — model thuần ở variants-model.ts.
//  - withSubmitSectionWhenTimeOver — hết giờ module → tự submit (onTimeUp).
//  - withInDoTestAfterTimeBreak — hết break → vào module kế.
//  - DoTestFooter "Nộp bài" + useReviewableSection (goNext câu cuối → review).
//  - TimeBreakSection — copy "Take a break:" + rules + "Resume testing".
//  - SubmittingModuleContent / SubmittingTestContent / SubmitTestCompleteContent
//    — giữ nguyên văn bản.
//
// Question rendering DELEGATE 100% qua QuestionRenderer của
// @wakii/fe-shared/question/renderers (mandate) — không render đáp án ở đây.
// Token màu/typography từ @wakii/fe-shared/dol-theme (no hardcoded colors).
// ─────────────────────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useReducer, type CSSProperties } from 'react';

import { parseQuestion, type AnyQuestion } from '@wakii/fe-shared/question';
import { QuestionRenderer } from '@wakii/fe-shared/question/renderers';
import {
  colorsV2,
  parseTypographyVariant,
  radius,
  shellGeometry,
  typography,
  type TypographyVariant,
} from '@wakii/fe-shared/dol-theme';

import {
  SAT_PAGE_TYPE,
  advanceAfterSubmit,
  initialPage,
  type SatPageType,
  type SatPlanStep,
  type SatVariantPlan,
} from './variants-model';
import { useSatExamTimer } from './useSatExamTimer';

// ── Props ────────────────────────────────────────────────────────────────────

export interface SatRunnerInitial {
  /** Resume draft (getCurrentPage port) — default từ progress NOT_STARTED. */
  page?: SatPageType;
  cursor?: number;
  questionIndex?: number;
  answers?: Record<string, unknown>;
  /** remainingTimeInSeconds của step hiện tại (TimeLimitModel). */
  remainingSec?: number;
}

export interface SatSubmitPayload {
  step: SatPlanStep;
  /** userAnswers keyed theo question uuid — shape chuẩn @wakii/question. */
  answers: Record<string, unknown>;
  remainingSec: number;
  questionIndex: number;
}

export interface SatVerticalProps {
  test: { id: string; name: string };
  /** Plan từ variantPlan('full' | 'module' | 'section', ...) — host quyết variant. */
  plan: SatVariantPlan;
  /**
   * Questions theo module step (raw shape của @wakii/fe-shared/question —
   * parseQuestion loud-fail tại đây). Index theo thứ tự steps kind==='module'.
   */
  moduleQuestions: readonly (readonly unknown[])[];
  initial?: SatRunnerInitial;
  /** Seam save+submit (doltech submitSectionTest) — API land ở slice sau. */
  onSubmitStep?: (payload: SatSubmitPayload) => void | Promise<void>;
  /** doltech inTestFinished (window.location.reload) — host chuyển result view. */
  onFinished?: (answers: Record<string, unknown>) => void;
  showQuitButton?: boolean;
  onQuit?: () => void;
}

// ── Reducer — page machine (PAGE_TYPE) ───────────────────────────────────────

interface RunnerState {
  page: SatPageType;
  cursor: number;
  questionIndex: number;
  answers: Record<string, unknown>;
  /** useReviewableSection — goNext câu cuối → review grid. */
  reviewMode: boolean;
}

type RunnerAction =
  | { type: 'START' }
  | { type: 'ANSWER'; uuid: string; value: unknown }
  | { type: 'NEXT_QUESTION'; total: number }
  | { type: 'BACK_QUESTION' }
  | { type: 'JUMP_TO'; index: number }
  | { type: 'EXIT_REVIEW' }
  | { type: 'SUBMIT_STEP' }
  | { type: 'STEP_ADVANCED'; page: SatPageType; cursor: number };

function initRunner(plan: SatVariantPlan, initial?: SatRunnerInitial): RunnerState {
  const page =
    initial?.page ??
    initialPage(plan, { progress: initial?.answers ? 'IN_PROGRESS' : 'NOT_STARTED' });
  return {
    page,
    cursor: initial?.cursor ?? 0,
    questionIndex: initial?.questionIndex ?? 0,
    answers: initial?.answers ?? {},
    reviewMode: false,
  };
}

function runnerReducer(state: RunnerState, action: RunnerAction): RunnerState {
  switch (action.type) {
    case 'START':
      // inDoTest() — tắt break mode (withDoTestModel actions).
      return { ...state, page: SAT_PAGE_TYPE.DO_TEST };
    case 'ANSWER':
      // Renderer emit đáp án mới → lưu thẳng vào answers[uuid] (QuestionRendererProps).
      return {
        ...state,
        answers: { ...state.answers, [action.uuid]: action.value },
      };
    case 'NEXT_QUESTION':
      if (state.reviewMode) return state;
      // doltech goNext: câu cuối → inReviewMode (không vượt qua).
      if (state.questionIndex >= action.total - 1) return { ...state, reviewMode: true };
      return { ...state, questionIndex: state.questionIndex + 1 };
    case 'BACK_QUESTION':
      // doltech goBack: đang review → backToNormal.
      if (state.reviewMode) return { ...state, reviewMode: false };
      if (state.questionIndex > 0) return { ...state, questionIndex: state.questionIndex - 1 };
      return state;
    case 'JUMP_TO':
      return { ...state, reviewMode: false, questionIndex: action.index };
    case 'EXIT_REVIEW':
      return { ...state, reviewMode: false };
    case 'SUBMIT_STEP':
      return { ...state, page: SAT_PAGE_TYPE.SUBMITTING_TEST, reviewMode: false };
    case 'STEP_ADVANCED':
      // Bước kế (module mới / break / finished) — câu hỏi + review reset.
      return {
        ...state,
        page: action.page,
        cursor: action.cursor,
        questionIndex: 0,
        reviewMode: false,
      };
    default:
      return state;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const t = (variant: TypographyVariant) => parseTypographyVariant(variant);

/** doltech convertSecondsToMinutedAndSecondsObject + hiển thị "mm : ss". */
function formatClock(seconds: number): string {
  const s = Math.max(Math.floor(seconds), 0);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm} : ${ss}`;
}

// ── SatVertical ──────────────────────────────────────────────────────────────

export function SatVertical({
  test,
  plan,
  moduleQuestions,
  initial,
  onSubmitStep,
  onFinished,
  showQuitButton,
  onQuit,
}: SatVerticalProps) {
  const [state, dispatch] = useReducer(
    runnerReducer,
    initial,
    (init) => initRunner(plan, init),
  );

  const step = plan.steps[state.cursor] ?? plan.steps[plan.steps.length - 1];
  if (!step) throw new Error('SAT plan rỗng — variantPlan phải trả ít nhất 1 step');

  // Questions của module step hiện tại — index theo steps kind==='module'.
  const moduleStepIndex = useMemo(
    () => plan.steps.filter((s) => s.kind === 'module').indexOf(step),
    [plan.steps, step],
  );
  const questions: AnyQuestion[] = useMemo(() => {
    const raw = moduleQuestions[moduleStepIndex] ?? [];
    return raw.map((q) => parseQuestion(q));
  }, [moduleQuestions, moduleStepIndex]);

  const question = questions[state.questionIndex];

  // ── Timer per step (countdown section/module · count-up practice · break countdown)
  const isBreak = state.page === SAT_PAGE_TYPE.BREAK_TIME;
  const timerDirection = isBreak ? 'backward' : plan.timerDirection;
  // Practice (forward) không có mốc hết giờ — count-up tự do trên durationSec.
  const timerDuration = timerDirection === 'forward' ? Infinity : step.durationSec;

  const submitStep = useCallback(() => {
    dispatch({ type: 'SUBMIT_STEP' });
  }, []);

  const timer = useSatExamTimer({
    direction: timerDirection,
    durationSec: timerDuration,
    initialSeconds: initial?.remainingSec,
    // withSubmitSectionWhenTimeOver (DO_TEST) · withInDoTestAfterTimeBreak (BREAK).
    onTimeUp: () => {
      if (state.page === SAT_PAGE_TYPE.DO_TEST) submitStep();
      else if (isBreak) {
        const next = advanceAfterSubmit(plan, state.cursor);
        dispatch({ type: 'STEP_ADVANCED', page: next.page, cursor: next.cursor });
      }
    },
  });

  // Đổi step → reset mốc timer về duration của step mới.
  useEffect(() => {
    if (timerDirection === 'forward') timer.reset(0);
    else timer.reset(step.durationSec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.cursor]);

  // Vào trang có giờ → start; rời (submit/finish) → stop.
  useEffect(() => {
    if (state.page === SAT_PAGE_TYPE.DO_TEST || state.page === SAT_PAGE_TYPE.BREAK_TIME) {
      timer.start();
    } else {
      timer.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.page, state.cursor]);

  // SUBMITTING_TEST → seam onSubmitStep → advance (SubmitSATSection flow).
  useEffect(() => {
    if (state.page !== SAT_PAGE_TYPE.SUBMITTING_TEST) return;
    let cancelled = false;
    void (async () => {
      try {
        await onSubmitStep?.({
          step,
          answers: state.answers,
          remainingSec: timer.seconds,
          questionIndex: state.questionIndex,
        });
      } finally {
        if (!cancelled) {
          const next = advanceAfterSubmit(plan, state.cursor);
          dispatch({ type: 'STEP_ADVANCED', page: next.page, cursor: next.cursor });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.page]);

  // FINISHED_TEST → host callback (doltech reload sang result view).
  useEffect(() => {
    if (state.page === SAT_PAGE_TYPE.FINISHED_TEST) onFinished?.(state.answers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.page]);

  // ── Render theo PAGE_TYPE (SATPageCordinator switch) ───────────────────────

  const header = (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        height: 56, // NavbarSATLayout — 56px mobile, 64px từ 1024px (doltech)
        padding: '0 16px',
        background: colorsV2.white100,
        borderBottom: `1px solid ${colorsV2.gray20}`,
        position: 'sticky',
        top: 0,
        zIndex: 3,
      }}
    >
      <span
        style={{
          ...t(typography.examQuestionBold),
          color: colorsV2.white100,
          background: colorsV2.primary100,
          borderRadius: radius.base,
          padding: '4px 10px',
          letterSpacing: 0.5,
        }}
      >
        SAT
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            ...t(typography.examQuestionBold),
            color: colorsV2.neutralDark100,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {test.name}
        </div>
        <div style={{ ...t('Regular/12px | 16px'), color: colorsV2.gray80 }}>
          {step.kind === 'break' ? 'Break' : step.label}
        </div>
      </div>
      {state.page === SAT_PAGE_TYPE.DO_TEST && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            color: colorsV2.primary100,
          }}
          aria-label="timer"
        >
          <span style={{ ...t(typography.timerValue) }}>{formatClock(timer.seconds)}</span>
          <span
            aria-hidden
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: `conic-gradient(${colorsV2.primary100} ${timer.progress * 360}deg, ${colorsV2.gray20} 0deg)`,
              position: 'relative',
            }}
          >
            <span
              style={{
                position: 'absolute',
                inset: 4,
                borderRadius: '50%',
                background: colorsV2.white100,
              }}
            />
          </span>
        </div>
      )}
      {showQuitButton && (
        <button type="button" onClick={onQuit} style={btnSecondary(t)}>
          Thoát
        </button>
      )}
    </header>
  );

  switch (state.page) {
    // ── TestIntroductionSection (+ SectionTestIntroductionContent) ──────────
    case SAT_PAGE_TYPE.TEST_INTRODUCTION: {
      const introStep = step;
      return (
        <section style={{ minHeight: '100vh', background: colorsV2.neutral10 }}>
          {header}
          <div style={{ ...centerCol, padding: '40px 16px 100px' }}>
            <div style={{ ...card, width: 'min(560px, 100%)', textAlign: 'center' }}>
              <div style={{ ...t(typography.examHeadline), color: colorsV2.neutralDark100 }}>
                {introStep.label}
              </div>
              <div style={{ height: 24 }} />
              <div style={{ ...introRow }}>
                <div style={{ ...introItem }}>
                  <span style={{ color: colorsV2.gray80 }}>Số câu</span>
                  <span style={{ ...t(typography.examQuestionBold), color: colorsV2.neutralDark100 }}>
                    {introStep.questionCount} câu
                  </span>
                </div>
                <div style={{ ...introItem }}>
                  <span style={{ color: colorsV2.gray80 }}>Thời gian</span>
                  <span style={{ ...t(typography.examQuestionBold), color: colorsV2.neutralDark100 }}>
                    {Math.round(introStep.durationSec / 60)} phút
                  </span>
                </div>
              </div>
              <div style={{ height: 32 }} />
              {/* TestIntroductionSection — "Bắt đầu" */}
              <button
                type="button"
                onClick={() => dispatch({ type: 'START' })}
                style={{ ...btnPrimary(t), width: '100%' }}
              >
                Bắt đầu
              </button>
            </div>
          </div>
        </section>
      );
    }

    // ── TimeBreakSection — copy 1:1 ─────────────────────────────────────────
    case SAT_PAGE_TYPE.BREAK_TIME: {
      const next = advanceAfterSubmit(plan, state.cursor);
      return (
        <section style={{ minHeight: '100vh', background: colorsV2.black100, padding: 16 }}>
          <div
            style={{
              display: 'grid',
              gap: 24,
              maxWidth: 720,
              margin: '0 auto',
              color: colorsV2.white100,
            }}
          >
            <div
              style={{
                background: '#2b3141',
                borderRadius: radius.buttonV1,
                padding: '32px 24px',
                display: 'grid',
                gap: 32,
              }}
            >
              <div style={{ display: 'grid', gap: 8 }}>
                <span style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                  Remaining Break Time
                </span>
                <span style={{ ...t('SemiBold/48px | 56px') }}>
                  {formatClock(timer.seconds)}
                </span>
              </div>
              {/* withInDoTestAfterTimeBreak cho phép resume sớm */}
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: 'STEP_ADVANCED', page: next.page, cursor: next.cursor })
                }
                style={btnTertiary(t)}
              >
                Resume testing
              </button>
            </div>
            <div style={{ display: 'grid', gap: 16 }}>
              <div style={{ ...t(typography.examHeadline) }}>Take a break:</div>
              <ul style={{ ...t(typography.examQuestion), color: colorsV2.gray80, margin: 0, paddingLeft: 24 }}>
                <li>You may leave the room, but do not disturb students who are still testing.</li>
                <li>Do not exit the app or close your laptop.</li>
                <li>Testing won&#39;t resume until you return.</li>
              </ul>
              <div style={{ ...t(typography.examHeadline) }}>Follow these rules during the break:</div>
              <ol style={{ ...t(typography.examQuestion), color: colorsV2.gray80, margin: 0, paddingLeft: 24 }}>
                <li>Do not access your phone, textbooks, notes, or the internet.</li>
                <li>Do not eat or drink in the test room.</li>
                <li>
                  Do not speak in the test room; outside the test room, do not discuss the exam with
                  anyone.
                </li>
              </ol>
            </div>
          </div>
        </section>
      );
    }

    // ── SubmitSATSection — SubmittingModuleContent / SubmittingTestContent ──
    case SAT_PAGE_TYPE.SUBMITTING_TEST: {
      const isLastStep = advanceAfterSubmit(plan, state.cursor).page === SAT_PAGE_TYPE.FINISHED_TEST;
      return (
        <section style={{ minHeight: '100vh', background: colorsV2.white100 }}>
          {header}
          <div style={{ ...centerCol, padding: '64px 16px' }}>
            <div style={{ ...card, width: 'min(560px, 100%)', textAlign: 'center' }}>
              <div style={{ ...t(typography.examHeadline), color: colorsV2.neutralDark100 }}>
                {isLastStep ? 'Submitting your test' : 'This module is over'}
              </div>
              <div style={{ height: 16 }} />
              <div style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                {isLastStep ? (
                  <>
                    Your SAT test is over
                    <br />
                    All your work has been saved.
                  </>
                ) : (
                  <>
                    All your work has been saved.
                    <br />
                    You&#39;ll move on automatically in just a moment.
                  </>
                )}
              </div>
              <div style={{ height: 8 }} />
              <div style={{ ...t(typography.examQuestion), color: colorsV2.blue100 }}>
                Do not refresh this page or exit the app.
              </div>
              {/* SpokeLoading — doltech spinner */}
              <div style={{ height: 24 }} />
              <span style={spinnerStyle} aria-label="loading" />
            </div>
          </div>
        </section>
      );
    }

    // ── withCompletedTest → SubmitTestCompleteContent ───────────────────────
    case SAT_PAGE_TYPE.FINISHED_TEST:
      return (
        <section style={{ minHeight: '100vh', background: colorsV2.white100 }}>
          {header}
          <div style={{ ...centerCol, padding: '64px 16px' }}>
            <div style={{ ...card, width: 'min(560px, 100%)', textAlign: 'center' }}>
              <div style={{ ...t(typography.resultScore), color: colorsV2.neutralDark100 }}>
                You&#39;re all finished!
              </div>
              <div style={{ height: 16 }} />
              <div style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                Congratulations on completing a full-length SAT practice test. Your scores will be
                available shortly on your SAT manager
              </div>
              <div style={{ height: 24 }} />
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                {[
                  { label: 'Số câu', value: `${plan.totalQuestions} câu` },
                  { label: 'Chấm bài bởi AI', value: 'DOL intelligence' },
                  {
                    label: 'Thời gian',
                    value: `${Math.round(plan.durationSec / 60)} phút`,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      ...card,
                      padding: '12px 16px',
                      display: 'grid',
                      gap: 4,
                      minWidth: 140,
                    }}
                  >
                    <span style={{ ...t('Regular/12px | 16px'), color: colorsV2.gray140 }}>
                      {item.label}
                    </span>
                    <span
                      style={{ ...t('Medium/14px | 20px'), color: colorsV2.neutralDark100 }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
              <div style={{ height: 24 }} />
              <button type="button" onClick={() => onFinished?.(state.answers)} style={btnPrimary(t)}>
                Xem kết quả
              </button>
            </div>
          </div>
        </section>
      );

    // ── DO_TEST — DoTestHeader/Body/Footer + QuestionRenderer ───────────────
    case SAT_PAGE_TYPE.DO_TEST:
    default: {
      const answered = questions.filter((q) => state.answers[q.uuid] != null).length;
      return (
        <section style={{ minHeight: '100vh', background: colorsV2.neutral10 }}>
          {header}
          <div
            style={{
              maxWidth: shellGeometry.examContentMaxWidth,
              margin: '0 auto',
              padding: '24px 16px 120px',
              display: 'grid',
              gap: 16,
            }}
          >
            {state.reviewMode ? (
              // ── Review grid (useReviewableSection + SATQuestionNavigator) ──
              <div style={{ ...card, display: 'grid', gap: 16 }}>
                <div style={{ ...t(typography.examHeadline), color: colorsV2.neutralDark100 }}>
                  Review — {step.label}
                </div>
                <div style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                  {answered}/{questions.length} câu đã trả lời
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {questions.map((q, i) => {
                    const isAnswered = state.answers[q.uuid] != null;
                    return (
                      <button
                        key={q.uuid}
                        type="button"
                        onClick={() => dispatch({ type: 'JUMP_TO', index: i })}
                        style={{
                          width: 38,
                          height: 28,
                          borderRadius: 10,
                          border: `1px solid ${
                            i === state.questionIndex
                              ? colorsV2.primary100
                              : isAnswered
                                ? colorsV2.primary40
                                : colorsV2.gray20
                          }`,
                          background: isAnswered ? colorsV2.primary10 : colorsV2.white100,
                          color: isAnswered ? colorsV2.primary100 : colorsV2.gray140,
                          ...t('Medium/12px | 16px'),
                          cursor: 'pointer',
                        }}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button type="button" onClick={() => dispatch({ type: 'EXIT_REVIEW' })} style={btnSecondary(t)}>
                    Quay lại làm bài
                  </button>
                  <button type="button" onClick={submitStep} style={btnPrimary(t)}>
                    Nộp bài
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                    Question {state.questionIndex + 1} of {questions.length || step.questionCount}
                  </span>
                </div>
                <div style={{ ...card, display: 'grid', gap: 16 }}>
                  {question ? (
                    // DELEGATE toàn bộ rendering câu hỏi — mandate HOI-8.
                    <QuestionRenderer
                      question={question}
                      value={state.answers[question.uuid]}
                      onChange={(next) =>
                        dispatch({ type: 'ANSWER', uuid: question.uuid, value: next })
                      }
                      disabled={false}
                    />
                  ) : (
                    <div style={{ ...t(typography.examQuestion), color: colorsV2.gray80 }}>
                      Đang cập nhật
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* DoTestFooter — Back/Next + "Nộp bài" */}
          {!state.reviewMode && (
            <footer
              style={{
                position: 'fixed',
                bottom: 0,
                left: 0,
                right: 0,
                background: colorsV2.white100,
                borderTop: `1px solid ${colorsV2.gray20}`,
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'center',
                gap: 12,
                zIndex: 3,
              }}
            >
              <button
                type="button"
                disabled={state.questionIndex === 0}
                onClick={() => dispatch({ type: 'BACK_QUESTION' })}
                style={{
                  ...btnSecondary(t),
                  opacity: state.questionIndex === 0 ? 0.5 : 1,
                  cursor: state.questionIndex === 0 ? 'default' : 'pointer',
                }}
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'NEXT_QUESTION', total: questions.length })}
                style={btnPrimary(t)}
              >
                Next
              </button>
              <button type="button" onClick={submitStep} style={btnSecondary(t)}>
                Nộp bài
              </button>
            </footer>
          )}
        </section>
      );
    }
  }
}

// ── Style helpers (dol-theme tokens) ─────────────────────────────────────────

type T = typeof t;

const centerCol: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
};

const card: CSSProperties = {
  background: colorsV2.white100,
  border: `1px solid ${colorsV2.gray20}`,
  borderRadius: radius.buttonV1,
  padding: 24,
};

const introRow: CSSProperties = { display: 'flex', gap: 12, justifyContent: 'center' };

const introItem: CSSProperties = {
  ...card,
  padding: '12px 16px',
  display: 'grid',
  gap: 4,
  minWidth: 140,
  textAlign: 'center',
};

function btnPrimary(t: T): CSSProperties {
  return {
    ...t(typography.examQuestionBold),
    background: colorsV2.primary100,
    color: colorsV2.white100,
    border: 'none',
    borderRadius: radius.pill,
    padding: '10px 24px',
    cursor: 'pointer',
  };
}

function btnSecondary(t: T): CSSProperties {
  return {
    ...t(typography.examQuestionBold),
    background: colorsV2.white100,
    color: colorsV2.neutralDark100,
    border: `1px solid ${colorsV2.gray20}`,
    borderRadius: radius.pill,
    padding: '10px 24px',
    cursor: 'pointer',
  };
}

function btnTertiary(t: T): CSSProperties {
  return {
    ...t(typography.examQuestionBold),
    background: 'transparent',
    color: colorsV2.white100,
    border: `1px solid ${colorsV2.gray80}`,
    borderRadius: radius.pill,
    padding: '10px 24px',
    cursor: 'pointer',
    justifySelf: 'start',
  };
}

const spinnerStyle: CSSProperties = {
  display: 'inline-block',
  width: 32,
  height: 32,
  borderRadius: '50%',
  border: `3px solid ${colorsV2.gray20}`,
  borderTopColor: colorsV2.gray80,
  animation: 'sat-spin 1s linear infinite',
};
