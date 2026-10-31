// Tab 'Mid-final AI marking' — port 1:1 doltech mid-final-test AI streaming marking
// (components/ResultEssayChatGPT.tsx + MarkingOverall + MarkingContentStreaming +
// MarkingComment + utils/DiffViewer — AI chấm IELTS Writing Task 2):
//   • Chọn bài trong queue → 'Chấm bằng AI' → streaming mock (setInterval seeded progress,
//     KHÔNG gọi API thật — doltech stream qua GraphQL subscription streamMarkingWriting*):
//     tiến trình % theo thứ tự TR → CC → LR → GRA → Overall → Comments (parity subscription
//     order), kết quả từng phần xuất hiện dần (MarkingContentStreaming port).
//   • Kết quả: Overall panel (criteria scores + Band score + feedback + Major Corrections +
//     Improvement Suggestions + Positive Aspects — MarkingOverall) · Comment carousel
//     (Comment n/N prev/next + original→corrected + explanation — MarkingComment/DiffViewer)
//     · Task + Essay side panels (PanelToggle port) · 'Chấm bài mới'.
//   • GV override: sau khi AI xong — sửa band từng tiêu chí + overall + ghi chú →
//     'Xác nhận điểm GV' lưu final (TEACHER_CONFIRMED).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, InputNumber, Progress, Select, Tag, Textarea } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  AI_CRITERIA_PANELS,
  AI_MARKING_QUEUE,
  AI_STREAM_STEPS,
  type AiCriteriaName,
  type AiMarkingQueueItem,
} from '../../data/marking-ai.js';

const TICKS_PER_STEP = 8;

export interface AiMarkingTabProps {
  /** Queue override cho test/standalone — mặc định mock AI_MARKING_QUEUE. */
  items?: AiMarkingQueueItem[];
  /** Interval 1 tick progress (ms) — mock streaming; test truyền nhỏ. */
  intervalMs?: number;
}

interface StreamState {
  stepIndex: number;
  /** 0–100 trong step hiện tại. */
  stepPercent: number;
}

export function AiMarkingTab({ items: itemsProp, intervalMs = 150 }: AiMarkingTabProps) {
  const [store, setStore] = useState<AiMarkingQueueItem[]>(itemsProp ?? AI_MARKING_QUEUE);
  const items = itemsProp ?? store;
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '');
  const selected = items.find((i) => i.id === selectedId) ?? items[0];
  const [stream, setStream] = useState<StreamState | null>(null);
  const [commentIndex, setCommentIndex] = useState(0);
  const [override, setOverride] = useState<{
    overallBand: number | null;
    criteria: Partial<Record<AiCriteriaName, number | null>>;
    note: string;
  }>({ overallBand: null, criteria: {}, note: '' });
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const doneSteps = useMemo(() => {
    if (!stream) {
      return selected?.status === 'WAITING' ? [] : AI_STREAM_STEPS.map((s) => s.key);
    }
    return AI_STREAM_STEPS.slice(0, stream.stepIndex).map((s) => s.key);
  }, [stream, selected]);

  // Streaming mock — setInterval tiến % từng step, xong step chuyển step kế
  // (seeded: cùng 1 thứ tự/nhịp mỗi lần chạy, không random).
  useEffect(() => {
    if (!stream) {
      return;
    }
    timerRef.current = setInterval(() => {
      setStream((prev) => {
        if (!prev) {
          return prev;
        }
        const nextPercent = prev.stepPercent + 100 / TICKS_PER_STEP;
        if (nextPercent < 100) {
          return { ...prev, stepPercent: nextPercent };
        }
        if (prev.stepIndex + 1 >= AI_STREAM_STEPS.length) {
          return null;
        }
        return { stepIndex: prev.stepIndex + 1, stepPercent: 0 };
      });
    }, intervalMs);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [stream !== null, intervalMs, selectedId]);

  // Stream xong (stream = null sau bước cuối) → bài chuyển AI_DONE (idempotent).
  useEffect(() => {
    if (!stream && selected?.status === 'STREAMING') {
      setStore((itemsPrev) =>
        itemsPrev.map((i) =>
          i.id === selected.id && i.status === 'STREAMING' ? { ...i, status: 'AI_DONE' as const } : i,
        ),
      );
    }
  }, [stream, selected]);

  const startMarking = () => {
    if (!selected || stream) {
      return;
    }
    setStore((prev) => prev.map((i) => (i.id === selected.id ? { ...i, status: 'STREAMING' as const } : i)));
    setCommentIndex(0);
    setOverride({ overallBand: null, criteria: {}, note: '' });
    setStream({ stepIndex: 0, stepPercent: 0 });
  };

  const resetMarking = () => {
    setStream(null);
    setCommentIndex(0);
    setOverride({ overallBand: null, criteria: {}, note: '' });
    setStore((prev) => prev.map((i) => (i.id === selected.id ? { ...i, status: 'WAITING' as const, teacherOverride: undefined } : i)));
  };

  const confirmOverride = () => {
    if (!selected || override.overallBand == null) {
      return;
    }
    setStore((prev) =>
      prev.map((i) =>
        i.id === selected.id
          ? {
              ...i,
              status: 'TEACHER_CONFIRMED' as const,
              teacherOverride: {
                overallBand: override.overallBand ?? i.result.overall.score,
                criteriaBands: Object.fromEntries(
                  Object.entries(override.criteria).filter(([, v]) => v != null),
                ) as Partial<Record<AiCriteriaName, number>>,
                note: override.note,
                confirmedAt: new Date().toISOString(),
              },
            }
          : i,
      ),
    );
  };

  const totalPercent = stream
    ? Math.min(
        100,
        Math.round(((stream.stepIndex + stream.stepPercent / 100) / AI_STREAM_STEPS.length) * 100),
      )
    : 100;
  const currentStep = stream ? AI_STREAM_STEPS[stream.stepIndex] : null;
  const isDone = selected != null && (selected.status === 'AI_DONE' || selected.status === 'TEACHER_CONFIRMED');
  const overallScore = selected?.teacherOverride?.overallBand ?? selected?.result.overall.score;
  const criteriaScore = (name: AiCriteriaName) =>
    selected?.teacherOverride?.criteriaBands[name] ??
    selected?.result.criteria.find((c) => c.name === name)?.score;
  const canPrev = commentIndex > 0;
  const canNext = selected ? commentIndex < selected.result.corrections.length - 1 : false;

  return (
    <div className="mk-ai" data-testid="marking-tab-ai-marking">
      <div className="mk-ai-toolbar">
        <Select
          ariaLabel="Chọn bài chấm AI"
          options={items.map((i) => ({ label: `${i.studentName} — ${i.testName}`, value: i.id }))}
          value={selected?.id}
          onChange={(value) => {
            setSelectedId(String(value));
            setStream(null);
            setCommentIndex(0);
          }}
        />
        {!isDone && !stream && (
          <button
            type="button"
            className="mk-btn-primary"
            onClick={startMarking}
            disabled={!selected}
          >
            Chấm bằng AI
          </button>
        )}
        {stream && (
          <span className="mk-ai-streaming-label" role="status">
            AI đang chấm: {currentStep?.label}… ({totalPercent}%)
          </span>
        )}
        {isDone && (
          <button type="button" className="mk-btn-secondary" onClick={resetMarking}>
            Chấm bài mới
          </button>
        )}
      </div>

      {stream && (
        <div className="mk-ai-progress" data-testid="marking-ai-progress">
          <Progress percent={totalPercent} ariaLabel="Tiến trình chấm AI" showInfo />
          <ul className="mk-ai-steps">
            {AI_STREAM_STEPS.map((step, index) => {
              const state = doneSteps.includes(step.key)
                ? 'done'
                : index === stream.stepIndex
                  ? 'current'
                  : 'pending';
              return (
                <li key={step.key} className={`mk-ai-step ${state}`}>
                  <span aria-hidden className="mk-ai-step-dot" />
                  <span>{step.label}</span>
                  <span className="mk-ai-step-state">
                    {state === 'done' ? 'Xong' : state === 'current' ? `${Math.round(stream.stepPercent)}%` : 'Đợi'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {selected && (stream || isDone) && (
        <div className="mk-ai-result">
          {/* Criteria panels — MarkingContentStreaming port: kết quả từng phần xuất hiện
              dần theo thứ tự stream (panel render khi step của nó xong) */}
          <div className="mk-ai-criteria-grid">
            {AI_CRITERIA_PANELS.map(({ name, title }) => {
              if (!doneSteps.includes(name)) {
                return null;
              }
              const criterion = selected.result.criteria.find((c) => c.name === name);
              if (!criterion) {
                return null;
              }
              return (
                <section key={name} className="mk-ai-panel" aria-label={title.replace(':', '')}>
                  <h3 className="mk-ai-panel-title">{title}</h3>
                  <span className="mk-ai-band sm">Band score: {criteriaScore(name)?.toFixed(1)}</span>
                  <ul className="mk-ai-outline-list">
                    {criterion.feedback.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          {/* Overall panel — chỉ render khi step OVERALL xong (MarkingOverall port) */}
          {!doneSteps.includes('OVERALL') ? null : (
            <section className="mk-ai-panel" aria-label="Overall">
              <h3 className="mk-ai-panel-title">
                <Icon name="star" size={16} /> Overall:
                {selected.status === 'TEACHER_CONFIRMED' && (
                  <Tag className="mk-ai-override-tag">Đã ghi điểm GV</Tag>
                )}
              </h3>
              <div className="mk-ai-overall">
                <div className="mk-ai-criteria-bars">
                  {AI_CRITERIA_PANELS.map(({ name, title }) => (
                    <div key={name} className="mk-ai-criteria-bar">
                      <span className="mk-ai-criteria-name">{title.replace(':', '')}</span>
                      <Progress percent={((criteriaScore(name) ?? 0) / 9) * 100} showInfo={false} ariaLabel={`Band ${name}`} />
                      <span className="mk-ai-criteria-score">{(criteriaScore(name) ?? 0).toFixed(1)}</span>
                    </div>
                  ))}
                </div>
                <div className="mk-ai-overall-text">
                  <span className="mk-ai-band">
                    Band score: {overallScore?.toFixed(1)}
                    {selected.teacherOverride && (
                      <span className="mk-ai-band-ai"> (AI: {selected.result.overall.score.toFixed(1)})</span>
                    )}
                  </span>
                  <p className="mk-ai-feedback">{selected.result.overall.feedback}</p>
                  <OutlineSection title="Major Corrections" items={selected.result.overall.majorCorrections} />
                  <OutlineSection title="Improvement Suggestions" items={selected.result.overall.improvementSuggestions} />
                  <OutlineSection title="Positive Aspects" items={selected.result.overall.positiveAspects} />
                </div>
              </div>
            </section>
          )}

          {/* Comment carousel — render khi step CORRECTIONS xong (MarkingComment port) */}
          {!doneSteps.includes('CORRECTIONS') ? null : (
            <section className="mk-ai-panel" aria-label="Comments">
              <div className="mk-ai-comment-head">
                <h3 className="mk-ai-panel-title">
                  Comment {commentIndex + 1}
                  <span className="mk-ai-comment-total">/{selected.result.corrections.length}</span>
                </h3>
                <div className="mk-ai-comment-nav">
                  <button
                    type="button"
                    className="mk-btn-icon"
                    aria-label="Comment trước"
                    disabled={!canPrev}
                    onClick={() => setCommentIndex((i) => i - 1)}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="mk-btn-icon"
                    aria-label="Comment sau"
                    disabled={!canNext}
                    onClick={() => setCommentIndex((i) => i + 1)}
                  >
                    ›
                  </button>
                </div>
              </div>
              {selected.result.corrections[commentIndex] && (
                <div className="mk-ai-comment-body">
                  <p className="mk-diff-original">{selected.result.corrections[commentIndex].original}</p>
                  <p className="mk-diff-corrected">{selected.result.corrections[commentIndex].corrected}</p>
                  <p className="mk-cell-sub">{selected.result.corrections[commentIndex].explanation}</p>
                </div>
              )}
            </section>
          )}

          {/* GV override — sửa điểm AI (sau khi stream xong) */}
          {isDone && (
            <section className="mk-ai-panel" aria-label="Điểm GV">
              <h3 className="mk-ai-panel-title">Điểm GV chấm lại (override)</h3>
              <div className="mk-ai-override-grid">
                {AI_CRITERIA_PANELS.map(({ name, title }) => (
                  <label key={name} className="mk-ai-override-field">
                    <span className="mk-cell-sub">{title.replace(':', '')}</span>
                    <InputNumber
                      ariaLabel={`Band GV ${name}`}
                      min={0}
                      max={9}
                      step={0.5}
                      value={override.criteria[name] ?? criteriaScore(name) ?? 0}
                      onChange={(value) =>
                        setOverride((prev) => ({ ...prev, criteria: { ...prev.criteria, [name]: value } }))
                      }
                    />
                  </label>
                ))}
                <label className="mk-ai-override-field">
                  <span className="mk-cell-sub">Overall</span>
                  <InputNumber
                    ariaLabel="Band GV Overall"
                    min={0}
                    max={9}
                    step={0.5}
                    value={override.overallBand ?? selected.result.overall.score}
                    onChange={(value) => setOverride((prev) => ({ ...prev, overallBand: value }))}
                  />
                </label>
              </div>
              <Textarea
                aria-label="Ghi chú của GV"
                placeholder="Ghi chú cho bài chấm (tuỳ chọn)…"
                value={override.note}
                onChange={(e) => setOverride((prev) => ({ ...prev, note: e.target.value }))}
                rows={3}
              />
              <div className="mk-ai-override-actions">
                <button
                  type="button"
                  className="mk-btn-primary"
                  disabled={override.overallBand == null}
                  onClick={confirmOverride}
                >
                  Xác nhận điểm GV
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Task + Essay side panels — PanelToggle 'Task'/'Essay' port (mở sẵn) */}
      {selected && (
        <div className="mk-ai-side">
          <section className="mk-ai-panel" aria-label="Task">
            <h3 className="mk-ai-panel-title">Task</h3>
            <p className="mk-cell-sub">Nhập đề thi IELTS Writing Task 2</p>
            <p className="mk-ai-text">{selected.ieltsTask}</p>
          </section>
          <section className="mk-ai-panel" aria-label="Essay">
            <h3 className="mk-ai-panel-title">Essay</h3>
            <p className="mk-cell-sub">
              Nhập bài làm IELTS Writing Task 2 (để tránh user spam nên minimum từ là 250)
            </p>
            <p className="mk-ai-text mk-ai-essay">{selected.essay}</p>
            <span className="mk-cell-sub">{selected.wordCount} từ</span>
          </section>
        </div>
      )}
    </div>
  );
}

function OutlineSection({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="mk-ai-outline">
      <span className="mk-ai-outline-title">{title}</span>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export const AI_MARKING_TAB_CSS = `
.mk-ai { display: grid; gap: 24px; min-width: 0; }
.mk-ai-toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mk-ai-toolbar > :first-child { min-width: 280px; }
.mk-ai-streaming-label { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.waveBlue60}; }
.mk-ai-progress { background: ${colorsV2.white100}; border-radius: 12px; padding: 16px 20px; display: grid; gap: 12px; }
.mk-ai-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.mk-ai-step { display: flex; align-items: center; gap: 8px; font-size: 14px; line-height: 20px; color: ${colorsV2.black60}; }
.mk-ai-step.current { color: ${colorsV2.black100}; font-weight: 500; }
.mk-ai-step.done { color: ${colorsV2.green100}; }
.mk-ai-step-dot { width: 6px; height: 6px; border-radius: 50%; background: ${colorsV2.gray40}; flex: none; }
.mk-ai-step.done .mk-ai-step-dot { background: ${colorsV2.green100}; }
.mk-ai-step.current .mk-ai-step-dot { background: ${colorsV2.waveBlue50}; }
.mk-ai-step-state { margin-left: auto; font-size: 12px; line-height: 20px; }
.mk-ai-result, .mk-ai-side { display: grid; gap: 24px; }
.mk-ai-criteria-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 24px; }
.mk-ai-panel { background: ${colorsV2.gray10}; border-radius: 12px; padding: 20px; display: grid; gap: 12px; align-content: start; }
.mk-ai-panel-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; display: inline-flex; align-items: center; gap: 8px; }
.mk-ai-override-tag { margin-left: 4px; }
.mk-ai-outline-list { margin: 0; padding-inline-start: 20px; display: grid; gap: 4px; }
.mk-ai-outline-list li { font-size: 14px; line-height: 20px; color: ${colorsV2.black80}; }
.mk-ai-overall { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 24px; }
.mk-ai-criteria-bars { display: grid; gap: 12px; align-content: start; }
.mk-ai-criteria-bar { display: grid; grid-template-columns: 32px minmax(0, 1fr) 32px; gap: 8px; align-items: center; }
.mk-ai-criteria-name { font-size: 12px; line-height: 16px; font-weight: 600; color: ${colorsV2.gray140}; }
.mk-ai-criteria-score { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.black100}; text-align: right; }
.mk-ai-band { font-size: 24px; line-height: 32px; font-weight: 600; color: ${colorsV2.waveBlue60}; }
.mk-ai-band.sm { font-size: 20px; line-height: 28px; }
.mk-ai-band-ai { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.mk-ai-feedback { margin: 0; font-size: 14px; line-height: 22px; color: ${colorsV2.black100}; white-space: pre-wrap; }
.mk-ai-outline { display: grid; gap: 6px; }
.mk-ai-outline-title { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.black100}; }
.mk-ai-outline ul { margin: 0; padding-inline-start: 20px; display: grid; gap: 4px; }
.mk-ai-outline li { font-size: 14px; line-height: 20px; color: ${colorsV2.black80}; }
.mk-ai-comment-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-bottom: 1px solid ${colorsV2.gray20}; padding-bottom: 12px; }
.mk-ai-comment-total { color: ${colorsV2.gray100}; font-weight: 500; }
.mk-ai-comment-nav { display: flex; gap: 8px; }
.mk-btn-icon { width: 32px; height: 32px; border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; border-radius: 8px; cursor: pointer; font-size: 18px; line-height: 1; color: ${colorsV2.gray140}; display: inline-flex; align-items: center; justify-content: center; }
.mk-btn-icon:disabled { color: ${colorsV2.gray40}; cursor: default; }
.mk-ai-comment-body { display: grid; gap: 8px; background: ${colorsV2.white100}; border-radius: 12px; padding: 16px; }
.mk-diff-original { margin: 0; font-size: 14px; line-height: 22px; color: ${colorsV2.red100}; text-decoration: line-through; }
.mk-diff-corrected { margin: 0; font-size: 14px; line-height: 22px; font-weight: 500; color: ${colorsV2.green100}; }
.mk-ai-override-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
.mk-ai-override-field { display: grid; gap: 4px; }
.mk-ai-override-actions { display: flex; justify-content: flex-end; }
.mk-ai-text { margin: 0; font-size: 14px; line-height: 22px; color: ${colorsV2.black100}; white-space: pre-wrap; }
.mk-ai-essay { max-height: 220px; overflow: auto; }
`;
