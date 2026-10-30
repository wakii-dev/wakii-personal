// steps.tsx — các step của wizard v1 (S3a-T3). Shared steps port TRƯỚC
// (deep-read: BasicInfo/Preview/PublishFor là literal clones legacy — §3.9):
//   BasicInfoStep     — title/description/skill/duration/level;
//   ExcelImportStep   — CẢ HAI behavior legacy sau config (k10 validate |
//                       g12 queue+poll) — engine từ question-editor;
//   ContentStep       — contentEditor switch (flat/section/speaking/writing/
//                       assembler) + editor registry + passage/script;
//   SelectExistingStep— pick câu có sẵn (valid-for-pick search);
//   PreviewStep       — render qua STUDENT renderer (@wakii/question) —
//                       WYSIWYG by construction;
//   PublishForStep    — target (cohort/user/listing) + gate status=approved
//                       (legacy-import: publish → approved, ADR-0019).
import { useState } from 'react';
import { Alert, Button, Card, EmptyState, Flex, Input, Segmented, Select, Tag, Textarea } from '@wakii/ui-kit';

import { isQuestionValid, parseQuestion, type AnyQuestion } from '@wakii/fe-shared/question';
import {
  registerAllEditors,
  resolveEditorForQuestion,
  runQueueImport,
  runValidateImport,
  type BasicInfo,
  type ResolvedWizardConfig,
  type RowError,
} from '@wakii/fe-shared/question-editor';
import { QuestionRenderer, registerAllRenderers } from '@wakii/fe-shared/question/renderers';
import { SEMANTICS } from '@wakii/fe-shared/question';
import type { ExcelImportApi } from '@wakii/fe-shared/question-editor';
import { PassageScriptEditor, type PassageDoc } from '@wakii/fe-shared/question-editor';

import type { SectionDraft } from './wizard-api';

registerAllRenderers();
registerAllEditors();

// ── BasicInfoStep ───────────────────────────────────────────────────────────

export function BasicInfoStep(props: {
  value: BasicInfo;
  market?: string;
  disabled?: boolean;
  onChange: (patch: Partial<BasicInfo>) => void;
}) {
  const { value, market, disabled, onChange } = props;
  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" align="center">
        <strong>Thông tin chung</strong>
        {market && <Tag>market: {market} (prop-set — 1 component set)</Tag>}
      </Flex>
      <Input
        aria-label="Tiêu đề section"
        disabled={disabled}
        placeholder="VD: Cambridge 19 Test 2 — Reading Passage 3"
        value={value.title}
        onChange={(e) => onChange({ title: e.target.value })}
      />
      <Textarea
        aria-label="Mô tả"
        disabled={disabled}
        rows={2}
        placeholder="Mô tả ngắn"
        value={value.description}
        onChange={(e) => onChange({ description: e.target.value })}
      />
      <Flex gap={12} wrap>
        <Select
          ariaLabel="Skill"
          disabled={disabled}
          value={value.skill}
          style={{ minWidth: 160 }}
          options={[
            { value: 'reading', label: 'Reading' },
            { value: 'listening', label: 'Listening' },
            { value: 'writing', label: 'Writing' },
            { value: 'speaking', label: 'Speaking' },
          ]}
          onChange={(v) => onChange({ skill: String(v ?? 'reading') as BasicInfo['skill'] })}
        />
        <Input
          aria-label="Thời lượng (phút)"
          disabled={disabled}
          type="number"
          style={{ maxWidth: 140 }}
          value={String(value.durationMinutes)}
          onChange={(e) => onChange({ durationMinutes: Number(e.target.value || 0) })}
        />
        <Input
          aria-label="Cấp độ"
          disabled={disabled}
          placeholder="Cấp độ (B2/C1…)"
          value={value.level}
          onChange={(e) => onChange({ level: e.target.value })}
          style={{ maxWidth: 200 }}
        />
      </Flex>
    </Flex>
  );
}

// ── ExcelImportStep — CẢ HAI behavior legacy sau config ─────────────────────

type ImportRun =
  | { phase: 'idle' }
  | { phase: 'validating' }
  | { phase: 'errors'; errors: RowError[] }
  | { phase: 'queueing' }
  | { phase: 'done'; imported: number; mode: string };

export function ExcelImportStep(props: {
  config: ResolvedWizardConfig;
  api: ExcelImportApi;
  disabled?: boolean;
  onImported: (questions: AnyQuestion[]) => void;
}) {
  const { config, api, disabled, onImported } = props;
  const mode = config.excelImportMode ?? 'validate';
  const [text, setText] = useState('');
  const [run, setRun] = useState<ImportRun>({ phase: 'idle' });

  async function doImport() {
    if (disabled || !text.trim()) return;
    if (mode === 'validate') {
      // k10 — validate INLINE: sạch mới import, 1 lỗi → không import gì
      setRun({ phase: 'validating' });
      const res = await runValidateImport(api, text);
      if (!res.ok) {
        setRun({ phase: 'errors', errors: res.errors ?? [] });
        return;
      }
      onImported((res.payloads ?? []) as AnyQuestion[]);
      setRun({ phase: 'done', imported: res.imported ?? 0, mode: 'validate (k10)' });
    } else {
      // g12 — upload + poll tới done|failed
      setRun({ phase: 'queueing' });
      const res = await runQueueImport(api, text, { intervalMs: 150, timeoutMs: 10_000 });
      if (!res.ok) {
        setRun({ phase: 'errors', errors: res.errors ?? [] });
        return;
      }
      // queue mode: server import trực tiếp — wizard refetch questions qua callback rỗng
      onImported([]);
      setRun({ phase: 'done', imported: res.imported ?? 0, mode: 'queue (g12)' });
    }
  }

  return (
    <Flex vertical gap={12}>
      <Flex align="center" gap={8}>
        <strong>Import Excel (CSV/TSV)</strong>
        <Tag>{mode === 'validate' ? 'k10 — validate inline' : 'g12 — queue + polling'}</Tag>
      </Flex>
      <AlertLike>
        Hai behavior legacy sống sau config tới khi drift decision (S0.5
        drift-findings — ADR-0019). Header: type,content,options,correctAnswer,hint.
      </AlertLike>
      <Textarea
        aria-label="CSV import"
        disabled={disabled}
        rows={6}
        value={text}
        placeholder={
          'type,content,options,correctAnswer,hint\nQuestionTypeEnum.SINGLE_ANSWER,"Capital of France?",A:Paris|B:London,A,'
        }
        onChange={(e) => setText(e.target.value)}
      />
      <Flex gap={8}>
        <Button type="primary" disabled={disabled || !text.trim()} loading={run.phase === 'validating' || run.phase === 'queueing'} onClick={doImport}>
          Import
        </Button>
      </Flex>
      {run.phase === 'errors' && (
        <Alert
          type="warning"
          message={`${run.errors.length} row lỗi — không import gì`}
          description={
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {run.errors.slice(0, 8).map((e, i) => (
                <li key={i}>
                  Dòng {e.row}
                  {e.field ? ` (${e.field})` : ''}: {e.message}
                </li>
              ))}
            </ul>
          }
        />
      )}
      {run.phase === 'done' && (
        <Alert
          type="success"
          message={`Import xong (${run.mode}) — ${run.imported} câu`}
          description={
            mode === 'validate'
              ? 'Đã thêm vào content.'
              : 'Server đã queue — câu mới xuất hiện qua danh sách content.'
          }
        />
      )}
    </Flex>
  );
}

function AlertLike({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 13, opacity: 0.75, borderLeft: '3px solid rgba(0,0,0,0.15)', paddingLeft: 10 }}>
      {children}
    </div>
  );
}

// ── ContentStep — contentEditor switch + editor registry + passage ──────────

function QuestionEditorHost(props: {
  question: AnyQuestion;
  disabled?: boolean;
  onChange: (next: AnyQuestion) => void;
}) {
  const { question, disabled, onChange } = props;
  // registry loud-fail (throw) — host khống chế thiệt hại ở 1 card, không sập
  // cả step; error vẫn log loud cho dev thấy.
  let def: ReturnType<typeof resolveEditorForQuestion>;
  try {
    def = resolveEditorForQuestion(question);
  } catch (err) {
    console.error(String(err));
    return (
      <div role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>
        Chưa có editor cho semantic "{question.semantic}" (type {question.type}) — đăng ký qua
        registerEditor().
      </div>
    );
  }
  const Editor = def.Component;
  return <Editor question={question} onChange={onChange} disabled={disabled} />;
}

export function ContentStep(props: {
  config: ResolvedWizardConfig;
  content: SectionDraft;
  disabled?: boolean;
  onPassage: (patch: PassageDoc) => void;
  onQuestions: (questions: AnyQuestion[]) => void;
}) {
  const { config, content, disabled, onPassage, onQuestions } = props;
  const kind = config.contentEditor;
  const isListening = content.basicInfo.skill === 'listening';

  function addQuestion(semantic: string) {
    // seed draft trống theo semantic — editor cắm nội dung, emit qua onChange
    const seed = {
      uuid: `q-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`,
      type: 'QuestionTypeEnum.MANUAL',
      semantic,
      marked: [],
      markedForReview: false,
    };
    const shape: Record<string, unknown> = { ...seed };
    if (semantic === 'single-choice' || semantic === 'multi-choice') {
      shape.options = [
        { key: 'A', content: '' },
        { key: 'B', content: '' },
      ];
      shape.correctOptions = semantic === 'single-choice' ? ['A'] : [];
      shape.userAnswers = [];
      if (semantic === 'multi-choice') shape.maxSelectedOptions = 2;
    }
    if (semantic === 'select-per-statement') {
      shape.statements = [{ id: 'st-1', text: '' }];
      shape.options = [{ key: 'A', content: '' }];
      shape.correctAnswers = [];
      shape.userAnswers = [];
      shape.allowReuse = true;
    }
    if (semantic === 'text-blank') {
      shape.editorValue = [];
      shape.blanks = [];
      shape.userAnswers = [];
    }
    if (semantic === 'select-into-blank') {
      shape.blanks = [];
      shape.options = [];
      shape.correctAnswers = [];
      shape.userAnswers = [];
    }
    if (semantic === 'three-way') {
      shape.preset = 'true-false-not-given';
      shape.statements = [{ id: 'st-1', text: '' }];
      shape.correctAnswers = [];
      shape.userAnswers = [];
    }
    if (semantic === 'record-audio') {
      shape.userAnswers = [];
    }
    if (isQuestionValid(shape)) {
      onQuestions([...content.questions, parseQuestion(shape)]);
    } else {
      throw new Error(`seed draft "${semantic}" không hợp lệ — sửa ContentStep seed`);
    }
  }

  const questionsPane = (list: AnyQuestion[]) => (
    <Flex vertical gap={12}>
      <Flex align="center" gap={8} wrap>
        <strong>Câu hỏi ({list.length})</strong>
        <Select
          ariaLabel="Thêm câu hỏi"
          disabled={disabled}
          value={undefined}
          placeholder="+ Thêm câu hỏi — chọn loại"
          style={{ minWidth: 260 }}
          options={Object.entries(SEMANTICS).map(([id, def]) => ({
            value: id,
            label: `${id} — ${def.description}`,
          }))}
          onChange={(v) => {
            if (v) addQuestion(String(v));
          }}
        />
      </Flex>
      {list.length === 0 && (
        <EmptyState title="Chưa có câu hỏi" description="Chọn loại câu hỏi ở trên để bắt đầu soạn." />
      )}
      {list.map((q, i) => (
        <Card key={q.uuid} title={`Câu ${i + 1} — ${q.semantic}`} size="small" extra={
          <Button size="small" danger disabled={disabled} onClick={() => onQuestions(list.filter((x) => x.uuid !== q.uuid))}>
            Xoá
          </Button>
        }>
          <QuestionEditorHost
            question={q}
            disabled={disabled}
            onChange={(next) => onQuestions(list.map((x) => (x.uuid === q.uuid ? next : x)))}
          />
        </Card>
      ))}
    </Flex>
  );

  const passagePane = (
    <PassageScriptEditor
      label={isListening ? 'Listening script' : 'Reading passage'}
      value={content.passage}
      disabled={disabled}
      onChange={onPassage}
    />
  );

  return (
    <Flex vertical gap={16}>
      {(kind === 'flat' || kind === 'section') && (
        <>
          {kind === 'section' && passagePane}
          {questionsPane(content.questions)}
        </>
      )}
      {kind === 'speaking' && (
        <>
          <AlertLike>
            Speaking — avatar-audio prompt model là engine capability (§3.9, không
            unified): prompt gắn RecordAudio questions.
          </AlertLike>
          {questionsPane(content.questions)}
        </>
      )}
      {kind === 'writing' && (
        <>
          <AlertLike>
            Writing — sample-response model là engine capability (§3.9): prompt +
            bài mẫu tham chiếu, chấm AI.
          </AlertLike>
          {questionsPane(content.questions)}
        </>
      )}
      {kind === 'assembler' && (
        <AlertLike>
          Assembler — ghép từ ngân hàng câu có sẵn: dùng bước SelectExisting
          (valid-for-pick) rồi sắp thứ tự ở đây.
        </AlertLike>
      )}
    </Flex>
  );
}

// ── SelectExistingStep ──────────────────────────────────────────────────────

export function SelectExistingStep(props: {
  selected: AnyQuestion[];
  search: (query: string) => Promise<AnyQuestion[]>;
  disabled?: boolean;
  onQuestions: (questions: AnyQuestion[]) => void;
}) {
  const { selected, search, disabled, onQuestions } = props;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AnyQuestion[]>([]);
  const [loading, setLoading] = useState(false);

  async function runSearch() {
    setLoading(true);
    try {
      setResults(await search(query));
    } finally {
      setLoading(false);
    }
  }

  function toggle(question: AnyQuestion) {
    const exists = selected.some((q) => q.uuid === question.uuid);
    onQuestions(exists ? selected.filter((q) => q.uuid !== question.uuid) : [...selected, question]);
  }

  return (
    <Flex vertical gap={12}>
      <strong>Chọn câu có sẵn (valid-for-pick)</strong>
      <Flex gap={8}>
        <Input
          aria-label="Tìm câu hỏi"
          disabled={disabled}
          placeholder="Tìm theo nội dung/loại"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button disabled={disabled} loading={loading} onClick={runSearch}>
          Tìm
        </Button>
      </Flex>
      {results.map((q) => {
        const checked = selected.some((s) => s.uuid === q.uuid);
        return (
          <Card key={q.uuid} size="small">
            <Flex justify="space-between" align="center">
              <span>
                <Tag>{q.semantic}</Tag>
                {String((q as { content?: unknown }).content ?? q.uuid)}
              </span>
              <Button size="small" type={checked ? 'default' : 'primary'} disabled={disabled} onClick={() => toggle(q)}>
                {checked ? 'Bỏ chọn' : 'Chọn'}
              </Button>
            </Flex>
          </Card>
        );
      })}
      {results.length === 0 && <EmptyState title="Không có kết quả" description="Nhập từ khoá rồi bấm Tìm." />}
      <span>Đã chọn: {selected.length} câu</span>
    </Flex>
  );
}

// ── PreviewStep — WYSIWYG qua STUDENT renderer ──────────────────────────────

export function PreviewStep(props: { content: SectionDraft; disabled?: boolean }) {
  const { content } = props;
  return (
    <Flex vertical gap={12}>
      <strong>Xem trước (student renderer — @wakii/question)</strong>
      {content.passage.title || content.passage.paragraphs.join('').trim() ? (
        <Card size="small" title={content.passage.title || undefined}>
          {content.passage.paragraphs.map((p, i) => (
            <p key={i} style={{ margin: '4px 0' }}>
              {p}
            </p>
          ))}
        </Card>
      ) : null}
      {content.questions.length === 0 && <EmptyState title="Chưa có câu hỏi để xem trước" />}
      {content.questions.map((q, i) => (
        <Card key={q.uuid} size="small" title={`Câu ${i + 1}`}>
          <QuestionRenderer question={q} value={undefined} onChange={() => undefined} disabled />
        </Card>
      ))}
    </Flex>
  );
}

// ── PublishForStep — target + governance gate ───────────────────────────────

export function PublishForStep(props: {
  status: string;
  reviewMode: 'required' | 'legacy-import';
  disabled?: boolean;
  onPublish: (target: { kind: 'cohort' | 'user' | 'listing'; ref: string }) => Promise<void>;
}) {
  const { status, reviewMode, disabled, onPublish } = props;
  const [kind, setKind] = useState<'cohort' | 'user' | 'listing'>('cohort');
  const [ref, setRef] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const publishable = status === 'approved';

  async function doPublish() {
    setNotice(null);
    try {
      await onPublish({ kind, ref });
      setNotice('published ✓');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <Flex vertical gap={12}>
      <strong>Publish cho…</strong>
      <Flex gap={8} wrap>
        <Segmented
          options={[
            { value: 'cohort', label: 'Cohort' },
            { value: 'user', label: 'User' },
            { value: 'listing', label: 'Listing' },
          ]}
          value={kind}
          onChange={(v) => setKind(String(v) as typeof kind)}
        />
        <Input
          aria-label="Publish target ref"
          disabled={disabled}
          placeholder={kind === 'cohort' ? 'VD: 2026-12-cohort' : kind === 'user' ? 'user id' : 'listing flags'}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          style={{ maxWidth: 280 }}
        />
        <Button
          type="primary"
          disabled={disabled || !publishable || !ref.trim()}
          onClick={doPublish}
        >
          Publish
        </Button>
      </Flex>
      {!publishable && (
        <Alert
          type="info"
          message={
            reviewMode === 'legacy-import'
              ? 'Legacy-import: bấm Publish sẽ map publish → approved (content migrate bỏ review — ADR-0019).'
              : 'Cần status = approved (reviewer duyệt) trước khi publish — governance ADR-0019.'
          }
        />
      )}
      {notice && <Tag>{notice}</Tag>}
    </Flex>
  );
}
