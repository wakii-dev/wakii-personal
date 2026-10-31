// Registry contract HOI-9 — 55 renderer (batch 1 + batch 2 + batch 3 +
// batch 4) + value contracts (2 nguồn không được lệch: registry def ↔
// EXERCISE_VALUE_CONTRACTS types.ts).
import { describe, it, expect } from 'vitest';

import {
  EXERCISE_QUESTION_TYPES,
  EXERCISE_VALUE_CONTRACTS,
  type ExerciseQuestionType,
} from './types';
import {
  registerExerciseRenderer,
  resolveExerciseRenderer,
  registeredExerciseRendererIds,
  type ExerciseRendererDef,
} from './registry';
import { registerAllExerciseRenderers } from './renderers/registerAll';

/** componentKey ↔ file src/renderers/<key>.tsx (trace contract). */
const EXPECTED_KEYS: Record<ExerciseQuestionType, string> = {
  dictation: 'Dictation',
  'dictation-with-arrangement': 'DictationWithArrangement',
  'gap-fill': 'GapFill',
  'vocab-matching-text': 'VocabMatchingText',
  'vocab-matching-audio': 'VocabMatchingAudio',
  'word-scramble': 'WordScramble',
  'sentence-arrangement': 'SentenceArrangement',
  'completion-sentence-arrangement': 'CompletionSentenceArrangement',
  'error-detection': 'ErrorDetection',
  repeating: 'Repeating',
  'speaking-mini-mock-simple': 'SpeakingMiniMockSimple',
  'vocab-labeling': 'VocabLabeling',
  // batch 2 (audio-family)
  'vocab-listening-and-gap-fill': 'VocabListeningAndGapFill',
  'vocab-listening-completion': 'VocabListeningCompletion',
  'vocab-listening-multiple-choice': 'VocabListeningMultipleChoice',
  'vocab-illustrated-listening-text-area': 'VocabIllustratedListeningTextArea',
  'vocab-illustrated-listening-word-multiple-choice': 'VocabIllustratedListeningWordMultipleChoice',
  'vocab-illustrated-listening-word-scramble': 'VocabIllustratedListeningWordScramble',
  conversation: 'Conversation',
  'repeating-simple': 'RepeatingSimple',
  'speaking-mini-mock-cue-card': 'SpeakingMiniMockCueCard',
  'speaking-mini-mock-image': 'SpeakingMiniMockImage',
  'dictation-connection-and-relationship': 'DictationConnectionAndRelationship',
  'dictation-sentence-main-idea': 'DictationSentenceMainIdea',
  // batch 3
  'dictation-sentence-multiple-choice': 'DictationSentenceMultipleChoice',
  'dictation-word-multiple-choice': 'DictationWordMultipleChoice',
  'dictation-gap-fill-multiple-choice': 'DictationGapFillMultipleChoice',
  'dictation-gap-fill-selection': 'DictationGapFillSelection',
  'dictation-with-text-area': 'DictationWithTextArea',
  'listening-test': 'ListeningTest',
  'matching-info': 'MatchingInfo',
  'mini-mental-modal': 'MiniMentalModal',
  'multiple-choice': 'MultipleChoice',
  'note-completion-by-paragraph': 'NoteCompletionByParagraph',
  'note-completion-by-sentence': 'NoteCompletionBySentence',
  'note-completion-full-question': 'NoteCompletionFullQuestion',
  // batch 4 (19 types cuối)
  'predicting-answers-by-sentence': 'PredictingAnswersBySentence',
  'predicting-answers-full-question': 'PredictingAnswersFullQuestion',
  'sentence-building': 'SentenceBuilding',
  'simplify-sentence': 'SimplifySentence',
  'simplify-sentence-main-idea': 'SimplifySentenceMainIdea',
  'single-answer-gap-fill': 'SingleAnswerGapFill',
  'vocab-categorize': 'VocabCategorize',
  'vocab-matching-image': 'VocabMatchingImage',
  'vocab-spot': 'VocabSpot',
  'vocab-word-completion': 'VocabWordCompletion',
  'vocab-word-multiple-choice': 'VocabWordMultipleChoice',
  'vocab-word-multiple-choice-audio': 'VocabWordMultipleChoiceAudio',
  'completion-conversation-multiple-choice': 'CompletionConversationMultipleChoice',
  'completion-sentence-gap-fill': 'CompletionSentenceGapFill',
  'completion-sentence-multiple-choice': 'CompletionSentenceMultipleChoice',
  'completion-with-given-letters': 'CompletionWithGivenLetters',
  'completion-with-hint': 'CompletionWithHint',
  'completion-without-hint': 'CompletionWithoutHint',
  'connection-reading': 'ConnectionReading',
};

// ── Surface (mirror question/registry.spec.ts) ───────────────────────────────

describe('exercise renderer registry (surface)', () => {
  it('register → resolve trả đúng def (kèm Component)', () => {
    const def: ExerciseRendererDef = {
      componentKey: 'SpecOnly',
      valueContract: 'string',
      Component: () => null,
    };
    registerExerciseRenderer('spec:only', def);
    expect(resolveExerciseRenderer('spec:only')).toEqual(def);
  });

  it('resolve type lạ → throw loud (không silent default)', () => {
    expect(() => resolveExerciseRenderer('khong-ton-tai')).toThrow(
      'no exercise renderer for khong-ton-tai',
    );
  });

  it('re-register (overwrite) — def cuối thắng', () => {
    registerExerciseRenderer('spec:overwrite', {
      componentKey: 'A',
      valueContract: 'string',
      Component: () => null,
    });
    registerExerciseRenderer('spec:overwrite', {
      componentKey: 'B',
      valueContract: 'string',
      Component: () => null,
    });
    expect(resolveExerciseRenderer('spec:overwrite').componentKey).toBe('B');
  });
});

// ── 55 renderer (batch 1 + batch 2 + batch 3 + batch 4) ──────────────────────

describe('55 exercise renderer (registerAllExerciseRenderers)', () => {
  registerAllExerciseRenderers(); // idempotent

  it('đủ 55 id — không thiếu, không thừa (so EXERCISE_QUESTION_TYPES)', () => {
    const ids = registeredExerciseRendererIds().filter((id) => !id.startsWith('spec:'));
    expect(ids).toHaveLength(EXERCISE_QUESTION_TYPES.length);
    expect([...ids].sort()).toEqual([...EXERCISE_QUESTION_TYPES].sort());
  });

  it('mỗi def đều cắm Component (renderer thật, không chỉ schema)', () => {
    for (const id of EXERCISE_QUESTION_TYPES) {
      const def = resolveExerciseRenderer(id);
      expect(def.Component, `Component của ${id}`).toBeDefined();
    }
  });

  it('componentKey khớp file renderer (trace contract)', () => {
    for (const id of EXERCISE_QUESTION_TYPES) {
      expect(resolveExerciseRenderer(id).componentKey, id).toBe(EXPECTED_KEYS[id]);
    }
  });

  it('valueContract mirror EXERCISE_VALUE_CONTRACTS — registry không thể lệch types', () => {
    for (const id of EXERCISE_QUESTION_TYPES) {
      expect(resolveExerciseRenderer(id).valueContract, id).toBe(EXERCISE_VALUE_CONTRACTS[id]);
    }
  });

  it('gọi lần 2 không nhân bản id (idempotent)', () => {
    registerAllExerciseRenderers();
    const ids = registeredExerciseRendererIds().filter((id) => !id.startsWith('spec:'));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ── Value contracts (HOI-9 chốt shape onChange của từng family) ──────────────

describe('value contracts (batch 1 + batch 2 + batch 3 + batch 4)', () => {
  it('dictation + word-scramble + multiple-choice/text-area family = string', () => {
    expect(EXERCISE_VALUE_CONTRACTS['dictation']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['word-scramble']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['vocab-listening-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['vocab-illustrated-listening-text-area']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['vocab-illustrated-listening-word-multiple-choice']).toBe('string');
    // batch 3 — chọn-1 / text nhập
    expect(EXERCISE_VALUE_CONTRACTS['dictation-sentence-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['dictation-word-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['dictation-gap-fill-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['dictation-with-text-area']).toBe('string');
    // batch 4 — chọn-1 / text nhập
    expect(EXERCISE_VALUE_CONTRACTS['single-answer-gap-fill']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['vocab-word-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['vocab-word-multiple-choice-audio']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['completion-conversation-multiple-choice']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['completion-sentence-multiple-choice']).toBe('string');
  });

  it('matching family + gap-fill + vocab-labeling + vocab-listening family = pairs-map', () => {
    for (const id of [
      'vocab-matching-text',
      'vocab-matching-audio',
      'gap-fill',
      'vocab-labeling',
      'vocab-listening-and-gap-fill',
      'vocab-listening-completion',
      'vocab-illustrated-listening-word-scramble',
      'conversation',
      // batch 3 — mapping/cells + blank điền tự do
      'dictation-gap-fill-selection',
      'listening-test',
      'matching-info',
      'mini-mental-modal',
      'note-completion-by-paragraph',
      'note-completion-by-sentence',
      'note-completion-full-question',
      // batch 4 — matching/categorize/spot-map + blank điền/dropdown
      'predicting-answers-full-question',
      'vocab-categorize',
      'vocab-matching-image',
      'vocab-word-completion',
      'completion-sentence-gap-fill',
      'completion-with-given-letters',
      'completion-with-hint',
      'completion-without-hint',
    ] as const) {
      expect(EXERCISE_VALUE_CONTRACTS[id]).toBe('pairs-map');
    }
  });

  it('arrangement family + connection-and-relationship + main-idea = ordered-ids', () => {
    for (const id of [
      'dictation-with-arrangement',
      'sentence-arrangement',
      'completion-sentence-arrangement',
      'dictation-connection-and-relationship',
      'dictation-sentence-main-idea',
      // batch 3 — MULTIPLE/ALL choice (toggle/replace như connection-and-relationship)
      'multiple-choice',
      // batch 4 — toggle/replace + xếp từ + spot
      'predicting-answers-by-sentence',
      'sentence-building',
      'simplify-sentence',
      'simplify-sentence-main-idea',
      'vocab-spot',
      'connection-reading',
    ] as const) {
      expect(EXERCISE_VALUE_CONTRACTS[id]).toBe('ordered-ids');
    }
  });

  it('error-detection = indexed-corrections; speech family = speech-ref', () => {
    expect(EXERCISE_VALUE_CONTRACTS['error-detection']).toBe('indexed-corrections');
    expect(EXERCISE_VALUE_CONTRACTS['repeating']).toBe('speech-ref');
    expect(EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-simple']).toBe('speech-ref');
    expect(EXERCISE_VALUE_CONTRACTS['repeating-simple']).toBe('speech-ref');
    expect(EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-cue-card']).toBe('speech-ref');
    expect(EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-image']).toBe('speech-ref');
  });
});

// ── Engine constants (anchor do-exercise spec) ───────────────────────────────

describe('engine constants (doltech do-exercise)', () => {
  it('flow page đủ 7 phase ExerciseTestTypeEnum theo đúng thứ tự khai báo', async () => {
    const { EXERCISE_PAGE_TYPES } = await import('./types');
    expect(EXERCISE_PAGE_TYPES).toEqual([
      'LOADING',
      'INTRODUCTION',
      'QUESTION',
      'BREAK',
      'TEXT',
      'CONCLUSION',
      'ENDING',
    ]);
  });

  it('MAX_REDO_ATTEMPT = 2 (apps/course-exercise-v2 user-exercise entry)', async () => {
    const { MAX_REDO_ATTEMPT } = await import('./types');
    expect(MAX_REDO_ATTEMPT).toBe(2);
  });
});
