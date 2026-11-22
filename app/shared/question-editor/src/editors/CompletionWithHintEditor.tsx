// CompletionWithHintEditor — port CompletionAdvanceEditor + BlankDataEntryPlugin
// (S3a-T3 Step 4). Hai pane:
//   trái  — passage soạn (token `{{hint}}` = blank; nút "Chèn chỗ trống" chèn
//           token — legacy BlankDataEntryPlugin chèn blank node);
//   phải  — data-entry panel: từng blank (theo số thứ tự passage) nhập
//           correctAnswer + hint (mode 'typed') hoặc chọn option (mode
//           'option-bank' — S6 option bank).
// Emit: MỌI change gọi emit() với GIÁ TRỊ MỚI truyền thẳng (không đọc state
// closure — state cập nhật ở chu kỳ render sau). Builder lệch blank/binding →
// KHÔNG emit (question sai schema không bao giờ rời editor).
import { useMemo, useRef, useState } from 'react';
import { Button, Flex, Input, Tag, Textarea } from '@wakii/ui-kit';

import type { SelectIntoBlankQuestion } from '../../../question/src/schema/semantics';
import {
  buildCompletionWithHintQuestion,
  buildSelectIntoBlankQuestion,
  parsePassageTokens,
  passageFromQuestion,
  BLANK_TOKEN_CLOSE,
  BLANK_TOKEN_OPEN,
} from './blank-data-entry';
import type { QuestionEditorProps } from './types';

type Mode = 'typed' | 'option-bank';

interface DraftState {
  passage: string;
  entries: Array<{ correctAnswer: string; hint?: string }>;
  options: Array<{ key: string; content: string }>;
  binding: string[];
}

export function CompletionWithHintEditor({ question, onChange, disabled }: QuestionEditorProps) {
  const isSelectIntoBlank = question.semantic === 'select-into-blank';
  const mode: Mode = isSelectIntoBlank ? 'option-bank' : 'typed';
  // Textarea của ui-kit không forwardRef — insert-token rơi về cuối passage
  // (legacy chèn tại cursor; upgrade khi editor-kit mang editor thật).
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const initial = useMemo<DraftState>(() => {
    if (question.semantic === 'text-blank' || question.semantic === 'select-into-blank') {
      const back = passageFromQuestion(question);
      const intoBlank = question as SelectIntoBlankQuestion;
      return {
        passage: back.passage,
        entries: back.entries.map((e) => ({ correctAnswer: e.correctAnswer, hint: e.hint })),
        options: isSelectIntoBlank
          ? intoBlank.options.map((o) => ({ key: o.key, content: String(o.content ?? '') }))
          : [],
        binding: isSelectIntoBlank
          ? intoBlank.blanks.map(
              (b) => intoBlank.correctAnswers?.find((c) => c.blankId === b.id)?.optionKey ?? '',
            )
          : [],
      };
    }
    return { passage: '', entries: [], options: [], binding: [] };
    // seed MỘT LẦN từ prop đầu (semi-controlled — local draft là nguồn soạn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [draft, setDraft] = useState<DraftState>(initial);

  const blankCount = useMemo(
    () => parsePassageTokens(draft.passage).flat().filter((s) => s.kind === 'blank').length,
    [draft.passage],
  );

  /** Emit với giá trị MỚI — builder lệch → nuốt (không emit question sai). */
  function emitWith(next: DraftState) {
    setDraft(next);
    if (disabled) return;
    try {
      if (mode === 'typed') {
        onChange(
          buildCompletionWithHintQuestion({
            uuid: question.uuid,
            type: question.type,
            passage: next.passage,
            entries: next.entries,
          }),
        );
      } else {
        onChange(
          buildSelectIntoBlankQuestion({
            uuid: question.uuid,
            type: question.type,
            passage: next.passage,
            options: next.options,
            correct: next.binding,
          }),
        );
      }
    } catch {
      // blank/binding lệch — wizard gate validate lại; panel dưới surface đếm lệch
    }
  }

  function patchDraft(patch: Partial<DraftState>) {
    emitWith({ ...draft, ...patch });
  }

  function insertBlankToken() {
    if (disabled) return;
    const el = areaRef.current;
    const at = el?.selectionStart != null ? el.selectionStart : draft.passage.length;
    const token = `${BLANK_TOKEN_OPEN}${BLANK_TOKEN_CLOSE}`;
    patchDraft({ passage: draft.passage.slice(0, at) + token + draft.passage.slice(at) });
  }

  const mismatch =
    mode === 'typed'
      ? blankCount - draft.entries.length
      : blankCount - draft.binding.filter(Boolean).length;

  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" align="center">
        <strong>
          {mode === 'typed'
            ? 'Completion (điền đáp án)'
            : 'Completion option bank (chọn vào chỗ trống)'}
        </strong>
        <Button size="small" disabled={disabled} onClick={insertBlankToken}>
          + Chèn chỗ trống
        </Button>
      </Flex>
      <Textarea
        aria-label="Passage"
        disabled={disabled}
        rows={6}
        value={draft.passage}
        placeholder={
          'Gõ passage. Dùng {{gợi ý}} để chèn chỗ trống —VD: The capital of France is {{thủ đô nước Pháp}} .'
        }
        onChange={(e) => patchDraft({ passage: e.target.value })}
      />
      {mode === 'typed' ? (
        <BlankDataEntryPanel
          count={blankCount}
          entries={draft.entries}
          disabled={disabled}
          onChange={(entries) => patchDraft({ entries })}
        />
      ) : (
        <OptionBankPanel
          blankCount={blankCount}
          options={draft.options}
          binding={draft.binding}
          disabled={disabled}
          onOptionsChange={(options) => patchDraft({ options })}
          onBindingChange={(binding) => patchDraft({ binding })}
        />
      )}
      {mismatch !== 0 && (
        <div role="alert" style={{ color: '#b45309', fontSize: 13 }}>
          Passage có {blankCount} chỗ trống nhưng dữ liệu có{' '}
          {mode === 'typed' ? draft.entries.length : draft.binding.filter(Boolean).length} bản ghi —
          bổ sung cho khớp trước khi lưu.
        </div>
      )}
      <Tag>{question.semantic}</Tag>
    </Flex>
  );
}

function BlankDataEntryPanel(props: {
  count: number;
  entries: Array<{ correctAnswer: string; hint?: string }>;
  disabled?: boolean;
  onChange: (next: Array<{ correctAnswer: string; hint?: string }>) => void;
}) {
  const { count, entries, disabled, onChange } = props;
  function setEntry(i: number, patch: Partial<{ correctAnswer: string; hint: string }>) {
    const next = [...entries];
    while (next.length <= i) next.push({ correctAnswer: '' });
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }
  return (
    <Flex vertical gap={8}>
      {Array.from({ length: count }, (_, i) => (
        <Flex key={i} gap={8} align="center">
          <Tag>{i + 1}</Tag>
          <Input
            aria-label={`Đáp án chỗ trống ${i + 1}`}
            disabled={disabled}
            placeholder="Đáp án đúng"
            value={entries[i]?.correctAnswer ?? ''}
            onChange={(e) => setEntry(i, { correctAnswer: e.target.value })}
            style={{ maxWidth: 240 }}
          />
          <Input
            aria-label={`Gợi ý chỗ trống ${i + 1}`}
            disabled={disabled}
            placeholder="Gợi ý (tuỳ chọn)"
            value={entries[i]?.hint ?? ''}
            onChange={(e) => setEntry(i, { hint: e.target.value })}
            style={{ maxWidth: 240 }}
          />
        </Flex>
      ))}
      {count === 0 && <span>Chưa có chỗ trống nào — chèn bằng nút phía trên.</span>}
    </Flex>
  );
}

function OptionBankPanel(props: {
  blankCount: number;
  options: Array<{ key: string; content: string }>;
  binding: string[];
  disabled?: boolean;
  onOptionsChange: (next: Array<{ key: string; content: string }>) => void;
  onBindingChange: (next: string[]) => void;
}) {
  const { blankCount, options, binding, disabled, onOptionsChange, onBindingChange } = props;
  return (
    <Flex vertical gap={8}>
      {options.map((o, i) => (
        <Flex key={`${o.key}-${i}`} gap={8} align="center">
          <Input
            aria-label={`Option key ${i + 1}`}
            disabled={disabled}
            style={{ maxWidth: 60 }}
            value={o.key}
            onChange={(e) => {
              const next = [...options];
              next[i] = { ...next[i], key: e.target.value.toUpperCase() };
              onOptionsChange(next);
            }}
          />
          <Input
            aria-label={`Option nội dung ${i + 1}`}
            disabled={disabled}
            value={String(o.content ?? '')}
            onChange={(e) => {
              const next = [...options];
              next[i] = { ...next[i], content: e.target.value };
              onOptionsChange(next);
            }}
          />
          <Button
            size="small"
            disabled={disabled}
            onClick={() => onOptionsChange(options.filter((_, j) => j !== i))}
          >
            Xoá
          </Button>
        </Flex>
      ))}
      <Button
        size="small"
        disabled={disabled}
        onClick={() => {
          const key = String.fromCharCode(65 + options.length);
          onOptionsChange([...options, { key, content: '' }]);
        }}
      >
        + Option
      </Button>
      {Array.from({ length: blankCount }, (_, i) => (
        <Flex key={i} gap={8} align="center">
          <Tag>{i + 1}</Tag>
          <select
            aria-label={`Chọn option cho chỗ trống ${i + 1}`}
            disabled={disabled}
            value={binding[i] ?? ''}
            onChange={(e) => {
              const next = [...binding];
              while (next.length <= i) next.push('');
              next[i] = e.target.value;
              onBindingChange(next);
            }}
          >
            <option value="">— chọn —</option>
            {options.map((o) => (
              <option key={o.key} value={o.key}>
                {o.key}: {String(o.content ?? '')}
              </option>
            ))}
          </select>
        </Flex>
      ))}
    </Flex>
  );
}
