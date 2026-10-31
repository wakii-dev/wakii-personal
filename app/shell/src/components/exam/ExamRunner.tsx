// ExamRunner — vòng làm bài (WEAVER port doltech DoTestSubmission /
// ReadingTestSubmission / ListeningTestSubmission).
// Layout: top bar (ExamTopBar) + content (2-pane reading | 1-cột listening,
// max-width 1016, bg gray10) + bottom nav (palette bar + prev/next).
// State model per doltech: currentSectionIndex + currentQuestionIndex per
// section, answers map (renderer shape), markedForReview flags, palette chips
// (unanswered/answered/current), timer per section (reading=countdown +
// ProgressBarCircular, listening=count-up), time-up → TimeUpModal 15s →
// auto-submit, resume → ContinueModal (draft localStorage — thay
// updateUserTestProgress của doltech khi wakii chưa có progress API).
// API contract giữ nguyên ExamPage cũ: submit qua onSubmit(ExamAnswer[]) —
// caller (ExamPage) chạy submitAttempt + poll attempt.
import { QuestionRenderer } from '@wakii/fe-shared/question/renderers';
import type { AnyQuestion } from '@wakii/fe-shared/question';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { Modal } from '@wakii/ui-kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ExamAnswer, ExamForm } from '../../exam-api';
import { BottomNav } from './BottomNav';
import { ContinueModal } from './ContinueModal';
import { ExamTimerDisplay, ExamTopBar } from './ExamTopBar';
import { QuestionPalette } from './QuestionPalette';
import { ReadingTwoPane } from './ReadingTwoPane';
import { TimeUpModal } from './TimeUpModal';
import { clearExamDraft, loadExamDraft, saveExamDraft, type ExamDraft } from './examDraft';
import {
  SECTION_LABEL,
  buildSubmitPayload,
  countAnswered,
  flattenWithOffsets,
  hasAnswer,
  sectionDurationsSec,
  sectionSkillOf,
  toRendererValue,
  type SectionSkill,
} from './examModel';
import { useExamTimer } from './useExamTimer';

/** Nhãn hướng dẫn per-semantic — giữ nguyênExamPage cũ (di chuyển từ page sang runner). */
const SEMANTIC_LABEL: Record<string, string> = {
  'single-choice': 'Chọn một đáp án',
  'multi-choice': 'Chọn nhiều đáp án',
  'three-way': 'Đúng / Sai / Không đề cập',
  'select-per-statement': 'Nối phát biểu với lựa chọn',
  'text-blank': 'Điền vào chỗ trống',
  'select-into-blank': 'Chọn vào chỗ trống',
  'drag-pair': 'Ghép cặp',
  'ordered-list': 'Sắp xếp thứ tự',
  'record-audio': 'Ghi âm',
  categorize: 'Phân loại',
};

export interface ExamRunnerProps {
  form: ExamForm;
  /** Mutation đang chạy — khoá nav + nút nộp. */
  submitting: boolean;
  /** Submit với payload contract-shape (idempotency do caller sinh). */
  onSubmit: (answers: ExamAnswer[]) => void;
  /** Thoát (nút X topbar) — điều hướng về home. */
  onQuit: () => void;
  userName?: string;
  /** Alert lỗi submit — render ngay dưới topbar. */
  banner?: ReactNode;
}

function initialDraftState(form: ExamForm) {
  const draft = loadExamDraft(form.id);
  if (!draft) {
    return { draft: null as ExamDraft | null, sectionIndex: 0, questionIndex: 0, answers: {}, flags: {} };
  }
  const sectionIndex = Math.min(Math.max(draft.sectionIndex, 0), Math.max(form.sections.length - 1, 0));
  const lastQuestionIndex = Math.max((form.sections[sectionIndex]?.questions.length ?? 1) - 1, 0);
  const questionIndex = Math.min(Math.max(draft.questionIndex, 0), lastQuestionIndex);
  // answers draft là renderer-shape; toRendererValue idempotent (pass-through)
  const semanticByUuid = new Map(
    form.sections.flatMap((s) => s.questions.map((q) => [q.uuid, q.semantic] as const)),
  );
  const answers: Record<string, unknown> = {};
  for (const [uuid, value] of Object.entries(draft.answers)) {
    const semantic = semanticByUuid.get(uuid);
    if (semantic) answers[uuid] = toRendererValue(semantic, value);
  }
  return { draft, sectionIndex, questionIndex, answers, flags: draft.flags ?? {} };
}

export function ExamRunner({ form, submitting, onSubmit, onQuit, userName, banner }: ExamRunnerProps) {
  const boot = useMemo(() => initialDraftState(form), [form]);
  const [draft] = useState(boot.draft);
  const [started, setStarted] = useState(false);
  const [sectionIndex, setSectionIndex] = useState(boot.sectionIndex);
  const [questionIndex, setQuestionIndex] = useState(boot.questionIndex);
  const [answers, setAnswers] = useState<Record<string, unknown>>(boot.answers);
  const [flags, setFlags] = useState<Record<string, boolean>>(boot.flags);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timeUpOpen, setTimeUpOpen] = useState(false);

  const flat = useMemo(() => flattenWithOffsets(form), [form]);
  const durations = useMemo(() => sectionDurationsSec(form), [form]);
  const skills = useMemo<SectionSkill[]>(() => form.sections.map(sectionSkillOf), [form]);
  const sectionIds = useMemo(() => form.sections.map((s) => s.id), [form]);

  const currentSection = form.sections[sectionIndex] ?? form.sections[0]!;
  const currentSkill = skills[sectionIndex] ?? 'reading';
  const currentQuestion =
    currentSection.questions[Math.min(questionIndex, currentSection.questions.length - 1)];

  // remaining countdown theo section — resume nạp từ draft, update mỗi tick
  const remainingRef = useRef<Record<string, number>>({ ...(draft?.remainingBySection ?? {}) });

  const timer = useExamTimer({
    direction: currentSkill === 'reading' ? 'backward' : 'forward',
    durationSec: durations[sectionIndex] ?? form.durationSec,
    onTimeUp: () => setTimeUpOpen(true),
  });
  const timerRef = useRef(timer);
  timerRef.current = timer;

  // Đổi section / bắt đầu → reset timer mốc mới (doltech: timer per section)
  useEffect(() => {
    if (!started) return;
    const skill = skills[sectionIndex] ?? 'reading';
    const sectionId = sectionIds[sectionIndex] ?? '';
    const initial =
      skill === 'reading'
        ? (remainingRef.current[sectionId] ?? durations[sectionIndex] ?? form.durationSec)
        : 0;
    timerRef.current.reset(initial);
    timerRef.current.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionIndex, started]);

  // Track remaining mỗi tick (chỉ countdown section) cho draft
  useEffect(() => {
    if (started && currentSkill === 'reading') {
      remainingRef.current[currentSection.id] = timer.seconds;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.seconds]);

  // Autosave draft (best-effort) — doltech useFullTestAutoSave
  useEffect(() => {
    if (!started || timeUpOpen) return;
    saveExamDraft({
      formId: form.id,
      answers,
      flags,
      sectionIndex,
      questionIndex,
      remainingBySection: { ...remainingRef.current },
      savedAt: Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, timeUpOpen, answers, flags, sectionIndex, questionIndex, timer.seconds]);

  // ── Palette data ────────────────────────────────────────────────────────────
  const paletteSections = useMemo(() => {
    let no = 1;
    return form.sections.map((section, si) => {
      const questions = section.questions.map((q, qi) => ({
        no: no++,
        uuid: q.uuid,
        answered: hasAnswer(answers[q.uuid]),
        flagged: flags[q.uuid] === true,
        current: si === sectionIndex && qi === questionIndex,
      }));
      const skill = skills[si] ?? 'reading';
      return {
        key: section.id,
        label: `${SECTION_LABEL[skill]} ${si + 1}`,
        questions,
      };
    });
  }, [form, answers, flags, sectionIndex, questionIndex, skills]);

  const answeredInSection = paletteSections[sectionIndex]?.questions.filter((q) => q.answered).length ?? 0;
  const answeredTotal = countAnswered(flat, answers);

  // ── Navigation (ButtonQuestionNavigation port) ─────────────────────────────
  const prevLabel =
    questionIndex > 0
      ? 'Câu trước'
      : sectionIndex > 0
        ? `${SECTION_LABEL[skills[sectionIndex - 1] ?? 'reading']} ${sectionIndex}`
        : null;
  const isLastQuestionOfSection =
    questionIndex >= currentSection.questions.length - 1;
  const isLastSection = sectionIndex >= form.sections.length - 1;
  const nextLabel = !isLastQuestionOfSection
    ? 'Câu sau'
    : !isLastSection
      ? `${SECTION_LABEL[skills[sectionIndex + 1] ?? 'reading']} ${sectionIndex + 2}`
      : 'Nộp bài';
  const isSubmitStep = isLastQuestionOfSection && isLastSection;

  const goTo = useCallback(
    (si: number, qi: number) => {
      const section = form.sections[si];
      if (!section) return;
      setSectionIndex(si);
      setQuestionIndex(Math.min(Math.max(qi, 0), section.questions.length - 1));
    },
    [form],
  );

  const handlePrev = () => {
    if (questionIndex > 0) setQuestionIndex(questionIndex - 1);
    else if (sectionIndex > 0) goTo(sectionIndex - 1, form.sections[sectionIndex - 1]!.questions.length - 1);
  };
  const handleNext = () => {
    if (isSubmitStep) {
      setConfirmOpen(true);
      return;
    }
    if (!isLastQuestionOfSection) setQuestionIndex(questionIndex + 1);
    else goTo(sectionIndex + 1, 0);
  };

  // ── Submit ──────────────────────────────────────────────────────────────────
  const doSubmit = useCallback(() => {
    clearExamDraft(form.id);
    onSubmit(buildSubmitPayload(flat, answers));
  }, [form.id, onSubmit, flat, answers]);

  const submitNow = useCallback(() => {
    setConfirmOpen(false);
    doSubmit();
  }, [doSubmit]);

  // Time-up → 15s modal → auto-submit (doltech TimeUpModal onTimeout)
  const handleTimeUpTimeout = useCallback(() => {
    setTimeUpOpen(false);
    doSubmit();
  }, [doSubmit]);

  // ── Continue / start (ContinueOrStartoverModal port) ────────────────────────
  const hasProgress =
    draft !== null && (Object.keys(draft.answers ?? {}).length > 0 || draft.sectionIndex > 0 || draft.questionIndex > 0);
  const remainingTotalSec = form.sections.reduce((acc, section, si) => {
    const skill = skills[si] ?? 'reading';
    if (skill !== 'reading') return acc + (durations[si] ?? 0);
    return acc + (remainingRef.current[section.id] ?? durations[si] ?? 0);
  }, 0);

  const handleContinue = () => setStarted(true);
  const handleStartOver = () => {
    clearExamDraft(form.id);
    remainingRef.current = {};
    setAnswers({});
    setFlags({});
    setSectionIndex(0);
    setQuestionIndex(0);
    setStarted(true);
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  const sectionFirstNo = flat.find((f) => f.sectionIndex === sectionIndex)?.no ?? 1;
  const sectionLastNo = [...flat].reverse().find((f) => f.sectionIndex === sectionIndex)?.no ?? 1;

  const passagePane = (
    <article style={{ maxWidth: 720 }}>
      <h2
        style={{
          margin: '0 0 12px',
          fontSize: 20,
          lineHeight: '28px',
          fontWeight: 600,
          color: colorsV2.neutral180,
        }}
      >
        {currentSection.title}
      </h2>
      <p style={{ margin: '0 0 12px', fontSize: 16, lineHeight: '24px', color: colorsV2.neutral140 }}>
        Questions {sectionFirstNo}–{sectionLastNo}
      </p>
      <p style={{ margin: 0, fontSize: 16, lineHeight: '28px', color: colorsV2.neutralPrimary }}>
        Đọc kỹ phần nội dung của phần thi này và trả lời các câu hỏi{' '}
        {sectionFirstNo}–{sectionLastNo}. Nội dung passage đầy đủ theo đúng đề
        gốc sẽ được phát kèm khi contract bổ sung trường passage (hiện form mock
        chỉ mang metadata + câu hỏi).
      </p>
    </article>
  );

  const questionPane = (
    <div style={{ padding: '20px 0', maxWidth: 1016, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 12,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 40,
            height: 40,
            padding: '0 8px',
            borderRadius: 10,
            border: `1px solid ${colorsV2.neutral40}`,
            backgroundColor: colorsV2.white100,
            color: colorsV2.black80,
            fontWeight: 700,
            fontSize: 16,
          }}
        >
          {flat.find((f) => f.sectionIndex === sectionIndex && f.questionIndex === questionIndex)?.no ?? 1}
        </span>
        <span
          style={{
            fontSize: 16,
            lineHeight: '24px',
            fontWeight: 600,
            color: colorsV2.neutralPrimary,
          }}
        >
          {SEMANTIC_LABEL[currentQuestion?.semantic ?? ''] ?? currentQuestion?.semantic}
        </span>
        <button
          type="button"
          aria-pressed={flags[currentQuestion?.uuid ?? ''] === true}
          aria-label="Đánh dấu xem lại"
          onClick={() =>
            currentQuestion &&
            setFlags((prev) => ({ ...prev, [currentQuestion.uuid]: !prev[currentQuestion.uuid] }))
          }
          style={{
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 32,
            padding: '0 12px',
            borderRadius: 8,
            cursor: 'pointer',
            border: `1px solid ${
              flags[currentQuestion?.uuid ?? ''] ? colorsV2.primary100 : colorsV2.neutral40
            }`,
            backgroundColor: flags[currentQuestion?.uuid ?? ''] ? colorsV2.primary10 : colorsV2.white100,
            color: flags[currentQuestion?.uuid ?? ''] ? colorsV2.primary100 : colorsV2.neutral140,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          Đánh dấu
        </button>
      </div>
      {currentQuestion && (
        <QuestionRenderer
          question={currentQuestion as unknown as AnyQuestion}
          value={answers[currentQuestion.uuid]}
          onChange={(next) =>
            setAnswers((prev) => ({ ...prev, [currentQuestion.uuid]: next }))
          }
          disabled={submitting || timeUpOpen}
        />
      )}
      {/* Đề không render được câu hiện tại (edge dữ liệu) — fallback giữ nhãn */}
      {!currentQuestion && (
        <p style={{ color: colorsV2.neutralSecondary }}>Không có câu hỏi ở vị trí này.</p>
      )}
    </div>
  );

  const content =
    currentSkill === 'reading' ? (
      <ReadingTwoPane passage={passagePane}>{questionPane}</ReadingTwoPane>
    ) : (
      // ListeningTestSubmission port: 1 cột giữa, max-width 1016, bg gray10
      <section style={{ height: '100%', overflow: 'auto', backgroundColor: colorsV2.gray10 }}>
        <div style={{ maxWidth: 1016, margin: '0 auto', padding: '16px 12px 20px' }}>
          <div
            style={{
              backgroundColor: colorsV2.white100,
              borderRadius: 16,
              padding: '8px 20px 20px',
            }}
          >
            {questionPane}
          </div>
        </div>
      </section>
    );

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateRows: 'auto auto 1fr auto',
        height: '100%',
        minHeight: 0,
        backgroundColor: colorsV2.white100,
      }}
    >
      <ExamTopBar
        headline={form.title}
        subtitle={`${SECTION_LABEL[currentSkill]} ${sectionIndex + 1} · ${currentSection.title}`}
        timer={
          <ExamTimerDisplay
            seconds={timer.seconds}
            progress={timer.progress}
            label={currentSkill === 'reading' ? 'Thời gian còn lại' : 'Thời gian đã trôi'}
          />
        }
        userName={userName}
        onQuit={onQuit}
      />
      {banner}
      <div style={{ minHeight: 0 }}>{content}</div>
      <BottomNav
        sectionLabel={`${SECTION_LABEL[currentSkill]} ${sectionIndex + 1}`}
        answeredInSection={answeredInSection}
        totalInSection={currentSection.questions.length}
        prevLabel={prevLabel}
        nextLabel={nextLabel}
        isSubmit={isSubmitStep}
        disabled={submitting}
        paletteOpen={paletteOpen}
        onTogglePalette={() => setPaletteOpen((v) => !v)}
        onPrev={handlePrev}
        onNext={handleNext}
        palettePanel={
          <QuestionPalette sections={paletteSections} currentSectionIndex={sectionIndex} onSelect={goTo} />
        }
      >
        <QuestionPalette
          sections={paletteSections}
          currentSectionIndex={sectionIndex}
          onSelect={(si, qi) => goTo(si, qi)}
          variant="bar"
        />
      </BottomNav>

      {/* Confirm nộp — copy giữ nguyên ExamPage cũ */}
      <Modal
        open={confirmOpen}
        title="Nộp bài?"
        okText="Nộp bài"
        cancelText="Tiếp tục làm"
        confirmLoading={submitting}
        onOk={submitNow}
        onCancel={() => setConfirmOpen(false)}
      >
        <p style={{ margin: 0 }}>
          Bạn đã trả lời {answeredTotal}/{flat.length} câu. Sau khi nộp, bài không
          thể sửa — server chấm tự động rồi trả kết quả.
        </p>
      </Modal>

      <TimeUpModal open={timeUpOpen} onTimeout={handleTimeUpTimeout} />

      {!started && (
        <ContinueModal
          open
          mode={hasProgress ? 'resume' : 'start'}
          remainingQuestions={flat.length - answeredTotal}
          remainingMinutes={hasProgress ? Math.floor(remainingTotalSec / 60) : undefined}
          loading={false}
          onContinue={handleContinue}
          onStartOver={handleStartOver}
        />
      )}
    </div>
  );
}
