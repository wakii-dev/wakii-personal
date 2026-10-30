// OptionsAnswerEditor — editor dùng chung cho choice family (S1 single-choice,
// S2 multi-choice, S3 three-way) + record-audio prompt (S9). IELTS extreme
// editors (Completion/Matching/FlowChart) là editor chuyên biệt; choice family
// dùng MỘT form duy nhất (thay N form near-dupe legacy — cùng triết lý
// MatchingEditor). Output luôn qua onChange → parseQuestion PASS (contract).
import { Button, Flex, Input, Tag } from '@wakii/ui-kit';

import type {
  MultiChoiceQuestion,
  RecordAudioQuestion,
  SingleChoiceQuestion,
  ThreeWayQuestion,
} from '../../../question/src/schema/semantics';
import type { QuestionEditorProps } from './types';

type ChoiceQuestion = SingleChoiceQuestion | MultiChoiceQuestion;

export function OptionsAnswerEditor({ question, onChange, disabled }: QuestionEditorProps) {
  if (question.semantic === 'three-way') {
    return <ThreeWayForm question={question as ThreeWayQuestion} onChange={onChange} disabled={disabled} />;
  }
  if (question.semantic === 'record-audio') {
    return <RecordAudioForm question={question as RecordAudioQuestion} onChange={onChange} disabled={disabled} />;
  }
  return <ChoiceForm question={question as ChoiceQuestion} onChange={onChange} disabled={disabled} />;
}

function ChoiceForm({ question: q, onChange, disabled }: {
  question: ChoiceQuestion;
  onChange: (next: QuestionEditorProps['question']) => void;
  disabled?: boolean;
}) {
  function patch(p: Partial<ChoiceQuestion>) {
    onChange({ ...q, ...p });
  }
  // LƯU Ý: schema v1 choice KHÔNG có stem field (question text sống ở group/
  // passage level; zod strip field lạ) — editor chỉ soạn options + correct.
  return (
    <Flex vertical gap={10} aria-label="Choice editor">
      {q.options.map((o, i) => (
        <Flex key={`${o.key}-${i}`} gap={8} align="center">
          <Input
            aria-label={`Option key ${i + 1}`}
            disabled={disabled}
            style={{ maxWidth: 60 }}
            value={o.key}
            onChange={(e) => {
              const key = e.target.value.toUpperCase();
              const options = q.options.map((x, j) => (j === i ? { ...x, key } : x));
              // correctOptions theo key mới
              const correctOptions = q.correctOptions.map((c) => (c === o.key ? key : c));
              patch({ options, correctOptions } as Partial<ChoiceQuestion>);
            }}
          />
          <Input
            aria-label={`Option nội dung ${i + 1}`}
            disabled={disabled}
            value={String(o.content ?? '')}
            onChange={(e) => {
              const options = q.options.map((x, j) => (j === i ? { ...x, content: e.target.value } : x));
              patch({ options } as Partial<ChoiceQuestion>);
            }}
          />
          <label style={{ fontSize: 13, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            <input
              type="checkbox"
              aria-label={`Đáp án đúng ${o.key}`}
              disabled={disabled}
              checked={q.correctOptions.includes(o.key)}
              onChange={(e) => {
                const next = e.target.checked
                  ? q.semantic === 'single-choice'
                    ? [o.key]
                    : [...q.correctOptions, o.key]
                  : q.correctOptions.filter((c) => c !== o.key);
                patch({ correctOptions: next } as Partial<ChoiceQuestion>);
              }}
            />
            đúng
          </label>
          <Button
            size="small"
            disabled={disabled || q.options.length <= 2}
            onClick={() =>
              patch({
                options: q.options.filter((_, j) => j !== i),
                correctOptions: q.correctOptions.filter((c) => c !== o.key),
              } as Partial<ChoiceQuestion>)
            }
          >
            Xoá
          </Button>
        </Flex>
      ))}
      <Button
        size="small"
        disabled={disabled}
        onClick={() => {
          const key = String.fromCharCode(65 + q.options.length);
          patch({ options: [...q.options, { key, content: '' }] } as Partial<ChoiceQuestion>);
        }}
      >
        + Option
      </Button>
      <Tag>{q.semantic} — đáp án đúng qua checkbox (single = 1, multi = nhiều)</Tag>
    </Flex>
  );
}

function ThreeWayForm({ question: q, onChange, disabled }: {
  question: ThreeWayQuestion;
  onChange: (next: QuestionEditorProps['question']) => void;
  disabled?: boolean;
}) {
  function patch(p: Partial<ThreeWayQuestion>) {
    onChange({ ...q, ...p });
  }
  function setStatement(i: number, text: string) {
    patch({ statements: q.statements.map((s, j) => (j === i ? { ...s, text } : s)) });
  }
  function setCorrect(statementId: string, value: 'true' | 'false' | 'not-given') {
    const others = (q.correctAnswers ?? []).filter((c) => c.statementId !== statementId);
    patch({ correctAnswers: [...others, { statementId, value }] });
  }
  return (
    <Flex vertical gap={8} aria-label="Three-way editor">
      <Tag>preset: {q.preset}</Tag>
      {q.statements.map((s, i) => (
        <Flex key={s.id} gap={8} align="center">
          <Input
            aria-label={`Mệnh đề ${i + 1}`}
            disabled={disabled}
            value={s.text}
            onChange={(e) => setStatement(i, e.target.value)}
          />
          <select
            aria-label={`Đáp án đúng mệnh đề ${i + 1}`}
            disabled={disabled}
            value={q.correctAnswers?.find((c) => c.statementId === s.id)?.value ?? ''}
            onChange={(e) => setCorrect(s.id, e.target.value as 'true' | 'false' | 'not-given')}
          >
            <option value="">— chọn —</option>
            <option value="true">true</option>
            <option value="false">false</option>
            <option value="not-given">not-given</option>
          </select>
        </Flex>
      ))}
      <Button
        size="small"
        disabled={disabled}
        onClick={() => patch({ statements: [...q.statements, { id: `st-${q.statements.length + 1}`, text: '' }] })}
      >
        + Mệnh đề
      </Button>
    </Flex>
  );
}

function RecordAudioForm({ question: q, onChange, disabled }: {
  question: RecordAudioQuestion;
  onChange: (next: QuestionEditorProps['question']) => void;
  disabled?: boolean;
}) {
  return (
    <Flex vertical gap={8} aria-label="Record-audio editor">
      <Input
        aria-label="Prompt ref"
        disabled={disabled}
        placeholder="Prompt (media ref hoặc văn bản cue)"
        value={q.promptRef ?? ''}
        onChange={(e) => onChange({ ...q, promptRef: e.target.value })}
      />
      <Flex gap={8} align="center">
        <Input
          aria-label="Thời lượng tối thiểu (giây)"
          disabled={disabled}
          type="number"
          style={{ maxWidth: 120 }}
          value={q.minDurationSec != null ? String(q.minDurationSec) : ''}
          onChange={(e) => onChange({ ...q, minDurationSec: e.target.value ? Number(e.target.value) : undefined })}
        />
        <Input
          aria-label="Thời lượng tối đa (giây)"
          disabled={disabled}
          type="number"
          style={{ maxWidth: 120 }}
          value={q.maxDurationSec != null ? String(q.maxDurationSec) : ''}
          onChange={(e) => onChange({ ...q, maxDurationSec: e.target.value ? Number(e.target.value) : undefined })}
        />
      </Flex>
      <Tag>chấm AI server-side — passThreshold% là UX flag client (§R3 split-brain fix)</Tag>
    </Flex>
  );
}

