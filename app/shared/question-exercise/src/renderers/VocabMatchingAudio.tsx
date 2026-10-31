// 5/12. vocab-matching-audio — port doltech VocabMatchingAudioPage
// (question-pages/VocabMatchingAudioPage/components/BlockItemVocabMatchingAudio
// Answer/MatchingAnswerSelection, inputType audio): như vocab-matching-text
// nhưng cột PHẢI là nút phát audio của match option (ExerciseOptionContentAudio)
// thay vì text.
//
// Value contract (HOI-9): pairs-map — Record<optionKey, matchKey>.
import type { ExerciseRendererProps } from '../registry';
import { VocabMatchingBase, MatchAudioContent } from './VocabMatchingText';

export function VocabMatchingAudio(props: ExerciseRendererProps) {
  return (
    <VocabMatchingBase
      {...props}
      renderMatchContent={(no, match) => <MatchAudioContent no={no} url={match.audio?.url} />}
    />
  );
}
