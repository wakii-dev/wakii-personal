// steps.tsx — các step của wizard v1 (S3a-T3), layout port 1:1 doltech
// (USER DIRECTIVE): mỗi step = SectionCard 712px giữa màn hình trên nền gray
// (BasicStepLayout + LayoutAdminSectionCard doltech). Shared steps port TRƯỚC
// (deep-read: BasicInfo/Preview/PublishFor là literal clones legacy — §3.9):
//   BasicInfoStep     — SectionCard "Basic info" + GroupItem 2-col (doltech
//                       DataEntryBasicInfo: full-width select rồi grid 2 cột);
//   ExcelImportStep   — CẢ HAI behavior legacy sau config (k10 validate |
//                       g12 queue+poll) — engine từ question-editor;
//   ContentStep       — contentEditor switch (flat/section/speaking/writing/
//                       assembler) + editor registry + passage/script;
//   SelectExistingStep— pick câu có sẵn (valid-for-pick search);
//   PreviewStep       — render qua STUDENT renderer (@wakii/question) —
//                       WYSIWYG by construction;
//   PublishForStep    — SectionCard "Publish" + PublishForPill (port 1:1
//                       ButtonDataEntryPublishFor: No Publish / For All —
//                       map sang cohort/user/listing) + gate governance.
import { useState } from 'react';
import { Alert, Button, Card, EmptyState, Flex, Input, Select, Tag, Textarea } from '@wakii/ui-kit';

import { isQuestionValid, parseQuestion } from '@wakii/fe-shared/question';
import {
  registerAllEditors,
  resolveEditorForQuestion,
  runQueueImport,
  runValidateImport,
  type BasicInfo,
  type ResolvedWizardConfig,
  type RowError,
} from '@wakii/fe-shared/question-editor';
import type { AnyQuestion } from '@wakii/fe-shared/question';
import { QuestionRenderer, registerAllRenderers } from '@wakii/fe-shared/question/renderers';
import { SEMANTICS } from '@wakii/fe-shared/question';
import type { ExcelImportApi } from '@wakii/fe-shared/question-editor';
import { PassageScriptEditor, type PassageDoc } from '@wakii/fe-shared/question-editor';

import { GroupItem, PublishForPill, SectionCard } from './doltech/SectionCard';
import type { SectionDraft } from './wizard-api';

registerAllRenderers();
registerAllEditors();

// ── BasicInfoStep — doltech DataEntryBasicInfo: card "Basic info", select
//    full-width rồi GroupItem 2 cột (Level+Difficulty ↔ Skill+Level). ────────

export function BasicInfoStep(props: {
  value: BasicInfo;
  market?: string;
  disabled?: boolean;
  onChange: (patch: Partial<BasicInfo>) => void;
}) {
  const { value, market, disabled, onChange } = props;
  return (
    <SectionCard
      title="Basic info"
      extra={market ? <Tag>market: {market}</Tag> : undefined}
    >
      {/* doltech FormItemTopic — select full-width */}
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
      {/* doltech GroupItem — grid 2 cột (Level + Difficulty ↔ Skill + Level) */}
      <GroupItem>
        <Select
          ariaLabel="Skill"
          disabled={disabled}
          value={value.skill}
          options={[
            { value: 'reading', label: 'Reading' },
            { value: 'listening', label: 'Listening' },
            { value: 'writing', label: 'Writing' },
            { value: 'speaking', label: 'Speaking' },
          ]}
          onChange={(v) => onChange({ skill: String(v ?? 'reading') as BasicInfo['skill'] })}
        />
        <Input
          aria-label="Cấp độ"
          disabled={disabled}
          placeholder="Cấp độ (B2/C1…)"
          value={value.level}
          onChange={(e) => onChange({ level: e.target.value })}
        />
      </GroupItem>
      <GroupItem>
        <Input
          aria-label="Thời lượng (phút)"
          disabled={disabled}
          type="number"
          value={String(value.durationMinutes)}
          onChange={(e) => onChange({ durationMinutes: Number(e.target.value || 0) })}
        />
      </GroupItem>
    </SectionCard>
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
      onImported([]);
      setRun({ phase: 'done', imported: res.imported ?? 0, mode: 'queue (g12)' });
    }
  }

  return (
    <SectionCard title="Import">
      <Flex align="center" gap={8}>
        <Tag>{mode === 'validate' ? 'k10 — validate inline' : 'g12 — queue + polling'}</Tag>
        <span style={{ fontSize: 13, opacity: 0.7 }}>
          Hai behavior legacy sống sau config tới khi drift decision (ADR-0019).
        </span>
      </Flex>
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
        <Button
          type="primary"
          disabled={disabled || !text.trim()}
          loading={run.phase === 'validating' || run.phase === 'queueing'}
          onClick={doImport}
        >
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
    </SectionCard>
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
        Chưa có editor cho semantic &quot;{question.semantic}&quot; (type {question.type}) — đăng ký
        qua registerEditor().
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
        <span style={{ fontSize: 13, color: '#6b7280' }}>Câu hỏi ({list.length})</span>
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
        <Card
          key={q.uuid}
          size="small"
          title={`Câu ${i + 1} — ${q.semantic}`}
          extra={
            <Button
              size="small"
              danger
              disabled={disabled}
              onClick={() => onQuestions(list.filter((x) => x.uuid !== q.uuid))}
            >
              Xoá
            </Button>
          }
        >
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
    <SectionCard title="Tạo câu hỏi">
      {(kind === 'flat' || kind === 'section') && (
        <Flex vertical gap={16}>
          {kind === 'section' && passagePane}
          {questionsPane(content.questions)}
        </Flex>
      )}
      {kind === 'speaking' && (
        <Flex vertical gap={16}>
          <span style={{ fontSize: 13, opacity: 0.7 }}>
            Speaking — avatar-audio prompt model là engine capability (§3.9, không unified):
            prompt gắn RecordAudio questions.
          </span>
          {questionsPane(content.questions)}
        </Flex>
      )}
      {kind === 'writing' && (
        <Flex vertical gap={16}>
          <span style={{ fontSize: 13, opacity: 0.7 }}>
            Writing — sample-response model là engine capability (§3.9): prompt + bài mẫu tham
            chiếu, chấm AI.
          </span>
          {questionsPane(content.questions)}
        </Flex>
      )}
      {kind === 'assembler' && (
        <span style={{ fontSize: 13, opacity: 0.7 }}>
          Assembler — ghép từ ngân hàng câu có sẵn: dùng bước SelectExisting (valid-for-pick) rồi
          sắp thứ tự ở đây.
        </span>
      )}
    </SectionCard>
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
    <SectionCard title="Chọn câu có sẵn (valid-for-pick)">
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
              <Button
                size="small"
                type={checked ? 'default' : 'primary'}
                disabled={disabled}
                onClick={() => toggle(q)}
              >
                {checked ? 'Bỏ chọn' : 'Chọn'}
              </Button>
            </Flex>
          </Card>
        );
      })}
      {results.length === 0 && <EmptyState title="Không có kết quả" description="Nhập từ khoá rồi bấm Tìm." />}
      <span style={{ fontSize: 13, color: '#6b7280' }}>Đã chọn: {selected.length} câu</span>
    </SectionCard>
  );
}

// ── PreviewStep — WYSIWYG qua STUDENT renderer ──────────────────────────────

export function PreviewStep(props: { content: SectionDraft; disabled?: boolean }) {
  const { content } = props;
  return (
    <SectionCard title="Preview">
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
    </SectionCard>
  );
}

// ── PublishForStep — doltech ContentSectionBodyPublishFor: pill buttons ─────

export function PublishForStep(props: {
  status: string;
  reviewMode: 'required' | 'legacy-import';
  disabled?: boolean;
  onPublish: (target: { kind: 'cohort' | 'user' | 'listing'; ref: string } | null) => Promise<void>;
}) {
  const { status, reviewMode, disabled, onPublish } = props;
  // Doltech: [No Publish] [For All] — map sang target kinds của hợp đồng mới
  const KINDS = [
    { kind: null, label: 'No Publish', icon: '✕' },
    { kind: 'cohort' as const, label: 'For cohort', icon: '👥' },
    { kind: 'user' as const, label: 'For user', icon: '👤' },
    { kind: 'listing' as const, label: 'For listing', icon: '☰' },
  ];
  const [kind, setKind] = useState<'cohort' | 'user' | 'listing' | null>(null);
  const [ref, setRef] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const publishable = status === 'approved';

  async function doPublish() {
    setNotice(null);
    try {
      await onPublish(kind ? { kind, ref } : null);
      setNotice(kind ? 'published ✓' : 'No publish — giữ draft.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <SectionCard title="Publish">
      {/* doltech ContentSectionBodyPublishFor — hàng pill chọn target */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
        {KINDS.map((k) => (
          <PublishForPill
            key={k.label}
            text={k.label}
            icon={k.icon}
            selected={kind === k.kind}
            disabled={disabled}
            onClick={() => setKind(k.kind as typeof kind)}
          />
        ))}
      </div>
      {kind && (
        <Input
          aria-label="Publish target ref"
          disabled={disabled}
          placeholder={
            kind === 'cohort' ? 'VD: 2026-12-cohort' : kind === 'user' ? 'user id' : 'listing flags'
          }
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          style={{ maxWidth: 320 }}
        />
      )}
      <Flex gap={8} align="center">
        <Button
          type="primary"
          disabled={disabled || !publishable || !kind || !ref.trim()}
          onClick={doPublish}
        >
          Publish
        </Button>
        {status !== 'approved' && (
          <span style={{ fontSize: 13, opacity: 0.7 }}>
            {reviewMode === 'legacy-import'
              ? 'Legacy-import: publish sẽ map → approved (content migrate bỏ review — ADR-0019).'
              : 'Cần status = approved (reviewer duyệt) trước khi publish — governance ADR-0019.'}
          </span>
        )}
      </Flex>
      {notice && <Tag>{notice}</Tag>}
    </SectionCard>
  );
}
