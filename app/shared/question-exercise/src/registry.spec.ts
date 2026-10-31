// Registry contract HOI-9 — 12 renderer batch 1 + value contracts (2 nguồn
// không được lệch: registry def ↔ EXERCISE_VALUE_CONTRACTS trong types.ts).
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

// ── 12 renderer batch 1 ──────────────────────────────────────────────────────

describe('12 exercise renderer batch 1 (registerAllExerciseRenderers)', () => {
  registerAllExerciseRenderers(); // idempotent

  it('đủ 12 id — không thiếu, không thừa (so EXERCISE_QUESTION_TYPES)', () => {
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

describe('value contracts batch 1', () => {
  it('dictation + word-scramble = string', () => {
    expect(EXERCISE_VALUE_CONTRACTS['dictation']).toBe('string');
    expect(EXERCISE_VALUE_CONTRACTS['word-scramble']).toBe('string');
  });

  it('matching family + gap-fill + vocab-labeling = pairs-map', () => {
    for (const id of [
      'vocab-matching-text',
      'vocab-matching-audio',
      'gap-fill',
      'vocab-labeling',
    ] as const) {
      expect(EXERCISE_VALUE_CONTRACTS[id]).toBe('pairs-map');
    }
  });

  it('arrangement family = ordered-ids', () => {
    for (const id of [
      'dictation-with-arrangement',
      'sentence-arrangement',
      'completion-sentence-arrangement',
    ] as const) {
      expect(EXERCISE_VALUE_CONTRACTS[id]).toBe('ordered-ids');
    }
  });

  it('error-detection = indexed-corrections; speech family = speech-ref', () => {
    expect(EXERCISE_VALUE_CONTRACTS['error-detection']).toBe('indexed-corrections');
    expect(EXERCISE_VALUE_CONTRACTS['repeating']).toBe('speech-ref');
    expect(EXERCISE_VALUE_CONTRACTS['speaking-mini-mock-simple']).toBe('speech-ref');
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
