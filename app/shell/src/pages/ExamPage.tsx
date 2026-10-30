// ExamPage — student flow /exam/:id (T4): hiển thị đề → chọn đáp án → nộp → xem kết quả.
// Nguồn dữ liệu: exams-svc qua exam-api.ts (contract exams.yaml v0.2.0 — T3 mock).
// Dòng đời attempt (durable-accept §3.5): open → (submit 202 + handle) → pending →
// partial (exact xong, AI còn) → scored (poll GET /attempts/:id đến khi scored).
// Attempt là mock mở sẵn theo đề (mockAttemptId) — attempt thật (POST attempts) lands S3a.
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Icon,
  Input,
  Modal,
  Progress,
  RadioGroup,
  Result,
  Skeleton,
  Spinner,
  Statistic,
  Tag,
  useCountdown,
} from '@wakii/ui-kit';
import {
  ApiError,
  type ExamAnswer,
  type ExamForm,
  type ExamQuestion,
  type ExamAttempt,
  type ExamSemantic,
  fetchAttempt,
  fetchForm,
  flattenQuestions,
  submitAttempt,
} from '../exam-api';

/** Chu kỳ poll attempt khi đang pending/partial (ms). */
export const POLL_INTERVAL_MS = 1_000;

const SEMANTIC_LABEL: Record<ExamSemantic, string> = {
  'single-choice': 'Chọn một đáp án',
  'multi-choice': 'Chọn nhiều đáp án',
  'three-way': 'Đúng / Sai / Không đề cập',
  'select-per-statement': 'Chọn theo phát biểu',
  'text-blank': 'Điền vào chỗ trống',
  'select-into-blank': 'Chọn vào chỗ trống',
  'drag-pair': 'Ghép cặp',
  'ordered-list': 'Sắp xếp thứ tự',
  'record-audio': 'Ghi âm',
  categorize: 'Phân loại',
};

const THREE_WAY_OPTIONS = [
  { label: 'Đúng', value: 'true' },
  { label: 'Sai', value: 'false' },
  { label: 'Không đề cập', value: 'not-given' },
];

/** Semantics đã có renderer thật — phần còn lại rơi vào cảnh báo fallback. */
const RENDERED_SEMANTICS: ExamSemantic[] = [
  'single-choice',
  'multi-choice',
  'three-way',
  'text-blank',
  'record-audio',
];

function formatClock(totalSec: number): string {
  const m = Math.floor(Math.max(totalSec, 0) / 60);
  const s = Math.max(totalSec, 0) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Answer entry có nội dung thật (không đếm mảng rỗng / chuỗi rỗng). */
function hasAnswer(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null && value !== '';
}

function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-6">{children}</div>;
}

function FormMeta({ form }: { form: ExamForm }) {
  const { seconds } = useCountdown(form.durationSec);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Tag>{form.vertical.toUpperCase()}</Tag>
      <Tag>{form.level}</Tag>
      <Tag>{form.questionCount} câu</Tag>
      <Tag>
        <span className="flex items-center gap-1">
          <Icon name="clock" size={12} aria-hidden={true} />
          <span className="tabular-nums">{formatClock(seconds)}</span>
        </span>
      </Tag>
    </div>
  );
}

interface StatementEntry {
  statementId: string;
  value: string;
}

interface BlankEntry {
  blankId: string;
  text: string;
}

function threeWayOf(value: unknown): Map<string, string> {
  const entries = Array.isArray(value) ? (value as StatementEntry[]) : [];
  return new Map(entries.map((e) => [e.statementId, e.value]));
}

function blanksOf(value: unknown): Map<string, string> {
  const entries = Array.isArray(value) ? (value as BlankEntry[]) : [];
  return new Map(entries.map((e) => [e.blankId, e.text]));
}

/** 1 câu hỏi — renderer theo semantic (chỉ mock semantics có renderer thật). */
function QuestionBlock({
  number,
  question,
  value,
  onChange,
}: {
  number: number;
  question: ExamQuestion;
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  const q = question;
  return (
    <Card
      size="small"
      className="mb-3"
      title={
        <span className="flex items-center gap-2">
          <span className="text-body font-semibold text-ink">Câu {number}</span>
          <Tag>{SEMANTIC_LABEL[q.semantic] ?? q.semantic}</Tag>
        </span>
      }
    >
      {q.semantic === 'single-choice' && (
        <RadioGroup
          aria-label={`Câu ${number}`}
          value={typeof value === 'string' ? value : undefined}
          onChange={(next) => onChange(next)}
          options={(q.options ?? []).map((opt) => ({ label: String(opt.content), value: opt.key }))}
        />
      )}

      {q.semantic === 'multi-choice' && (
        <div className="flex flex-col gap-2" role="group" aria-label={`Câu ${number}`}>
          {(q.options ?? []).map((opt) => {
            const picked = Array.isArray(value) && (value as string[]).includes(opt.key);
            return (
              <Checkbox
                key={opt.key}
                checked={picked}
                onChange={(checked) => {
                  const cur = Array.isArray(value) ? [...(value as string[])] : [];
                  onChange(checked ? [...cur, opt.key] : cur.filter((k) => k !== opt.key));
                }}
              >
                {String(opt.content)}
              </Checkbox>
            );
          })}
        </div>
      )}

      {q.semantic === 'three-way' && (
        <div className="flex flex-col gap-3">
          {(q.statements ?? []).map((st, i) => (
            <div key={st.id} className="flex flex-col gap-1.5">
              <p className="text-body text-ink2">
                {i + 1}. {st.text}
              </p>
              <RadioGroup
                aria-label={`Phát biểu ${i + 1}`}
                value={threeWayOf(value).get(st.id)}
                onChange={(next) => {
                  const map = threeWayOf(value);
                  map.set(st.id, next);
                  onChange(
                    (q.statements ?? [])
                      .filter((s) => map.has(s.id))
                      .map((s) => ({ statementId: s.id, value: map.get(s.id) ?? '' })),
                  );
                }}
                options={THREE_WAY_OPTIONS}
              />
            </div>
          ))}
        </div>
      )}

      {q.semantic === 'text-blank' && (
        <div className="text-body leading-8 text-ink2">
          {(q.editorValue ?? []).map((para, pi) => (
            <p key={pi}>
              {para.children.map((node, ni) =>
                node.blank !== undefined ? (
                  <span key={ni} className="mx-1 inline-block w-32 align-middle">
                    <Input
                      size="small"
                      aria-label={`Ô trống ${q.blanks?.find((b) => b.id === node.blank)?.no ?? ni + 1}`}
                      value={blanksOf(value).get(node.blank ?? '') ?? ''}
                      onChange={(e) => {
                        const map = blanksOf(value);
                        map.set(node.blank ?? '', e.target.value);
                        onChange(
                          (q.blanks ?? [])
                            .filter((b) => map.has(b.id))
                            .map((b) => ({ blankId: b.id, text: map.get(b.id) ?? '' })),
                        );
                      }}
                    />
                  </span>
                ) : (
                  <span key={ni}>{node.text}</span>
                ),
              )}
            </p>
          ))}
          {/* Đề không mang editorValue → fallback danh sách ô điền theo blanks */}
          {(q.editorValue ?? []).length === 0 && (
            <div className="flex flex-col gap-2">
              {(q.blanks ?? []).map((b) => (
                <BlankRow blank={b} value={blanksOf(value).get(b.id) ?? ''} onChange={(text) => {
                  const map = blanksOf(value);
                  map.set(b.id, text);
                  onChange(
                    (q.blanks ?? [])
                      .filter((x) => map.has(x.id))
                      .map((x) => ({ blankId: x.id, text: map.get(x.id) ?? '' })),
                  );
                }} />
              ))}
            </div>
          )}
        </div>
      )}

      {q.semantic === 'record-audio' && (
        <div className="flex flex-col gap-2">
          <p className="text-body text-ink2">{q.promptRef}</p>
          <Alert
            type="info"
            variant="outlined"
            message="Câu ghi âm qua mic sẽ mở ở giai đoạn sau (media-svc) — hiện tại bỏ trống câu này; phần AI chấm mock vẫn chạy."
          />
        </div>
      )}

      {/* Semantics chưa có renderer (S3a-T2 registry) — khai báo thay vì im lặng */}
      {!RENDERED_SEMANTICS.includes(q.semantic) && (
        <Alert type="warning" variant="outlined" message={`Renderer cho '${q.semantic}' chưa hỗ trợ — câu này sẽ bị bỏ trống.`} />
      )}
    </Card>
  );
}

/** Fallback ô điền khi không có editorValue (tách component con cho gọn JSX). */
function BlankRow({ blank, value, onChange }: { blank: { id: string; no: number }; value: string; onChange: (text: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-body text-ink2">
      <span className="tabular-nums">{blank.no}.</span>
      <span className="w-40">
        <Input size="small" aria-label={`Ô trống ${blank.no}`} value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}

function FormView({ form }: { form: ExamForm }) {
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const submitMutation = useMutation({
    mutationFn: (vars: { attemptId: string; idempotencyKey: string; answers: ExamAnswer[] }) =>
      submitAttempt(vars.attemptId, vars.idempotencyKey, vars.answers),
    onSuccess: (_data, vars) => {
      // 202 + handle → view flip sang Scoring/Result qua attempt query (refetch ngay)
      void queryClient.invalidateQueries({ queryKey: ['exam-attempt', vars.attemptId] });
    },
    onError: (_err, vars) => {
      // 409 = attempt đã đóng từ phiên khác — kéo attempt mới nhất để flip view nếu đã scored
      void queryClient.invalidateQueries({ queryKey: ['exam-attempt', vars.attemptId] });
    },
  });

  const questions = useMemo(() => flattenQuestions(form), [form]);
  const answered = questions.filter((q) => hasAnswer(answers[q.uuid])).length;
  const submitError = submitMutation.error;

  // Offset đánh số câu chạy liên tục giữa các section
  const offsets = useMemo(() => {
    const acc: number[] = [];
    let total = 0;
    for (const s of form.sections) {
      acc.push(total);
      total += s.questions.length;
    }
    return acc;
  }, [form]);

  function doSubmit() {
    const payload: ExamAnswer[] = Object.entries(answers)
      .filter(([, v]) => hasAnswer(v))
      .map(([questionUuid, value]) => ({ questionUuid, value }));
    submitMutation.mutate({ attemptId: form.mockAttemptId, idempotencyKey: crypto.randomUUID(), answers: payload });
  }

  return (
    <>
      <Card
        title={<h1 className="text-h2 font-semibold text-ink">{form.title}</h1>}
        extra={<FormMeta form={form} />}
      >
        <Alert
          type="info"
          variant="outlined"
          message="Đề mock (T3): nộp bài được chấm 2 pha — tự động sau ~1s, câu ghi âm chờ AI thêm ~2s. Mỗi đề có một attempt mock mở sẵn."
        />
      </Card>

      {form.sections.map((section, si) => (
        <section key={section.id} className="mt-5" aria-label={section.title}>
          <h2 className="mb-3 text-h3 font-semibold text-ink">{section.title}</h2>
          {section.questions.map((q, qi) => (
            <QuestionBlock
              key={q.uuid}
              number={offsets[si] + qi + 1}
              question={q}
              value={answers[q.uuid]}
              onChange={(next) => setAnswers((prev) => ({ ...prev, [q.uuid]: next }))}
            />
          ))}
        </section>
      ))}

      {submitError && (
        <Alert
          type="error"
          variant="outlined"
          className="mt-3"
          message={
            isApiError(submitError) && submitError.status === 409
              ? 'Bài thi này đã được nộp từ một phiên khác.'
              : isApiError(submitError) && submitError.status === 401
                ? 'Phiên đăng nhập hết hạn — vui lòng đăng nhập lại.'
                : submitError.message
          }
        />
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-s2 p-4">
        <span className="text-body text-ink2">
          Đã trả lời <span className="font-semibold text-ink">{answered}</span>/{questions.length} câu — câu bỏ trống
          nhận 0 điểm.
        </span>
        <Button
          type="primary"
          icon={<Icon name="check-circle" size={14} aria-hidden={true} />}
          loading={submitMutation.isPending}
          disabled={submitMutation.isPending}
          onClick={() => setConfirmOpen(true)}
        >
          Nộp bài
        </Button>
      </div>

      <Modal
        open={confirmOpen}
        title="Nộp bài?"
        okText="Nộp bài"
        cancelText="Tiếp tục làm"
        confirmLoading={submitMutation.isPending}
        onOk={doSubmit}
        onCancel={() => setConfirmOpen(false)}
      >
        <p className="text-body text-ink2">
          Bạn đã trả lời {answered}/{questions.length} câu. Sau khi nộp, bài không thể sửa — server chấm tự động rồi
          trả kết quả.
        </p>
      </Modal>
    </>
  );
}

function ScoringView({ attempt }: { attempt: ExamAttempt }) {
  return (
    <PageContainer>
      <Card className="text-center">
        <div className="flex flex-col items-center gap-3 py-6">
          <Spinner size="large" label="Đang chấm bài" />
          <p className="text-h3 font-semibold text-ink">
            {attempt.status === 'partial' ? 'Đã chấm phần tự động — đang chờ AI chấm câu ghi âm…' : 'Đã nhận bài — đang chấm…'}
          </p>
          <p className="text-meta text-ink3">
            Mã nộp bài: <code className="text-ink2">{attempt.submissionId}</code>
          </p>
        </div>
      </Card>
    </PageContainer>
  );
}

function ResultView({ form, attempt }: { form: ExamForm; attempt: ExamAttempt }) {
  const result = attempt.result;
  const questions = useMemo(() => flattenQuestions(form), [form]);
  const byUuid = useMemo(
    () => new Map((result?.perQuestion ?? []).map((r) => [r.questionUuid, r])),
    [result],
  );
  const percent = result && result.maxScore > 0 ? Math.round((result.rawScore / result.maxScore) * 100) : 0;

  return (
    <PageContainer>
      <Card
        title={<h1 className="text-h2 font-semibold text-ink">Kết quả — {form.title}</h1>}
        extra={<Tag>{attempt.status === 'scored' ? 'Đã chấm xong' : attempt.status}</Tag>}
      >
        {result ? (
          <>
            <div className="flex flex-wrap items-center gap-8">
              <Statistic title="Điểm" value={result.rawScore} suffix={`/ ${result.maxScore}`} />
              <div className="min-w-48 flex-1">
                <Progress percent={percent} ariaLabel="Tiến độ điểm" status={percent === 100 ? 'success' : 'normal'} />
              </div>
            </div>
            <ol className="mt-5 flex flex-col gap-2">
              {questions.map((q, i) => {
                const r = byUuid.get(q.uuid);
                const badge =
                  r?.correct === true ? (
                    <Badge status="success" text="Đúng" />
                  ) : r?.correct === false ? (
                    <Badge status="error" text="Sai" />
                  ) : (
                    <Badge status="processing" text="Chờ AI" />
                  );
                return (
                  <li
                    key={q.uuid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-s1 px-3 py-2"
                  >
                    <span className="text-body text-ink2">
                      Câu {i + 1} — {SEMANTIC_LABEL[q.semantic] ?? q.semantic}
                    </span>
                    <span className="flex items-center gap-2">
                      {badge}
                      <span className="text-meta tabular-nums text-ink3">
                        {r?.score ?? 0}/{r?.maxScore ?? 1}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 text-meta text-ink3">
              Nộp lúc {attempt.submittedAt ?? '—'} · chấm xong {attempt.scoredAt ?? '—'} · mã nộp bài{' '}
              <code className="text-ink2">{attempt.submissionId}</code>
            </p>
          </>
        ) : (
          <Alert type="warning" variant="outlined" message="Attempt đã chấm xong nhưng chưa có dữ liệu kết quả." />
        )}
        <div className="mt-5">
          <Link to="/">
            <Button type="default">Về trang chủ</Button>
          </Link>
        </div>
      </Card>
    </PageContainer>
  );
}

export function ExamPage() {
  const { id = '' } = useParams<{ id: string }>();

  const formQuery = useQuery({
    queryKey: ['exam-form', id],
    queryFn: () => fetchForm(id),
    enabled: id !== '',
    retry: false,
  });

  const form = formQuery.data;
  const attemptId = form?.mockAttemptId;

  // Attempt poll — chỉ refetch định kỳ khi đang pending/partial; open/scored đứng yên.
  const attemptQuery = useQuery({
    queryKey: ['exam-attempt', attemptId],
    queryFn: () => fetchAttempt(attemptId!),
    enabled: !!attemptId,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'pending' || status === 'partial' ? POLL_INTERVAL_MS : false;
    },
  });

  if (formQuery.isPending) {
    return (
      <PageContainer>
        <Card loading />
        <Skeleton variant="text" count={4} className="mt-4" />
      </PageContainer>
    );
  }

  if (formQuery.isError || !form) {
    const err = formQuery.error;
    if (isApiError(err) && err.status === 404) {
      return (
        <PageContainer>
          <Result
            status="404"
            title="Không tìm thấy đề thi"
            subTitle={`formId: ${id}`}
            extra={
              <Link to="/">
                <Button type="primary">Về trang chủ</Button>
              </Link>
            }
          />
        </PageContainer>
      );
    }
    return (
      <PageContainer>
        <Alert
          type="error"
          variant="outlined"
          message={err instanceof Error ? err.message : 'Không tải được đề thi.'}
        />
        <div className="mt-3">
          <Button onClick={() => void formQuery.refetch()}>Thử lại</Button>
        </div>
      </PageContainer>
    );
  }

  const status = attemptQuery.data?.status ?? 'open';
  if (status === 'scored' && attemptQuery.data) {
    return <ResultView form={form} attempt={attemptQuery.data} />;
  }
  if ((status === 'pending' || status === 'partial') && attemptQuery.data) {
    return <ScoringView attempt={attemptQuery.data} />;
  }
  return (
    <PageContainer>
      <FormView form={form} />
    </PageContainer>
  );
}
