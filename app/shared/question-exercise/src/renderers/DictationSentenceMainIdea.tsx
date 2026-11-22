// 24/24. dictation-sentence-main-idea — port doltech
// DictationSentenceMainIdeaPage (BlockItemDictationSentenceMainIdeaAudio —
// ExerciseAudioBubbleAvatar: bubble avatar + BubbleAudio padding 16px 24px với
// 2 nút 40×40 thường/chậm divider 1px neutral20 gap 16 — + MainIdeaAnswerSheet
// + MainIdeaWordSelection):
//  - AnswerSheet: giấy kẻ dòng (ExerciseAnswerLinePaper rowHeight 54 spacing
//    16) + TỪNG word non-PUNCT là 1 ô: đã điền → ExerciseWordButton (click
//    GỠ), chưa → EmptyBox (width = calculateTextLength + 2×20, height 48,
//    viền 1px neutral40 radius 16); PUNCT → text medium/18-24 neutral180.
//  - WordSelection: bank WordButton center wrap gap 8 — click ĐIỀN (guard số
//    đáp án < số word non-PUNCT), đã dùng = empty.
// (Result correct/incorrect/missed + MIN word — branch submitted, engine.)
//
// doltech: options.key TRÙNG words.key (option chính là từ bị lấy khỏi câu)
// → Value contract (HOI-9): ordered-ids — mảng wordKey đã điền theo thứ tự
// bấm (remove lọc theo key, doltech removeUserAnswers).
import type { ExerciseRendererProps } from '../registry';
import type { DictationSentenceMainIdeaQuestion } from '../types';
import { asOrderedIds } from '../types';
import {
  AnswerLinePaper,
  BubbleAvatar,
  EmptyWordBox,
  ExerciseCard,
  ExerciseHeading,
  WordButton,
  approxTextWidth18,
  useExerciseStyles,
} from './shared';
import { colorsV2 } from '../../../dol-theme';

export function DictationSentenceMainIdea({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as DictationSentenceMainIdeaQuestion;
  const filledKeys = asOrderedIds(value);
  const valueOf = new Map(q.options.map((o) => [o.key, o.value]));
  const fillableWords = q.words.filter((w) => w.type !== 'PUNCTUATION');
  const usedOptions = new Set(filledKeys);

  const place = (optionKey: string) => {
    if (disabled) return;
    if (filledKeys.length >= fillableWords.length) return; // doltech guard
    if (usedOptions.has(optionKey)) return;
    onChange([...filledKeys, optionKey]);
  };
  const removeAt = (wordKey: string) => {
    if (disabled || !filledKeys.includes(wordKey)) return;
    onChange(filledKeys.filter((key) => key !== wordKey));
  };

  return (
    <ExerciseCard testId="dictation-sentence-main-idea-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemDictationSentenceMainIdeaAudio — bubble avatar + audio */}
      {q.audio ? (
        <div
          data-testid="main-idea-audio"
          style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 32 }}
        >
          <BubbleAvatar src={q.avatar?.path} alt="speaker" side="right" />
          <div
            style={{
              backgroundColor: colorsV2.white100,
              border: `1px solid ${colorsV2.neutral40}`,
              borderRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 24px' }}>
              <MainIdeaAudioButton testId="main-idea-audio-normal" url={q.audio.url} label="Phát audio" />
              <span style={{ width: 1, alignSelf: 'stretch', backgroundColor: colorsV2.neutral20 }} />
              <MainIdeaAudioButton testId="main-idea-audio-slow" url={q.audio.url} label="Phát chậm" slow />
            </div>
          </div>
        </div>
      ) : null}
      {/* BlockItemDictationSentenceMainIdeaAnswer — verticalSpace(40) */}
      <div style={{ display: 'grid', gap: 40 }}>
        {/* MainIdeaAnswerSheet — giấy kẻ dòng rowHeight 54 spacing 16 */}
        <div className="main-idea-answer-sheet" style={{ position: 'relative' }}>
          <AnswerLinePaper rowHeight={54} rowSpacing={16} />
          <div
            className="main-idea-answer-list"
            style={{
              position: 'relative',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              columnGap: 16,
              rowGap: 8,
            }}
          >
            {q.words.map((word) => {
              if (word.type === 'PUNCTUATION') {
                return (
                  <span
                    key={word.key}
                    className="main-idea-answer"
                    style={{ paddingBottom: 6, ...textStyle }}
                  >
                    {word.value}
                  </span>
                );
              }
              const filled = filledKeys.includes(word.key);
              return (
                <span key={word.key} className="main-idea-answer" style={{ paddingBottom: 6 }}>
                  {filled ? (
                    <WordButton
                      testId={`main-idea-filled-${word.key}`}
                      text={valueOf.get(word.key) ?? word.value}
                      onClick={() => removeAt(word.key)}
                    />
                  ) : (
                    <EmptyWordBox
                      testId={`main-idea-empty-${word.key}`}
                      width={approxTextWidth18(valueOf.get(word.key) ?? word.value)}
                    />
                  )}
                </span>
              );
            })}
          </div>
        </div>
        {/* MainIdeaWordSelection — bank center wrap gap 8 */}
        <div
          className="main-idea-word-selection"
          style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}
        >
          {q.options.map((option) => (
            <WordButton
              key={option.key}
              testId={`main-idea-option-${option.key}`}
              text={option.value}
              empty={usedOptions.has(option.key)}
              disabled={disabled || filledKeys.length >= fillableWords.length}
              onClick={() => place(option.key)}
            />
          ))}
        </div>
      </div>
    </ExerciseCard>
  );
}

/** Nút audio 40×40 — doltech AudioButton trong ExerciseAudioBubbleAvatar. */
function MainIdeaAudioButton({
  url,
  label,
  slow,
  testId,
}: {
  url: string;
  label: string;
  slow?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      onClick={() => {
        try {
          const Ctor = (globalThis as { Audio?: typeof Audio }).Audio;
          const audio = Ctor ? new Ctor(url) : null;
          audio?.play()?.catch?.(() => undefined);
        } catch {
          /* jsdom / môi trường không audio — bỏ qua */
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        width: 40,
        height: 40,
        minWidth: 40,
        minHeight: 40,
        fontSize: 24,
        color: colorsV2.blue100,
        backgroundColor: 'transparent',
        border: 'none',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <span aria-hidden="true">▶</span>
      {slow ? <span style={{ fontSize: 10, fontWeight: 700 }}>0.75x</span> : null}
    </button>
  );
}

const textStyle = {
  fontSize: 18,
  lineHeight: '24px',
  fontWeight: 500,
  color: colorsV2.neutral180,
} as const;
