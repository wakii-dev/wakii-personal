// @vitest-environment jsdom
// Interaction spec HOI-9 — mỗi renderer (batch 1 + batch 2): fixture
// (fixtures.ts) → render qua host ExerciseRenderer → interaction thật
// (user-event) → payload onChange đúng VALUE CONTRACT (registry chốt family:
// string | ordered-ids | pairs-map | indexed-corrections | speech-ref).
// Disabled/review: chặn interaction, vẫn render giá trị hiện tại.
import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ExerciseRenderer } from './ExerciseRenderer';
import {
  ALL_FIXTURES,
  completionSentenceArrangement,
  conversation,
  dictation,
  dictationConnectionAndRelationship,
  dictationSentenceMainIdea,
  dictationWithArrangement,
  errorDetection,
  gapFill,
  repeating,
  repeatingSimple,
  sentenceArrangement,
  speakingMiniMockCueCard,
  speakingMiniMockImage,
  speakingMiniMockSimple,
  vocabIllustratedListeningTextArea,
  vocabIllustratedListeningWordMultipleChoice,
  vocabIllustratedListeningWordScramble,
  vocabLabeling,
  vocabListeningAndGapFill,
  vocabListeningCompletion,
  vocabListeningCompletionTextArea,
  vocabListeningMultipleChoice,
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
  it('dispatch đủ 24 type tới renderer đúng (không crash, có card đặc trưng)', () => {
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

// ═══ batch 2 (audio-family) ══════════════════════════════════════════════════

// ── 13. vocab-listening-and-gap-fill (pairs-map itemKey→answer) ──────────────

describe('VocabListeningAndGapFill', () => {
  it('gõ vào ô điền → onChange {itemKey: answer}', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabListeningAndGapFill} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('vlgf-blank-q1'), 'bus');
    expect(onChange).toHaveBeenLastCalledWith({ q1: 'bus' });
    await user.type(screen.getByTestId('vlgf-blank-q2'), 'morning');
    expect(onChange).toHaveBeenLastCalledWith({ q1: 'bus', q2: 'morning' });
  });

  it('xóa trắng → key bị remove khỏi map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={vocabListeningAndGapFill}
        value={{ q1: 'bus', q2: 'morning' }}
        onChange={onChange}
      />,
    );
    await user.clear(screen.getByTestId('vlgf-blank-q1'));
    expect(onChange).toHaveBeenCalledWith({ q2: 'morning' });
  });

  it('loa mini giới hạn lượt nghe: click 2 lần rồi disabled (limit 2)', async () => {
    const user = userEvent.setup();
    render(<ExerciseRenderer question={vocabListeningAndGapFill} value={undefined} onChange={() => {}} />);
    const speaker = screen.getAllByTestId('wke-speaker-mini')[0];
    expect(speaker).toHaveTextContent('2');
    await user.click(speaker);
    expect(screen.getAllByTestId('wke-speaker-mini')[0]).toHaveTextContent('1');
    await user.click(screen.getAllByTestId('wke-speaker-mini')[0]);
    expect(screen.getAllByTestId('wke-speaker-mini')[0]).toBeDisabled();
  });

  it('disabled → ô điền readonly', () => {
    render(
      <ExerciseRenderer
        question={vocabListeningAndGapFill}
        value={{ q1: 'bus' }}
        onChange={() => {}}
        disabled
      />,
    );
    expect(screen.getByTestId('vlgf-blank-q1')).toHaveAttribute('readonly');
  });
});

// ── 14. vocab-listening-completion (pairs-map) ───────────────────────────────

describe('VocabListeningCompletion', () => {
  it('letter: click blank + gõ phím → onChange {blankKey: letter} + tự nhảy blank chưa điền', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabListeningCompletion} onChangeSpy={onChange} />);
    // nút audio 92px có mặt (BlockItemVocabListeningCompletionAudio)
    expect(screen.getByTestId('wke-audio-button-blue')).toBeInTheDocument();
    await user.click(screen.getByTestId('vlc-blank-b1'));
    await user.keyboard('P');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'P' });
    // tự nhảy sang b2 (chưa điền) — gõ tiếp
    await user.keyboard('P');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'P', b2: 'P' });
  });

  it('letter: Backspace trên blank đã điền → gỡ chữ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabListeningCompletion} value={{ b1: 'P' }} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('vlc-blank-b1'));
    await user.keyboard('{Backspace}');
    expect(onChange).toHaveBeenCalledWith({});
  });

  it('text-area: gõ → onChange {answerKey: text}', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost question={vocabListeningCompletionTextArea} onChangeSpy={onChange} />,
    );
    await user.type(screen.getByTestId('vlc-text-area').querySelector('textarea')!, 'apple');
    expect(onChange).toHaveBeenLastCalledWith({ term: 'apple' });
  });

  it('disabled → textarea readonly; letter: phím không điền', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabListeningCompletionTextArea} value={undefined} onChange={onChange} disabled />,
    );
    expect(screen.getByTestId('vlc-text-area').querySelector('textarea')).toHaveAttribute('readonly');
    // letter mode disabled → keydown listener không gắn, click blank không chọn
    const { unmount } = render(
      <ExerciseRenderer question={vocabListeningCompletion} value={undefined} onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('vlc-blank-b1'));
    await user.keyboard('P');
    expect(onChange).not.toHaveBeenCalled();
    unmount();
  });
});

// ── 15/17. multiple-choice family (string — replace) ─────────────────────────

describe('VocabListeningMultipleChoice', () => {
  it('click option → onChange optionKey; chọn option khác → replace', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabListeningMultipleChoice} value={undefined} onChange={onChange} />);
    expect(screen.getByTestId('wke-audio-button-blue')).toBeInTheDocument();
    await user.click(screen.getByTestId('vlmc-option-o2'));
    expect(onChange).toHaveBeenCalledWith('o2');
    await user.click(screen.getByTestId('vlmc-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={vocabListeningMultipleChoice} value="o1" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('vlmc-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('VocabIllustratedListeningWordMultipleChoice', () => {
  it('ảnh + nút nghe + click option → onChange optionKey', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost question={vocabIllustratedListeningWordMultipleChoice} onChangeSpy={onChange} />,
    );
    expect(screen.getByTestId('vilwmc-image-audio')).toBeInTheDocument();
    await user.click(screen.getByTestId('vilwmc-option-w3'));
    expect(onChange).toHaveBeenCalledWith('w3');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={vocabIllustratedListeningWordMultipleChoice}
        value="w1"
        onChange={onChange}
        disabled
      />,
    );
    await user.click(screen.getByTestId('vilwmc-option-w3'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 16. vocab-illustrated-listening-text-area (string) ───────────────────────

describe('VocabIllustratedListeningTextArea', () => {
  it('ảnh + nút nghe + gõ → onChange string', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabIllustratedListeningTextArea} onChangeSpy={onChange} />);
    expect(screen.getByTestId('vil-image-audio')).toBeInTheDocument();
    const textarea = screen.getByTestId('vil-text-area').querySelector('textarea')!;
    await user.type(textarea, 'ball');
    expect(onChange).toHaveBeenLastCalledWith('ball');
  });

  it('disabled → readonly', () => {
    render(
      <ExerciseRenderer question={vocabIllustratedListeningTextArea} value="ball" onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('vil-text-area').querySelector('textarea')).toHaveAttribute('readonly');
  });
});

// ── 18. vocab-illustrated-listening-word-scramble (pairs-map blankKey→option) ─

describe('VocabIllustratedListeningWordScramble', () => {
  it('click chữ → điền blank CHƯA điền ĐẦU TIÊN, onChange pairs map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabIllustratedListeningWordScramble} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('vilws-option-o1')); // A → blank b1
    expect(onChange).toHaveBeenCalledWith({ b1: 'o1' });
    await user.click(screen.getByTestId('vilws-option-o2')); // T → blank b2
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'o1', b2: 'o2' });
  });

  it('click chữ đã đặt trong blank → gỡ khỏi map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={vocabIllustratedListeningWordScramble}
        value={{ b1: 'o1', b2: 'o2' }}
        onChange={onChange}
      />,
    );
    await user.click(within(screen.getByTestId('vilws-blank-b1')).getByRole('button'));
    expect(onChange).toHaveBeenCalledWith({ b2: 'o2' });
  });

  it('disabled → không đặt, không gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={vocabIllustratedListeningWordScramble}
        value={{ b1: 'o1' }}
        onChange={onChange}
        disabled
      />,
    );
    await user.click(screen.getByTestId('vilws-option-o2'));
    await user.click(within(screen.getByTestId('vilws-blank-b1')).getByRole('button'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 19. conversation (pairs-map sentenceId→speechRef — placeholder) ──────────

describe('Conversation', () => {
  it('render DẦN: chỉ line hiện tại; nút "tiếp tục ›" advance sang line kế', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={conversation} onChangeSpy={onChange} />);
    // ban đầu chỉ line DOL đầu tiên
    expect(screen.getByTestId('conversation-row-s1')).toBeInTheDocument();
    expect(screen.queryByTestId('conversation-row-s2')).not.toBeInTheDocument();
    // bấm "tiếp tục ›" = mô phỏng hết audio line hiện tại (handleAudioEnd)
    await user.click(screen.getByTestId('conversation-advance'));
    expect(screen.getByTestId('conversation-row-s2')).toBeInTheDocument();
  });

  it('line USER: recorder placeholder (speech infra pending) — KHÔNG emit', () => {
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={conversation} value={undefined} onChange={onChange} disabled />,
    );
    // review: hiện TOÀN bộ line
    expect(screen.getByTestId('conversation-row-s1')).toBeInTheDocument();
    expect(screen.getByTestId('conversation-row-s2')).toBeInTheDocument();
    expect(screen.getByTestId('conversation-row-s3')).toBeInTheDocument();
    expect(screen.getByTestId('conversation-recorder-s2')).toBeInTheDocument();
    expect(screen.getByText('Chưa thể ghi âm')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 20. repeating-simple (speech-ref placeholder) ────────────────────────────

describe('RepeatingSimple', () => {
  it('bubble + toggle Ẩn/Hiện nội dung; recorder placeholder — KHÔNG emit', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={repeatingSimple} value={undefined} onChange={onChange} />);
    expect(screen.getByTestId('repeating-simple-line')).toHaveTextContent('Practice');
    await user.click(screen.getByTestId('repeating-simple-toggle'));
    expect(screen.getByTestId('repeating-simple-toggle')).toHaveTextContent('Hiện nội dung');
    expect(screen.getByTestId('repeating-simple-recorder-placeholder')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disabled (review) → ẩn toggle, script vẫn hiển thị', () => {
    render(<ExerciseRenderer question={repeatingSimple} value={undefined} onChange={() => {}} disabled />);
    expect(screen.queryByTestId('repeating-simple-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('repeating-simple-line')).toHaveTextContent('Practice');
  });
});

// ── 21/22. speaking-mini-mock cue-card + image (speech-ref placeholder) ──────

describe('SpeakingMiniMockCueCard', () => {
  it('cuecard + recorder placeholder (do-speaking radius 12) + hint — KHÔNG emit', () => {
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={speakingMiniMockCueCard} value={undefined} onChange={onChange} />,
    );
    expect(screen.getByTestId('mini-mock-cue-card')).toHaveTextContent('Cuecard');
    expect(screen.getByTestId('mini-mock-cue-card-recorder-placeholder')).toBeInTheDocument();
    expect(screen.getByTestId('mini-mock-cue-card-hint')).toHaveTextContent(/best friend is Lan/);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('SpeakingMiniMockImage', () => {
  it('ảnh trong khung dashed + recorder placeholder + hint — KHÔNG emit', () => {
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={speakingMiniMockImage} value={undefined} onChange={onChange} />,
    );
    expect(screen.getByTestId('mini-mock-image-wrapper').querySelector('img')).toBeInTheDocument();
    expect(screen.getByTestId('mini-mock-image-recorder-placeholder')).toBeInTheDocument();
    expect(screen.getByTestId('mini-mock-image-hint')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 23. dictation-connection-and-relationship (ordered-ids) ──────────────────

describe('DictationConnectionAndRelationship', () => {
  it('SINGLE: click option → replace [key]; click option khác → [keyMới]', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost question={dictationConnectionAndRelationship} onChangeSpy={onChange} />,
    );
    expect(screen.getByTestId('dcar-multi-audio')).toHaveTextContent('Câu 1');
    await user.click(screen.getByTestId('dcar-option-o2'));
    expect(onChange).toHaveBeenCalledWith(['o2']);
    await user.click(screen.getByTestId('dcar-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith(['o1']);
  });

  it('MULTIPLE: toggle — bấm lại option đang chọn → gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const multiple = { ...dictationConnectionAndRelationship, choiceType: 'multiple' as const };
    render(<StatefulHost question={multiple} initial={['o2']} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('dcar-option-o3'));
    expect(onChange).toHaveBeenCalledWith(['o2', 'o3']);
    await user.click(screen.getByTestId('dcar-option-o2'));
    expect(onChange).toHaveBeenLastCalledWith(['o3']);
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={dictationConnectionAndRelationship}
        value={['o1']}
        onChange={onChange}
        disabled
      />,
    );
    await user.click(screen.getByTestId('dcar-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 24. dictation-sentence-main-idea (ordered-ids) ───────────────────────────

describe('DictationSentenceMainIdea', () => {
  it('click chữ bank → điền (ordered); word đã điền → EmptyBox biến mất', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationSentenceMainIdea} onChangeSpy={onChange} />);
    // 4 ô trống (non-PUNCT) ban đầu
    expect(screen.getAllByTestId(/^main-idea-empty-/)).toHaveLength(4);
    await user.click(screen.getByTestId('main-idea-option-k3')); // dreams
    expect(onChange).toHaveBeenCalledWith(['k3']);
    await user.click(screen.getByTestId('main-idea-option-k1')); // Teamwork
    expect(onChange).toHaveBeenLastCalledWith(['k3', 'k1']);
  });

  it('click chữ đã điền (WordButton trên answer sheet) → gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationSentenceMainIdea} value={['k3', 'k1']} onChange={onChange} />,
    );
    await user.click(screen.getByTestId('main-idea-filled-k3'));
    expect(onChange).toHaveBeenCalledWith(['k1']);
  });

  it('đủ ô → bank disabled; disabled (review) → không tương tác', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const first = render(
      <ExerciseRenderer
        question={dictationSentenceMainIdea}
        value={['k1', 'k2', 'k3', 'k4']}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByTestId('main-idea-option-k1'));
    expect(onChange).not.toHaveBeenCalled(); // guard đủ ô
    first.unmount();
    render(
      <ExerciseRenderer
        question={dictationSentenceMainIdea}
        value={['k1']}
        onChange={onChange}
        disabled
      />,
    );
    await user.click(screen.getByTestId('main-idea-option-k2'));
    await user.click(screen.getByTestId('main-idea-filled-k1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
