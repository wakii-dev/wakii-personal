// engine.test.ts — THE ONE authoritative scorer: exact theo semantic (schema v1)
// + AI pending + transform theo vertical. Vectors từ mock form ielts/toeic.
import { describe, expect, it } from 'vitest';
import { applyTransform, scoreExactPhase, sectionScores, skillOfSection } from './engine.js';
import { MOCK_FORM_IELTS, MOCK_TOEIC_FORM } from '../forms.data.js';

const IELTS_ANSWERS_ALL_CORRECT = [
  { questionUuid: '11111111-1111-4111-8111-000000000001', value: 'a' },
  { questionUuid: '11111111-1111-4111-8111-000000000002', value: ['a', 'b', 'd'] },
  {
    questionUuid: '11111111-1111-4111-8111-000000000003',
    value: [
      { statementId: 'st-1', value: 'true' },
      { statementId: 'st-2', value: 'not-given' },
    ],
  },
  { questionUuid: '11111111-1111-4111-8111-000000000004', value: [{ blankId: 'b1', text: '  Communication ' }] },
  { questionUuid: '11111111-1111-4111-8111-000000000005', value: { audioRef: 'audio/demo-1.webm' } },
];

describe('scoreExactPhase — exact theo 10 semantics (subset mock)', () => {
  it('4 exact đúng + 1 ai-grading → rawScore 4, aiPending true, câu AI score null', () => {
    const out = scoreExactPhase(MOCK_FORM_IELTS, IELTS_ANSWERS_ALL_CORRECT);
    expect(out.rawScore).toBe(4);
    expect(out.maxScore).toBe(5);
    expect(out.aiPending).toBe(true);
    const ai = out.perQuestion.find((q) => q.scorerKind === 'ai-grading');
    expect(ai?.score).toBeNull();
    expect(ai?.correct).toBeNull();
  });

  it('bỏ trống câu exact → 0 điểm; record-audio LUÔN pending dù có nộp hay không', () => {
    const out = scoreExactPhase(MOCK_FORM_IELTS, [IELTS_ANSWERS_ALL_CORRECT[0]!]);
    expect(out.rawScore).toBe(1);
    expect(out.aiPending).toBe(true); // record-audio scorerKind ai-grading — luôn chờ AI
    expect(out.perQuestion.find((q) => q.semantic === 'text-blank')?.score).toBe(0);
  });

  it('normalized-compare: blank hoa/thường + space vẫn đúng', () => {
    const out = scoreExactPhase(MOCK_FORM_IELTS, [
      { questionUuid: '11111111-1111-4111-8111-000000000004', value: [{ blankId: 'b1', text: '  COMMUNICATION  ' }] },
    ]);
    expect(out.perQuestion.find((q) => q.semantic === 'text-blank')?.correct).toBe(true);
  });

  it('multi-choice sai thứ tự vẫn đúng (set compare); thiếu phần tử → sai', () => {
    const ok = scoreExactPhase(MOCK_FORM_IELTS, [
      { questionUuid: '11111111-1111-4111-8111-000000000002', value: ['d', 'a', 'b'] },
    ]);
    expect(ok.perQuestion.find((q) => q.semantic === 'multi-choice')?.correct).toBe(true);
    const bad = scoreExactPhase(MOCK_FORM_IELTS, [
      { questionUuid: '11111111-1111-4111-8111-000000000002', value: ['a', 'b'] },
    ]);
    expect(bad.perQuestion.find((q) => q.semantic === 'multi-choice')?.correct).toBe(false);
  });

  it('three-way: đủ statement + đúng value mới đúng', () => {
    const bad = scoreExactPhase(MOCK_FORM_IELTS, [
      { questionUuid: '11111111-1111-4111-8111-000000000003', value: [{ statementId: 'st-1', value: 'true' }] },
    ]);
    expect(bad.perQuestion.find((q) => q.semantic === 'three-way')?.correct).toBe(false);
  });
});

describe('sectionScores + applyTransform — vertical là declaration (§3.6)', () => {
  it('ielts: reading settled + speaking pending → ielts-band document', () => {
    const result = scoreExactPhase(MOCK_FORM_IELTS, IELTS_ANSWERS_ALL_CORRECT);
    const sections = sectionScores(MOCK_FORM_IELTS, result);
    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({ skill: 'reading', correct: 4, total: 4, pending: false });
    expect(sections[1]).toMatchObject({ skill: 'speaking', pending: true });

    const scaled = applyTransform(MOCK_FORM_IELTS, result);
    expect(scaled?.transform).toBe('ielts-band');
    if (scaled?.transform === 'ielts-band') {
      expect(scaled.overall).toBe(9); // chỉ reading settled: band 9
      expect(scaled.cefr).toBe('C2');
    }
  });

  it('toeic: L 3/3 + R 2/3 → toeic-990 document', () => {
    const answers = [
      { questionUuid: '22222222-2222-4222-8222-000000000001', value: 'b' },
      { questionUuid: '22222222-2222-4222-8222-000000000002', value: 'a' },
      { questionUuid: '22222222-2222-4222-8222-000000000003', value: ['a', 'c'] },
      { questionUuid: '22222222-2222-4222-8222-000000000004', value: 'b' },
      { questionUuid: '22222222-2222-4222-8222-000000000005', value: [{ blankId: 'b1', text: 'friday' }] },
      { questionUuid: '22222222-2222-4222-8222-000000000006', value: [{ statementId: 'st-1', value: 'false' }] },
    ];
    const result = scoreExactPhase(MOCK_TOEIC_FORM, answers);
    expect(result.rawScore).toBe(5);
    expect(result.aiPending).toBe(false);
    const scaled = applyTransform(MOCK_TOEIC_FORM, result);
    expect(scaled?.transform).toBe('toeic-990');
    if (scaled?.transform === 'toeic-990') {
      expect(scaled.listening).toMatchObject({ correct: 3, total: 3, scaled: 495 });
      expect(scaled.reading).toMatchObject({ correct: 2, total: 3 });
      expect(scaled.total).toBeLessThanOrEqual(990);
      expect(scaled.cefr).toBeTruthy();
    }
  });

  it('vertical lạ → scaled null (chỉ raw score — transform vertical đó port sau)', () => {
    const result = scoreExactPhase(MOCK_FORM_IELTS, IELTS_ANSWERS_ALL_CORRECT);
    const fake = { ...MOCK_FORM_IELTS, vertical: 'thpt' };
    expect(applyTransform(fake, result)).toBeNull();
  });
});

describe('skillOfSection — sec-<skill> convention', () => {
  it("'sec-listening' → 'listening'; id lạ → nguyên văn", () => {
    expect(skillOfSection('sec-listening')).toBe('listening');
    expect(skillOfSection('sec-reading')).toBe('reading');
    expect(skillOfSection('misc')).toBe('misc');
  });
});
