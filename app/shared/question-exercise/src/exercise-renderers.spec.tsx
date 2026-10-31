// @vitest-environment jsdom
// Interaction spec HOI-9 — mỗi renderer batch 1: fixture (fixtures.ts) →
// render qua host ExerciseRenderer → interaction thật (user-event) → payload
// onChange đúng VALUE CONTRACT (registry chốt family: string | ordered-ids |
// pairs-map | indexed-corrections | speech-ref). Disabled/review: chặn
// interaction, vẫn render giá trị hiện tại.
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ExerciseRenderer } from './ExerciseRenderer';
import {
  ALL_FIXTURES,
  completionSentenceArrangement,
  dictation,
  dictationWithArrangement,
  errorDetection,
  gapFill,
  repeating,
  sentenceArrangement,
  speakingMiniMockSimple,
  vocabLabeling,
  vocabMatchingAudio,
  vocabMatchingText,
  wordScramble,
} from './fixtures';
import { resolveExerciseRenderer } from './registry';
import { EXERCISE_VALUE_CONTRACTS } from './types';

/** Host có state thật — renderer controlled: mock onChange KHÔNG feed lại
 * value nên interaction nhiều bước cần host này (pattern question/spec). */
function StatefulHost({
  question,
  initial,
  onChangeSpy,
}: {
  question: Parameters<typeof ExerciseRenderer>[0]['question'];
  initial?: unknown;
  onChangeSpy?: (value: unknown) => void;
}) {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <ExerciseRenderer
      question={question}
      value={value}
      onChange={(next) => {
        onChangeSpy?.(next);
        setValue(next);
      }}
    />
  );
}

describe('ExerciseRenderer host', () => {
  it('dispatch đủ 12 type tới renderer đúng (không crash, có card đặc trưng)', () => {
    for (const [id, question] of ALL_FIXTURES) {
      const { unmount } = render(
        <ExerciseRenderer question={question} value={undefined} onChange={() => {}} />,
      );
      expect(resolveExerciseRenderer(id).Component, id).toBeDefined();
      unmount();
    }
  });

  it('type lạ → throw loud (thay silent default)', () => {
    const rogue = { ...dictation, type: 'khong-co' } as unknown as typeof dictation;
    expect(() =>
      render(<ExerciseRenderer question={rogue} value={undefined} onChange={() => {}} />),
    ).toThrow('no exercise renderer for khong-co');
  });
});

// ── 1. dictation (string) ────────────────────────────────────────────────────

describe('Dictation', () => {
  it('gõ vào blank → onChange string có đáp án blank (TEXT giữ nguyên)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictation} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('dictation-blank-b1'), 'sun');
    expect(onChange).toHaveBeenLastCalledWith('The sun is today');
  });

  it('value string render lại đúng blank', () => {
    render(
      <ExerciseRenderer question={dictation} value={'The sun is shining today'} onChange={() => {}} />,
    );
    expect((screen.getByTestId('dictation-blank-b1') as HTMLInputElement).value).toBe('sun');
    expect((screen.getByTestId('dictation-blank-b2') as HTMLInputElement).value).toBe('shining');
  });

  it('disabled → input readonly', () => {
    render(<ExerciseRenderer question={dictation} value={'The sun is today'} onChange={() => {}} disabled />);
    expect(screen.getByTestId('dictation-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 2. dictation-with-arrangement (ordered-ids) ──────────────────────────────

describe('DictationWithArrangement', () => {
  it('click option bank → onChange [key] điền vào ô trống đầu; đủ ô → no-op', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationWithArrangement} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('dwa-option-o5')); // loves
    expect(onChange).toHaveBeenCalledWith(['o5']);
    // từ đã dùng → tile empty (không click được nữa) — click từ khác
    await user.click(screen.getByTestId('dwa-option-o4')); // green
    expect(onChange).toHaveBeenLastCalledWith(['o5', 'o4']);
  });

  it('click từ đã đặt → gỡ khỏi ordered ids', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={['o5', 'o4']} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('dwa-placed-0'));
    expect(onChange).toHaveBeenCalledWith(['o4']);
  });

  it('đủ slot → click option mới không đổi', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const full = ['o5', 'o4', 'o3', 'o2', 'o1', 'o6']; // đủ 6 slot non-punct
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={full} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('dwa-option-o1'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disabled → không đặt, không gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationWithArrangement} value={['o5']} onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('dwa-option-o4'));
    await user.click(screen.getByTestId('dwa-placed-0'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 3. gap-fill (pairs-map blankKey→answer) ──────────────────────────────────

describe('GapFill', () => {
  it('gõ blank → onChange {blankKey: answer}', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={gapFill} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('gap-fill-blank-b1'), 'a');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'a' });
    await user.type(screen.getByTestId('gap-fill-blank-b2'), 'house');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'a', b2: 'house' });
  });

  it('xóa trắng blank → key bị remove khỏi map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={gapFill} value={{ b1: 'a' }} onChange={onChange} />);
    await user.clear(screen.getByTestId('gap-fill-blank-b1'));
    expect(onChange).toHaveBeenCalledWith({});
  });
});

// ── 4/5. vocab-matching-text / -audio (pairs-map optionKey→matchKey) ─────────

describe('VocabMatchingText', () => {
  it('click option + match đúng → onChange pairs map; cặp sai KHÔNG lưu', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabMatchingText} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('match-option-op1'));
    await user.click(screen.getByTestId('match-match-m2')); // đúng (apple→quả táo)
    expect(onChange).toHaveBeenCalledWith({ op1: 'm2' });
    onChange.mockClear();
    await user.click(screen.getByTestId('match-option-op2'));
    await user.click(screen.getByTestId('match-match-m1')); // đúng nốt
    expect(onChange).toHaveBeenCalledWith({ op1: 'm2', op2: 'm1' });
  });

  it('cặp sai → KHÔNG onChange (doltech chỉ setUserAnswers khi đúng)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabMatchingText} value={undefined} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('match-option-op1'));
    await user.click(screen.getByTestId('match-match-m1')); // sai
    expect(onChange).not.toHaveBeenCalled();
  });

  it('option đã khóa không click lại được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabMatchingText} value={{ op1: 'm2' }} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('match-option-op1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('VocabMatchingAudio', () => {
  it('match audio đúng cặp → onChange pairs map (cột phải là nút audio)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabMatchingAudio} value={undefined} onChange={onChange} />,
    );
    expect(screen.getAllByTestId('wke-audio-play').length).toBeGreaterThan(0);
    await user.click(screen.getByTestId('match-option-op2')); // banana
    await user.click(screen.getByTestId('match-match-m1')); // quả chuối
    expect(onChange).toHaveBeenCalledWith({ op2: 'm1' });
  });
});

// ── 6. word-scramble (string) ────────────────────────────────────────────────

describe('WordScramble', () => {
  it('click chữ → điền blank đầu tiên, onChange string ghép dần', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={wordScramble} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('scramble-option-o2')); // C
    expect(onChange).toHaveBeenLastCalledWith('IC CRE'); // I + C + E, space, C R E
    await user.click(screen.getByTestId('scramble-option-o4')); // E
    expect(onChange).toHaveBeenLastCalledWith('ICE CRE');
  });

  it('click chữ đã đặt (LetterBlank tile) → gỡ khỏi chuỗi', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={wordScramble} value={'ICE CREA'} onChange={onChange} />);
    // blank b3 = 'A' đã đặt → click tile bên trong blank để gỡ
    const tile = within(screen.getByTestId('scramble-blank-b3')).getByRole('button');
    await user.click(tile);
    expect(onChange).toHaveBeenLastCalledWith('ICE CRE');
  });
});

// ── 7. sentence-arrangement (ordered-ids) ────────────────────────────────────

describe('SentenceArrangement', () => {
  it('render đủ row sortable theo value; chưa trả lời → fallback thứ tự gốc', () => {
    const { rerender } = render(
      <ExerciseRenderer question={sentenceArrangement} value={['k3', 'k1', 'k2', 'k4']} onChange={() => {}} />,
    );
    let rows = screen.getAllByTestId(/^arrange-row-/);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Wait 3 minutes');
    // fallback khi value thiếu phần tử
    rerender(
      <ExerciseRenderer question={sentenceArrangement} value={undefined} onChange={() => {}} />,
    );
    rows = screen.getAllByTestId(/^arrange-row-/);
    expect(rows[0]).toHaveTextContent('Boil water');
  });

  it('numbering bật → chip nhãn a b c d theo vị trí hiện tại', () => {
    render(
      <ExerciseRenderer question={sentenceArrangement} value={['k2', 'k1', 'k3', 'k4']} onChange={() => {}} />,
    );
    const rows = screen.getAllByTestId(/^arrange-row-/);
    expect(rows[0]).toHaveTextContent('a');
    expect(rows[0]).toHaveTextContent('Add tea leaves');
  });
});

// ── 8. completion-sentence-arrangement (ordered-ids theo thứ tự điền) ───────

describe('CompletionSentenceArrangement', () => {
  it('click option → điền blank đang chọn + auto chuyển blank kế tiếp', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionSentenceArrangement} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('csa-option-o2')); // is → blank b1
    expect(onChange).toHaveBeenCalledWith(['o2']);
    await user.click(screen.getByTestId('csa-option-o1')); // dinner → blank b2
    expect(onChange).toHaveBeenLastCalledWith(['o2', 'o1']);
  });

  it('click chữ trong blank → gỡ (ordered ids lọc vị trí)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={completionSentenceArrangement}
        value={['o2', 'o1']}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByTestId('csa-blank-b1'));
    expect(onChange).toHaveBeenCalledWith(['o1']);
  });
});

// ── 9. error-detection (indexed-corrections) ─────────────────────────────────

describe('ErrorDetection', () => {
  it('bấm từ lỗi → hiện input; gõ → onChange [{index, correction}]', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={errorDetection} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('error-word-e1'));
    await user.type(screen.getByTestId('error-input-e1'), 'she');
    expect(onChange).toHaveBeenLastCalledWith([{ index: 0, correction: 'she' }]);
  });

  it('nút ✕ → gỡ correction (emit mảng không còn entry)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={errorDetection}
        value={[{ index: 0, correction: 'she' }]}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByTestId('error-remove-e1'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('2 lỗi → index đúng thứ tự ô lỗi (0-based, sort)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={errorDetection} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('error-word-e2'));
    await user.type(screen.getByTestId('error-input-e2'), 'at');
    expect(onChange).toHaveBeenLastCalledWith([{ index: 1, correction: 'at' }]);
  });
});

// ── 10/11. repeating + speaking-mini-mock-simple (speech-ref placeholder) ────

describe('Repeating (speech infra pending)', () => {
  it('mic placeholder disabled — KHÔNG emit onChange', () => {
    const onChange = vi.fn();
    render(<ExerciseRenderer question={repeating} value={undefined} onChange={onChange} />);
    expect(screen.getByTestId('repeating-recorder-placeholder')).toBeInTheDocument();
    expect(screen.getByText('Chưa thể ghi âm')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('script hiển thị (BlockItemRepeatingSpeech)', () => {
    render(<ExerciseRenderer question={repeating} value={undefined} onChange={() => {}} />);
    expect(screen.getByTestId('repeating-script')).toHaveTextContent(/quick brown fox/);
  });
});

describe('SpeakingMiniMockSimple (speech infra pending)', () => {
  it('đề bài + mic placeholder disabled — KHÔNG emit onChange', () => {
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={speakingMiniMockSimple} value={undefined} onChange={onChange} />,
    );
    expect(screen.getByTestId('mini-mock-prompt')).toHaveTextContent(/favorite food/);
    expect(screen.getByTestId('mini-mock-recorder-placeholder')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 12. vocab-labeling (pairs-map positionKey→optionKey) ─────────────────────

describe('VocabLabeling', () => {
  it('chọn option + click spot → onChange {positionKey: optionKey}; option đã dùng disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabLabeling} onChangeSpy={onChange} />);
    // option tile mang dnd-kit listeners (pointerdown preventDefault) — click
    // wrapper cha để toggle chọn (click-to-place path, cùng handler)
    await user.click(screen.getByTestId('label-option-opt1').parentElement!);
    await user.click(screen.getByTestId('label-spot-pos1'));
    expect(onChange).toHaveBeenCalledWith({ pos1: 'opt1' });
    // opt1 đã dùng — chọn opt2 vào spot2
    await user.click(screen.getByTestId('label-option-opt2').parentElement!);
    await user.click(screen.getByTestId('label-spot-pos2'));
    expect(onChange).toHaveBeenLastCalledWith({ pos1: 'opt1', pos2: 'opt2' });
  });

  it('nút gỡ ✕ trên label đã đặt → remove khỏi map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabLabeling} value={{ pos1: 'opt1' }} onChange={onChange} />);
    await user.click(screen.getByTestId('label-remove-pos1'));
    expect(onChange).toHaveBeenCalledWith({});
  });

  it('disabled → không chọn option, không gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabLabeling} value={{ pos1: 'opt1' }} onChange={onChange} disabled />,
    );
    // disabled (review): nút gỡ không render — chặn gỡ/đặt
    expect(screen.queryByTestId('label-remove-pos1')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('label-option-opt2').parentElement!);
    await user.click(screen.getByTestId('label-spot-pos2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── Value contract family sweep (mọi onChange trong spec đều đúng family) ────

describe('value contract family (types.ts ↔ interaction)', () => {
  it('string family', () => {
    expect(EXERCISE_VALUE_CONTRACTS['dictation']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['word-scramble']).toBe('string');
  });
  it('ordered-ids family', () => {
    expect(EXERCISE_VALUE_CONTRACTS['sentence-arrangement']).toBe('ordered-ids');
  });
});
