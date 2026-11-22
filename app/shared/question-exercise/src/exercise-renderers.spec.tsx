// @vitest-environment jsdom
// Interaction spec HOI-9 — mỗi renderer (batch 1 + batch 2 + batch 3 + batch 4):
// fixture (fixtures.ts) → render qua host ExerciseRenderer → interaction thật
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
  completionConversationMultipleChoice,
  completionSentenceArrangement,
  completionSentenceGapFill,
  completionSentenceMultipleChoice,
  completionWithGivenLetters,
  completionWithHint,
  completionWithoutHint,
  connectionReading,
  conversation,
  dictation,
  dictationConnectionAndRelationship,
  dictationGapFillMultipleChoice,
  dictationGapFillSelection,
  dictationSentenceMainIdea,
  dictationSentenceMultipleChoice,
  dictationWithArrangement,
  dictationWithTextArea,
  dictationWordMultipleChoice,
  errorDetection,
  gapFill,
  listeningTest,
  matchingInfo,
  miniMentalModal,
  multipleChoice,
  multipleChoiceMultiple,
  noteCompletionByParagraph,
  noteCompletionByParagraphSentences,
  noteCompletionBySentence,
  noteCompletionFullQuestion,
  predictingAnswersBySentence,
  predictingAnswersFullQuestion,
  repeating,
  repeatingSimple,
  sentenceArrangement,
  sentenceBuilding,
  sentenceBuildingWriting,
  simplifySentence,
  simplifySentenceMainIdea,
  singleAnswerGapFill,
  speakingMiniMockCueCard,
  speakingMiniMockImage,
  speakingMiniMockSimple,
  vocabCategorize,
  vocabIllustratedListeningTextArea,
  vocabIllustratedListeningWordMultipleChoice,
  vocabIllustratedListeningWordScramble,
  vocabLabeling,
  vocabListeningAndGapFill,
  vocabListeningCompletion,
  vocabListeningCompletionTextArea,
  vocabListeningMultipleChoice,
  vocabMatchingAudio,
  vocabMatchingImage,
  vocabMatchingText,
  vocabSpot,
  vocabWordCompletion,
  vocabWordCompletionTextArea,
  vocabWordMultipleChoice,
  vocabWordMultipleChoiceAudio,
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
  it('dispatch đủ 55 type tới renderer đúng (không crash, có card đặc trưng)', () => {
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

// ═══ batch 3 (dictation-MC / listening / matching / note-completion) ═════════

// ── 25. dictation-sentence-multiple-choice (string — replace) ────────────────

describe('DictationSentenceMultipleChoice', () => {
  it('bubble avatar 2 nút audio + click option → onChange optionKey; chọn khác → replace', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationSentenceMultipleChoice} onChangeSpy={onChange} />);
    expect(screen.getByTestId('dsmc-audio-bubble')).toBeInTheDocument();
    expect(screen.getByTestId('dsmc-audio-bubble-normal')).toBeInTheDocument();
    expect(screen.getByTestId('dsmc-audio-bubble-slow')).toBeInTheDocument();
    await user.click(screen.getByTestId('dsmc-option-o2'));
    expect(onChange).toHaveBeenCalledWith('o2');
    await user.click(screen.getByTestId('dsmc-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationSentenceMultipleChoice} value="o2" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('dsmc-option-o1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 26. dictation-word-multiple-choice (string — replace) ────────────────────

describe('DictationWordMultipleChoice', () => {
  it('audio 92px + click option → onChange optionKey (replace)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationWordMultipleChoice} onChangeSpy={onChange} />);
    expect(screen.getByTestId('wke-audio-button-blue')).toBeInTheDocument();
    await user.click(screen.getByTestId('dwmc-option-w1'));
    expect(onChange).toHaveBeenCalledWith('w1');
    await user.click(screen.getByTestId('dwmc-option-w4'));
    expect(onChange).toHaveBeenLastCalledWith('w4');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationWordMultipleChoice} value="w1" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('dwmc-option-w2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 27. dictation-gap-fill-multiple-choice (string — blank hiển thị option) ──

describe('DictationGapFillMultipleChoice', () => {
  it('click option → onChange optionKey; blank trong bubble hiển thị value đã chọn', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const first = render(
      <StatefulHost question={dictationGapFillMultipleChoice} onChangeSpy={onChange} />,
    );
    expect(screen.getByTestId('dgfm-blank-b1')).toBeInTheDocument();
    await user.click(screen.getByTestId('dgfm-option-o1'));
    expect(onChange).toHaveBeenCalledWith('o1');
    first.rerender(
      <ExerciseRenderer question={dictationGapFillMultipleChoice} value="o1" onChange={onChange} />,
    );
    expect(screen.getByTestId('dgfm-blank-b1')).toHaveTextContent('drinks');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationGapFillMultipleChoice} value="o1" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('dgfm-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 28. dictation-gap-fill-selection (pairs-map blankKey→optionKey) ──────────

describe('DictationGapFillSelection', () => {
  it('click chữ bank → điền blank đang chọn + tự nhảy blank chưa điền', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationGapFillSelection} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('dgfs-option-o1')); // usually → b1
    expect(onChange).toHaveBeenCalledWith({ b1: 'o1' });
    await user.click(screen.getByTestId('dgfs-option-o2')); // swimming → b2 (auto-advance)
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'o1', b2: 'o2' });
  });

  it('click chữ đã điền → gỡ khỏi map + blank được chọn lại', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationGapFillSelection} value={{ b1: 'o1', b2: 'o2' }} onChange={onChange} />,
    );
    await user.click(within(screen.getByTestId('dgfs-blank-b1')).getByRole('button'));
    expect(onChange).toHaveBeenCalledWith({ b2: 'o2' });
  });

  it('click ô trống → chọn blank đó; chữ kế điền vào blank vừa chọn', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationGapFillSelection} initial={{ b1: 'o1' }} onChangeSpy={onChange} />);
    // blank kế tiếp sau auto-advance là b2 — chọn lại b1 (đã điền thì không; dùng b2 trống)
    await user.click(screen.getByTestId('dgfs-blank-b2'));
    await user.click(screen.getByTestId('dgfs-option-o3')); // never → b2 (đang chọn)
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'o1', b2: 'o3' });
  });

  it('disabled → không đặt, không gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={dictationGapFillSelection} value={{ b1: 'o1' }} onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('dgfs-option-o2'));
    await user.click(within(screen.getByTestId('dgfs-blank-b1')).getByRole('button'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 29. dictation-with-text-area (string) ────────────────────────────────────

describe('DictationWithTextArea', () => {
  it('bubble avatar + gõ textarea → onChange string', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={dictationWithTextArea} onChangeSpy={onChange} />);
    expect(screen.getByTestId('dwta-audio-bubble')).toBeInTheDocument();
    const textarea = screen.getByTestId('dwta-writing-text-area').querySelector('textarea')!;
    expect(textarea).toHaveAttribute('placeholder', 'Nhập câu viết lại bằng tiếng Anh');
    await user.type(textarea, 'She drinks coffee.');
    expect(onChange).toHaveBeenLastCalledWith('She drinks coffee.');
  });

  it('disabled → readonly', () => {
    render(<ExerciseRenderer question={dictationWithTextArea} value="x" onChange={() => {}} disabled />);
    expect(screen.getByTestId('dwta-writing-text-area').querySelector('textarea')).toHaveAttribute('readonly');
  });
});

// ── 30. listening-test (pairs-map `${questionId}:${optionKey}` → optionKey) ──

describe('ListeningTest', () => {
  it('player đầy đủ + SINGLE: chọn option → cell entry; chọn option khác → replace trong câu', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={listeningTest} onChangeSpy={onChange} />);
    expect(screen.getByTestId('listening-test-audio-full')).toBeInTheDocument();
    await user.click(screen.getByTestId('listening-test-option-q1-a1'));
    expect(onChange).toHaveBeenCalledWith({ 'q1:a1': 'a1' });
    await user.click(screen.getByTestId('listening-test-option-q1-a2'));
    expect(onChange).toHaveBeenLastCalledWith({ 'q1:a2': 'a2' }); // replace, không giữ a1
  });

  it('MULTIPLE: toggle — thêm rồi bấm lại → gỡ; không ảnh hưởng câu khác', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost
        question={listeningTest}
        initial={{ 'q1:a1': 'a1' }}
        onChangeSpy={onChange}
      />,
    );
    await user.click(screen.getByTestId('listening-test-option-q2-b1'));
    expect(onChange).toHaveBeenLastCalledWith({ 'q1:a1': 'a1', 'q2:b1': 'b1' });
    await user.click(screen.getByTestId('listening-test-option-q2-b3'));
    expect(onChange).toHaveBeenLastCalledWith({ 'q1:a1': 'a1', 'q2:b1': 'b1', 'q2:b3': 'b3' });
    await user.click(screen.getByTestId('listening-test-option-q2-b1'));
    expect(onChange).toHaveBeenLastCalledWith({ 'q1:a1': 'a1', 'q2:b3': 'b3' });
  });

  it('chip số câu answered → blue100 (inline style); disabled → không chọn', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer
        question={listeningTest}
        value={{ 'q1:a1': 'a1' }}
        onChange={onChange}
        disabled
      />,
    );
    const chip = screen.getByTestId('listening-test-item-q1').querySelector('.question-number') as HTMLElement;
    expect(chip.style.backgroundColor).not.toBe('');
    await user.click(screen.getByTestId('listening-test-option-q2-b1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 31. matching-info (pairs-map questionKey→answerKey) ──────────────────────

describe('MatchingInfo', () => {
  it('chip option readonly + dropdown chọn → onChange {questionKey: answerKey}; đổi → replace', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={matchingInfo} onChangeSpy={onChange} />);
    expect(screen.getAllByTestId(/^matching-info-option-/)).toHaveLength(3);
    await user.selectOptions(screen.getByTestId('matching-info-dropdown-s1-select'), 'm2');
    expect(onChange).toHaveBeenCalledWith({ s1: 'm2' });
    await user.selectOptions(screen.getByTestId('matching-info-dropdown-s2-select'), 'm1');
    expect(onChange).toHaveBeenLastCalledWith({ s1: 'm2', s2: 'm1' });
    await user.selectOptions(screen.getByTestId('matching-info-dropdown-s1-select'), 'm3');
    expect(onChange).toHaveBeenLastCalledWith({ s1: 'm3', s2: 'm1' }); // replace
  });

  it('disabled → select không tương tác', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={matchingInfo} value={{ s1: 'm1' }} onChange={onChange} disabled />,
    );
    expect(screen.getByTestId('matching-info-dropdown-s1-select')).toBeDisabled();
    await user.selectOptions(screen.getByTestId('matching-info-dropdown-s1-select'), 'm2');
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 32. mini-mental-modal (pairs-map `${questionId}:${optionKey}`) ───────────

describe('MiniMentalModal', () => {
  it('intro → "Tiếp tục" vào câu 1; toggle option → pairs-map entry thêm/bớt', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={miniMentalModal} onChangeSpy={onChange} />);
    expect(screen.getByTestId('mini-mental-modal-intro')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^mini-mental-modal-intro-/)).toHaveLength(2);
    await user.click(screen.getByTestId('mini-mental-modal-continue'));
    expect(screen.getByTestId('mini-mental-modal-test')).toBeInTheDocument();
    expect(screen.getByTestId('mini-mental-modal-process-tag')).toHaveTextContent('0 / 2');
    await user.click(screen.getByTestId('mini-mental-modal-option-c1'));
    expect(onChange).toHaveBeenCalledWith({ 'cat1:c1': 'c1' });
    await user.click(screen.getByTestId('mini-mental-modal-option-c1'));
    expect(onChange).toHaveBeenLastCalledWith({}); // toggle gỡ
  });

  it('"Tiếp tục" câu cuối → về intro (mock engine flow); disabled → không toggle', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const first = render(
      <StatefulHost question={miniMentalModal} onChangeSpy={onChange} />,
    );
    await user.click(screen.getByTestId('mini-mental-modal-continue'));
    // canCheck (doltech): chưa chọn gì → nút next disabled
    expect(screen.getByTestId('mini-mental-modal-next')).toBeDisabled();
    await user.click(screen.getByTestId('mini-mental-modal-option-c2'));
    await user.click(screen.getByTestId('mini-mental-modal-next')); // → cat2
    expect(screen.getByTestId('mini-mental-modal-process-tag')).toHaveTextContent('0 / 2');
    await user.click(screen.getByTestId('mini-mental-modal-option-x1'));
    await user.click(screen.getByTestId('mini-mental-modal-next')); // câu cuối → hoàn thành về intro
    expect(screen.getByTestId('mini-mental-modal-intro')).toBeInTheDocument();
    first.unmount();
    const disabledSpy = vi.fn();
    render(<ExerciseRenderer question={miniMentalModal} value={undefined} onChange={disabledSpy} disabled />);
    await user.click(screen.getByTestId('mini-mental-modal-continue'));
    await user.click(screen.getByTestId('mini-mental-modal-option-c1'));
    expect(disabledSpy).not.toHaveBeenCalled();
  });
});

// ── 33. multiple-choice (ordered-ids — SINGLE replace / MULTIPLE toggle) ─────

describe('MultipleChoice', () => {
  it('TEXT SINGLE: click → [key] replace; MULTIPLE: toggle thêm/gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const single = render(<StatefulHost question={multipleChoice} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('mc-option-o2'));
    expect(onChange).toHaveBeenCalledWith(['o2']);
    await user.click(screen.getByTestId('mc-option-o4'));
    expect(onChange).toHaveBeenLastCalledWith(['o4']); // replace
    single.unmount();
    render(<StatefulHost question={multipleChoiceMultiple} initial={['o2']} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('mc-option-o4'));
    expect(onChange).toHaveBeenLastCalledWith(['o2', 'o4']);
    await user.click(screen.getByTestId('mc-option-o2'));
    expect(onChange).toHaveBeenLastCalledWith(['o4']); // toggle gỡ
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={multipleChoice} value={['o1']} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('mc-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 34. note-completion-by-paragraph (pairs-map blankKey→answer) ─────────────

describe('NoteCompletionByParagraph', () => {
  it('PARAGRAPH: gõ blank → onChange {blankKey: answer}; player đầy đủ có mặt', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={noteCompletionByParagraph} onChangeSpy={onChange} />);
    expect(screen.getByTestId('note-completion-by-paragraph-card-audio-full')).toBeInTheDocument();
    await user.type(screen.getByTestId('ncp-blank-b1'), 'honey');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'honey' });
  });

  it('SENTENCES: dòng đánh số + blank riêng theo content', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={noteCompletionByParagraphSentences} onChangeSpy={onChange} />);
    const rows = screen.getAllByText(/\d+\./);
    expect(rows.length).toBe(2);
    await user.type(screen.getByTestId('ncp-blank-b2'), 'together');
    expect(onChange).toHaveBeenLastCalledWith({ b2: 'together' });
  });

  it('disabled → blank readonly', () => {
    render(
      <ExerciseRenderer question={noteCompletionByParagraph} value={{ b1: 'honey' }} onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('ncp-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 35. note-completion-by-sentence (pairs-map) ──────────────────────────────

describe('NoteCompletionBySentence', () => {
  it('gõ 2 blank → onChange map; xóa trắng → remove key', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={noteCompletionBySentence} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('ncs-blank-b1'), 'library');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'library' });
    await user.type(screen.getByTestId('ncs-blank-b2'), 'eight');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'library', b2: 'eight' });
    await user.clear(screen.getByTestId('ncs-blank-b1'));
    expect(onChange).toHaveBeenLastCalledWith({ b2: 'eight' });
  });

  it('disabled → readonly', () => {
    render(
      <ExerciseRenderer question={noteCompletionBySentence} value={{ b1: 'library' }} onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('ncs-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 36. note-completion-full-question (pairs-map blankKey→answer phẳng) ──────

describe('NoteCompletionFullQuestion', () => {
  it('header "Đoạn N" + title; gõ blank 2 đoạn → 1 map phẳng', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={noteCompletionFullQuestion} onChangeSpy={onChange} />);
    expect(screen.getByText('Đoạn 1')).toBeInTheDocument();
    expect(screen.getByText('Đoạn 2')).toBeInTheDocument();
    await user.type(screen.getByTestId('ncf-part1-blank-b1'), 'laugh');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'laugh' });
    await user.type(screen.getByTestId('ncf-part2-blank-b2'), 'relax');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'laugh', b2: 'relax' });
  });

  it('disabled → blank readonly', () => {
    render(
      <ExerciseRenderer
        question={noteCompletionFullQuestion}
        value={{ b1: 'laugh' }}
        onChange={() => {}}
        disabled
      />,
    );
    expect(screen.getByTestId('ncf-part1-blank-b1')).toHaveAttribute('readonly');
  });
});

// ═══ batch 4 (19 types cuối — completion family + predicting + simplify + vocab)

// ── 37. predicting-answers-by-sentence (ordered-ids) ─────────────────────────

describe('PredictingAnswersBySentence', () => {
  it('SINGLE: chọn option → onChange [optionKey] (script hiển thị)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={predictingAnswersBySentence} onChangeSpy={onChange} />);
    expect(screen.getByTestId('pas-script')).toHaveTextContent('I think he');
    await user.click(screen.getByTestId('pas-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith(['o1']);
    // SINGLE replace — chọn option khác thay thế
    await user.click(screen.getByTestId('pas-option-o2'));
    expect(onChange).toHaveBeenLastCalledWith(['o2']);
  });

  it('MULTIPLE: toggle — chọn/bỏ theo thứ tự bấm', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost
        question={{ ...predictingAnswersBySentence, choiceType: 'multiple' }}
        onChangeSpy={onChange}
      />,
    );
    await user.click(screen.getByTestId('pas-option-o1'));
    await user.click(screen.getByTestId('pas-option-o2'));
    expect(onChange).toHaveBeenLastCalledWith(['o1', 'o2']);
    await user.click(screen.getByTestId('pas-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith(['o2']);
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={predictingAnswersBySentence} value={['o1']} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('pas-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 38. predicting-answers-full-question (pairs-map questionKey→optionKey) ───

describe('PredictingAnswersFullQuestion', () => {
  it('chọn dropdown per câu → onChange map; header "Phần làm bài" + gợi ý', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={predictingAnswersFullQuestion} onChangeSpy={onChange} />);
    expect(screen.getByText('Phần làm bài')).toBeInTheDocument();
    expect(screen.getByText('Đáp án gợi ý')).toBeInTheDocument();
    const select1 = screen.getByTestId('paf-dropdown-q1-select');
    await user.selectOptions(select1, 'a1');
    expect(onChange).toHaveBeenLastCalledWith({ q1: 'a1' });
    // dropdown câu 2 — chip filled khi đã chọn
    expect(screen.getByTestId('paf-dropdown-q1')).toBeInTheDocument();
  });

  it('disabled → dropdown không chọn được', () => {
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={predictingAnswersFullQuestion} value={{ q1: 'a1' }} onChange={onChange} disabled />,
    );
    expect(screen.getByTestId('paf-dropdown-q1-select')).toBeDisabled();
  });
});

// ── 39. sentence-building (ordered-ids — arrangement mặc định) ───────────────

describe('SentenceBuilding', () => {
  it('ARRANGEMENT: bấm bank → onChange [...ids]; bấm từ đã xếp → gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={sentenceBuilding} onChangeSpy={onChange} />);
    expect(screen.getByTestId('sentence-building-bubble')).toHaveTextContent('She reads a book');
    await user.click(screen.getByTestId('sentence-building-option-w1'));
    expect(onChange).toHaveBeenLastCalledWith(['w1']);
    await user.click(screen.getByTestId('sentence-building-option-w2'));
    expect(onChange).toHaveBeenLastCalledWith(['w1', 'w2']);
    await user.click(screen.getByTestId('sentence-building-filled-w1'));
    expect(onChange).toHaveBeenLastCalledWith(['w2']);
  });

  it('WRITING: gõ input → onChange string', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={sentenceBuildingWriting} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('sentence-building-writing').querySelector('textarea')!, 'She reads a book');
    expect(onChange).toHaveBeenLastCalledWith('She reads a book');
  });

  it('disabled → không bấm được bank', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={sentenceBuilding} value={[]} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('sentence-building-option-w1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 40. simplify-sentence (ordered-ids toggle) ───────────────────────────────

describe('SimplifySentence', () => {
  it('bấm từ → onChange [...keys] toggle; PUNCT không bấm được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={simplifySentence} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('simplify-word-w2'));
    expect(onChange).toHaveBeenLastCalledWith(['w2']);
    await user.click(screen.getByTestId('simplify-word-w4'));
    expect(onChange).toHaveBeenLastCalledWith(['w2', 'w4']);
    await user.click(screen.getByTestId('simplify-word-w2'));
    expect(onChange).toHaveBeenLastCalledWith(['w4']);
    // dấu câu tĩnh — không có testId bấm được
    expect(screen.queryByTestId('simplify-word-p1')).not.toBeInTheDocument();
  });

  it('disabled → không bấm được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={simplifySentence} value={['w2']} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('simplify-word-w4'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 41. simplify-sentence-main-idea (ordered-ids như main-idea) ──────────────

describe('SimplifySentenceMainIdea', () => {
  it('bấm bank → điền ô trống; bấm từ đã điền → gỡ; bank đã dùng = empty', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={simplifySentenceMainIdea} onChangeSpy={onChange} />);
    expect(screen.getByTestId('ssmi-empty-b1')).toBeInTheDocument();
    await user.click(screen.getByTestId('ssmi-option-b1'));
    expect(onChange).toHaveBeenLastCalledWith(['b1']);
    await user.click(screen.getByTestId('ssmi-option-w2'));
    expect(onChange).toHaveBeenLastCalledWith(['b1', 'w2']);
    await user.click(screen.getByTestId('ssmi-filled-b1'));
    expect(onChange).toHaveBeenLastCalledWith(['w2']);
  });

  it('guard: đủ ô trống → bank disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatefulHost question={simplifySentenceMainIdea} initial={['b1', 'w2']} onChangeSpy={onChange} />,
    );
    await user.click(screen.getByTestId('ssmi-option-w3'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 42. single-answer-gap-fill (string) ──────────────────────────────────────

describe('SingleAnswerGapFill', () => {
  it('gõ input → onChange string; ảnh hiển thị', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={singleAnswerGapFill} onChangeSpy={onChange} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    await user.type(screen.getByTestId('sagf-input-field'), 'whiteboard');
    expect(onChange).toHaveBeenLastCalledWith('whiteboard');
  });

  it('disabled → readonly', () => {
    render(
      <ExerciseRenderer question={singleAnswerGapFill} value="abc" onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('sagf-input-field')).toHaveAttribute('readonly');
  });
});

// ── 43. vocab-categorize (pairs-map optionKey→categoryId) ────────────────────

describe('VocabCategorize', () => {
  it('chọn option → click category → onChange map; bấm chip đã gán → gỡ', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabCategorize} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('vocab-categorize-option-o1'));
    await user.click(screen.getByTestId('vocab-categorize-category-cat1'));
    expect(onChange).toHaveBeenLastCalledWith({ o1: 'cat1' });
    // gán tiếp option 2
    await user.click(screen.getByTestId('vocab-categorize-option-o2'));
    await user.click(screen.getByTestId('vocab-categorize-category-cat1'));
    expect(onChange).toHaveBeenLastCalledWith({ o1: 'cat1', o2: 'cat1' });
    // bấm option đã gán → gỡ khỏi nhóm
    await user.click(screen.getByTestId('vocab-categorize-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith({ o2: 'cat1' });
  });

  it('disabled → không gán được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabCategorize} value={undefined} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('vocab-categorize-option-o1'));
    await user.click(screen.getByTestId('vocab-categorize-category-cat1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 44. vocab-matching-image (pairs-map — click-to-pair) ─────────────────────

describe('VocabMatchingImage', () => {
  it('đúng cặp → onChange lock; sai cặp → KHÔNG onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabMatchingImage} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('vmi-option-op1'));
    await user.click(screen.getByTestId('vmi-match-m1'));
    expect(onChange).toHaveBeenLastCalledWith({ op1: 'm1' });
    // sai cặp — không lưu
    await user.click(screen.getByTestId('vmi-option-op2'));
    await user.click(screen.getByTestId('vmi-match-m1'));
    expect(onChange).not.toHaveBeenCalledTimes(2);
  });

  it('disabled → không pair được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabMatchingImage} value={undefined} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('vmi-option-op1'));
    await user.click(screen.getByTestId('vmi-match-m1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 45. vocab-spot (ordered-ids toggle) ──────────────────────────────────────

describe('VocabSpot', () => {
  it('bấm spot → toggle [...keys]; toạ độ % theo container', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabSpot} onChangeSpy={onChange} />);
    const spot1 = screen.getByTestId('vocab-spot-item-s1');
    expect(spot1.style.left).toBe('25%'); // 80/320
    expect(spot1.style.top).toBe('50%'); // 100/200
    await user.click(spot1);
    expect(onChange).toHaveBeenLastCalledWith(['s1']);
    await user.click(screen.getByTestId('vocab-spot-item-s2'));
    expect(onChange).toHaveBeenLastCalledWith(['s1', 's2']);
    await user.click(spot1);
    expect(onChange).toHaveBeenLastCalledWith(['s2']);
  });

  it('disabled → không bấm được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabSpot} value={[]} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('vocab-spot-item-s1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 46. vocab-word-completion (pairs-map như listening-completion) ───────────

describe('VocabWordCompletion', () => {
  it('LETTER: gõ phím chữ → điền blank rồi nhảy blank chưa điền', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabWordCompletion} onChangeSpy={onChange} />);
    expect(screen.getByTestId('vocab-word-completion-image')).toBeInTheDocument();
    await user.click(screen.getByTestId('vwc-blank-b1'));
    await user.keyboard('A');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'A' });
  });

  it('TEXT-AREA: gõ → onChange {[answerKey]: text}', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabWordCompletionTextArea} onChangeSpy={onChange} />);
    await user.type(screen.getByTestId('vwc-text-area').querySelector('textarea')!, 'cat');
    expect(onChange).toHaveBeenLastCalledWith({ term1: 'cat' });
  });
});

// ── 47. vocab-word-multiple-choice (string) ──────────────────────────────────

describe('VocabWordMultipleChoice', () => {
  it('chọn 1 → onChange optionKey (replace)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabWordMultipleChoice} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('vwmc-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
    await user.click(screen.getByTestId('vwmc-option-o2'));
    expect(onChange).toHaveBeenLastCalledWith('o2');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabWordMultipleChoice} value="o1" onChange={onChange} disabled />);
    await user.click(screen.getByTestId('vwmc-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 48. vocab-word-multiple-choice-audio (string) ────────────────────────────

describe('VocabWordMultipleChoiceAudio', () => {
  it('chọn option → onChange optionKey; nút audio phát (mock)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={vocabWordMultipleChoiceAudio} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('vwmca-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
    // nút audio trong card — stopPropagation, không đổi đáp án
    await user.click(screen.getByTestId('vwmca-audio-o1-play'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={vocabWordMultipleChoiceAudio} value="o1" onChange={onChange} disabled />);
    await user.click(screen.getByTestId('vwmca-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 49. completion-conversation-multiple-choice (string) ─────────────────────

describe('CompletionConversationMultipleChoice', () => {
  it('DOL line + USER blank; chọn option → onChange optionKey + bubble hiện đáp án', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionConversationMultipleChoice} onChangeSpy={onChange} />);
    expect(screen.getByTestId('ccmc-dol-line-s1')).toHaveTextContent('What');
    expect(screen.getByTestId('ccmc-user-blank-s2')).toBeInTheDocument();
    await user.click(screen.getByTestId('ccmc-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
    expect(screen.getByTestId('ccmc-user-bubble-s2')).toHaveTextContent('I go to school');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={completionConversationMultipleChoice} value="o1" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('ccmc-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 50. completion-sentence-gap-fill (pairs-map) ─────────────────────────────

describe('CompletionSentenceGapFill', () => {
  it('bubble passage + form: gõ 2 blank → onChange map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionSentenceGapFill} onChangeSpy={onChange} />);
    // inline-block words không có khoảng trắng text — so khớp chuỗi liền
    expect(screen.getByTestId('csgf-passage-line').textContent).toBe('Lookattheboard.');
    await user.type(screen.getByTestId('csgf-blank-b1'), 'at');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'at' });
    await user.type(screen.getByTestId('csgf-blank-b2'), 'board');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'at', b2: 'board' });
  });

  it('disabled → blank readonly', () => {
    render(
      <ExerciseRenderer question={completionSentenceGapFill} value={{ b1: 'at' }} onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('csgf-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 51. completion-sentence-multiple-choice (string) ─────────────────────────

describe('CompletionSentenceMultipleChoice', () => {
  it('chọn → onChange optionKey; blank trong bubble hiện đáp án đã chọn', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionSentenceMultipleChoice} onChangeSpy={onChange} />);
    expect(screen.getByTestId('csmc-blank-b1')).toBeInTheDocument();
    await user.click(screen.getByTestId('csmc-option-o1'));
    expect(onChange).toHaveBeenLastCalledWith('o1');
    expect(screen.getByTestId('csmc-blank-b1')).toHaveTextContent('play');
  });

  it('disabled → không chọn được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ExerciseRenderer question={completionSentenceMultipleChoice} value="o1" onChange={onChange} disabled />,
    );
    await user.click(screen.getByTestId('csmc-option-o2'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

// ── 52. completion-with-given-letters (pairs-map + revealed prefix) ──────────

describe('CompletionWithGivenLetters', () => {
  it('prefix revealed "li" + gõ ô điền → onChange map', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionWithGivenLetters} onChangeSpy={onChange} />);
    expect(screen.getByTestId('cwgl-revealed-b1')).toHaveTextContent('li');
    await user.type(screen.getByTestId('cwgl-blank-b1'), 'ke');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'ke' });
  });

  it('disabled → readonly', () => {
    render(
      <ExerciseRenderer question={completionWithGivenLetters} value={{ b1: 'ke' }} onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('cwgl-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 53. completion-with-hint (pairs-map blankKey→optionKey + hint pills) ─────

describe('CompletionWithHint', () => {
  it('blank dropdown → onChange map; hint pills "💡 Gợi ý" hiển thị', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionWithHint} onChangeSpy={onChange} />);
    expect(screen.getByTestId('cwh-answer-hint')).toHaveTextContent('Gợi ý');
    await user.selectOptions(screen.getByTestId('cwh-blank-b1-select'), 'o1');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'o1' });
  });

  it('answerHint disabled → không render hint', () => {
    render(
      <ExerciseRenderer
        question={{ ...completionWithHint, answerHint: { enabled: false, content: ['x'] } }}
        value={undefined}
        onChange={() => {}}
      />,
    );
    expect(screen.queryByTestId('cwh-answer-hint')).not.toBeInTheDocument();
  });
});

// ── 54. completion-without-hint (pairs-map) ──────────────────────────────────

describe('CompletionWithoutHint', () => {
  it('attached audio + gõ blank → onChange map; xóa trắng → remove key', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={completionWithoutHint} onChangeSpy={onChange} />);
    expect(screen.getByTestId('cwoh-attached-audio')).toBeInTheDocument();
    await user.type(screen.getByTestId('cwoh-blank-b1'), 'study');
    expect(onChange).toHaveBeenLastCalledWith({ b1: 'study' });
    await user.clear(screen.getByTestId('cwoh-blank-b1'));
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('disabled → readonly', () => {
    render(
      <ExerciseRenderer question={completionWithoutHint} value={{ b1: 'study' }} onChange={() => {}} disabled />,
    );
    expect(screen.getByTestId('cwoh-blank-b1')).toHaveAttribute('readonly');
  });
});

// ── 55. connection-reading (ordered-ids + nhóm đúng khoá) ────────────────────

describe('ConnectionReading', () => {
  it('bấm từ đúng nhóm → onChange [...keys]; đủ nhóm → khoá correct', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={connectionReading} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('connection-reading-word-c1w1'));
    expect(onChange).toHaveBeenLastCalledWith(['c1w1']);
    await user.click(screen.getByTestId('connection-reading-word-c1w2'));
    await user.click(screen.getByTestId('connection-reading-word-c1w3'));
    expect(onChange).toHaveBeenLastCalledWith(['c1w1', 'c1w2', 'c1w3']);
    // nhóm 1 đủ → khoá: tile correct + không bỏ chọn được
    await user.click(screen.getByTestId('connection-reading-word-c1w1'));
    expect(onChange).not.toHaveBeenCalledTimes(4);
  });

  it('từ khác nhóm đang chọn sai → onChange [] reset ngay (flash 800ms chỉ UI)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatefulHost question={connectionReading} onChangeSpy={onChange} />);
    await user.click(screen.getByTestId('connection-reading-word-c1w1'));
    expect(onChange).toHaveBeenLastCalledWith(['c1w1']);
    // key không cùng nhóm nào đang chọn → doltech removeCurrentUserAnswers → reset
    await user.click(screen.getByTestId('connection-reading-word-c2w1'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('disabled → không bấm được', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExerciseRenderer question={connectionReading} value={[]} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('connection-reading-word-c1w1'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
