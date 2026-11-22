// 30/36. listening-test — port doltech ListeningTestPage (ExerciseAudioFull +
// BlockListListeningTestAnswers): player đầy đủ (±15s / play-pause /
// progress + time / speed 1x-0.75x — playback mock) + danh sách câu hỏi:
// chip số 28×28 nền black80 → answered blue100, questionText bold/20-28 ml
// 14, options grid gap 16 (SHORT ≥744 2 cột), divider 1px neutral20 space 32
// giữa các câu. doltech setUserAnswers: SINGLE replace answers của questionId,
// MULTIPLE toggle từng option.
//
// Value contract (HOI-9): pairs-map — Record<`${questionId}:${optionKey}`,
// optionKey> — mỗi entry = 1 ô đã chọn (key composite vì option key chỉ
// unique trong 1 câu; MULTIPLE = nhiều entry cùng questionId).
import type { ExerciseRendererProps } from '../registry';
import type { ListeningTestQuestion, ListeningTestQuestionItem } from '../types';
import { asPairsMap } from '../types';
import { colorsV2 } from '../../../dol-theme';
import {
  AudioPlayerFull,
  ExerciseCard,
  ExerciseHeading,
  OptionCard,
  OptionCardText,
  listeningSelectionKey,
  useExerciseStyles,
} from './shared';

export function ListeningTest({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as ListeningTestQuestion;
  const selections = asPairsMap(value);

  const toggle = (item: ListeningTestQuestionItem, optionKey: string) => {
    if (disabled) return;
    const cellKey = listeningSelectionKey(item.id, optionKey);
    const multiple = item.choiceType === 'multiple';
    if (multiple) {
      // doltech MULTIPLE: bấm lại → gỡ khỏi answers của câu
      const next = { ...selections };
      if (next[cellKey]) delete next[cellKey];
      else next[cellKey] = optionKey;
      onChange(next);
      return;
    }
    // doltech SINGLE: replace answers của câu
    const next: Record<string, string> = {};
    for (const [key, val] of Object.entries(selections)) {
      if (!key.startsWith(`${item.id}:`)) next[key] = val;
    }
    next[cellKey] = optionKey;
    onChange(next);
  };

  const answeredCount = (item: ListeningTestQuestionItem) =>
    Object.keys(selections).filter((key) => key.startsWith(`${item.id}:`)).length;

  return (
    <ExerciseCard testId="listening-test-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* ExerciseAudioFull — viewMode LONG */}
      {q.audio ? <AudioPlayerFull testId="listening-test-audio-full" url={q.audio.url} disabled={disabled} /> : null}
      {/* BlockListListeningTestAnswers — divider space 32 giữa các câu */}
      <div className="block-list-listening-test-forms" data-testid="listening-test-list">
        {q.questions.map((item, index) => {
          const answered = answeredCount(item) > 0;
          const twoCols = item.textType !== 'long';
          return (
            <div key={item.id}>
              {/* BlockItemListeningTestAnswer — verticalSpace 28 */}
              <div data-testid={`listening-test-item-${item.id}`} style={{ padding: '28px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {/* QuestionNumber 28×28 black80 radius 8 → answered blue100 */}
                  <span
                    className="question-number"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 28,
                      minWidth: 28,
                      height: 28,
                      backgroundColor: answered ? colorsV2.blue100 : colorsV2.black80,
                      color: colorsV2.white100,
                      borderRadius: 8,
                      fontSize: 16,
                      lineHeight: '24px',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {index + 1}
                  </span>
                  <span
                    style={{
                      fontSize: 20,
                      lineHeight: '28px',
                      fontWeight: 700,
                      color: colorsV2.neutral180,
                      marginLeft: 14,
                    }}
                  >
                    {item.questionDetail}
                  </span>
                </div>
                {/* Options — grid gap 16, SHORT 2 cột (LONG 1 cột) */}
                <div
                  className={`test-options ${item.textType ?? 'short'}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: twoCols ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
                    gap: 16,
                  }}
                >
                  {item.options.map((option, optionIndex) => {
                    const cellKey = listeningSelectionKey(item.id, option.key);
                    const isSelected = Boolean(selections[cellKey]);
                    return (
                      <OptionCard
                        key={option.key}
                        testId={`listening-test-option-${item.id}-${option.key}`}
                        selected={isSelected}
                        fill
                        disabled={disabled}
                        onClick={() => toggle(item, option.key)}
                      >
                        <OptionCardText no={optionIndex + 1} text={option.value} />
                      </OptionCard>
                    );
                  })}
                </div>
              </div>
              {index < q.questions.length - 1 ? (
                <hr
                  aria-hidden="true"
                  style={{ border: 'none', borderTop: `1px solid ${colorsV2.neutral20}`, margin: 0 }}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </ExerciseCard>
  );
}
