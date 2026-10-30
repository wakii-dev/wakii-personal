import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  LEGACY_MAP,
  LEGACY_STATS,
  legacyEntry,
  legacyEntryInFamily,
  legacyKeysBySemantic,
  semanticForLegacyKey,
  type LegacyEntryKind,
} from './src/legacy-map';
import { SEMANTIC_IDS } from './src/schema/semantics';
import type { SemanticId } from './src/schema/semantics';

// Inventory seed S0.5 — fixture khoá cùng commit (DO NOT hand-edit).
// Test này là contract: inventory drift (thêm/sửa/xoá legacy key) = CI đỏ,
// phải regenerate legacy-map.ts kèm lý do.
const INVENTORY = JSON.parse(
  readFileSync(new URL('./question-types.inventory.json', import.meta.url), 'utf8'),
) as {
  totalTypes: number;
  totals: Record<string, number>;
  families: { family: string; types: { key: string; value: string }[] }[];
};

const inventoryKeys = INVENTORY.families.flatMap((f) => f.types.map((t) => t.key));

describe('legacy-map — coverage 281/281 từ inventory', () => {
  it('đủ mọi (family, key) của inventory, theo đúng thứ tự và không trùng mapKey', () => {
    expect(LEGACY_MAP).toHaveLength(inventoryKeys.length);
    const inventoryPairs = INVENTORY.families.flatMap((f) =>
      f.types.map((t) => `${f.family}:${t.key}`),
    );
    const mapPairs = LEGACY_MAP.map((e) => e.mapKey);
    expect(new Set(mapPairs).size).toBe(mapPairs.length);
    expect(new Set(mapPairs)).toEqual(new Set(inventoryPairs));
  });

  it('key trùng tên giữa các family được phân tách bằng family (drift thật của inventory)', () => {
    // MathQuestionTypeEnum.* thuộc cả k12 lẫn hsa — value甚至 khác nhau.
    const k12 = legacyEntryInFamily('k12', 'MathQuestionTypeEnum.SELF_RESPONSIVE');
    const hsa = legacyEntryInFamily('hsa', 'MathQuestionTypeEnum.SELF_RESPONSIVE');
    expect(k12?.value).toBe('SHORT_ANSWER');
    expect(hsa?.value).toBe('SELF_RESPONSIVE');
    expect(k12?.semantic).toBe(hsa?.semantic);
  });

  it('total khớp inventory.totalTypes (281)', () => {
    expect(LEGACY_MAP).toHaveLength(INVENTORY.totalTypes);
    expect(LEGACY_STATS.total).toBe(281);
    expect(LEGACY_STATS.uniqueKeys).toBe(new Set(inventoryKeys).size);
  });

  it('đếm theo family khớp inventory.totals', () => {
    for (const [family, expected] of Object.entries(INVENTORY.totals)) {
      const actual = LEGACY_MAP.filter((e) => e.family === family).length;
      expect(actual, family).toBe(expected);
    }
  });

  it('value legacy gốc được giữ nguyên cho từng (family, key)', () => {
    for (const fam of INVENTORY.families) {
      for (const t of fam.types) {
        expect(legacyEntryInFamily(fam.family as never, t.key)?.value, t.key).toBe(t.value);
      }
    }
  });

  it('mọi entry có kind hợp lệ', () => {
    const kinds: LegacyEntryKind[] = [
      'question-type',
      'answer-type',
      'default-sentinel',
      'composite',
      'attached-media',
      'layout',
      'display-type',
      'display-name',
      'skill-display',
      'skill-default',
      'style-var',
      'section-map',
    ];
    for (const e of LEGACY_MAP) expect(kinds, e.key).toContain(e.kind);
  });

  it('mọi entry answer-bearing trỏ vào semantic thuộc 10 semantics', () => {
    for (const e of LEGACY_MAP) {
      if (e.semantic === null) continue;
      expect(SEMANTIC_IDS, e.key).toContain(e.semantic);
    }
  });

  it('cả 10 semantics đều có ≥1 legacy key', () => {
    const bySemantic = legacyKeysBySemantic();
    expect(Object.keys(bySemantic).sort()).toEqual([...SEMANTIC_IDS].sort());
    for (const id of SEMANTIC_IDS) {
      expect(bySemantic[id as SemanticId].length, id).toBeGreaterThan(0);
    }
  });

  it('stats nội bộ nhất quán: answerBearing + auxiliary = total', () => {
    expect(LEGACY_STATS.answerBearing + LEGACY_STATS.auxiliary).toBe(LEGACY_STATS.total);
    const actualAnswerBearing = LEGACY_MAP.filter((e) => e.semantic !== null).length;
    expect(LEGACY_STATS.answerBearing).toBe(actualAnswerBearing);
    for (const [id, count] of Object.entries(LEGACY_STATS.bySemantic)) {
      expect(legacyKeysBySemantic()[id as SemanticId], id).toHaveLength(count);
    }
  });
});

describe('legacy-map — spot checks bảng §21.2 (passport)', () => {
  const cases: [string, SemanticId, (string | undefined)[]?][] = [
    ['QuestionTypeEnum.SINGLE_ANSWER', 'single-choice'],
    ['QuestionTypeEnum.MULTIPLE_ANSWER', 'multi-choice'],
    ['QuestionTypeEnum.TFN_ANSWER', 'three-way'],
    ['QuestionTypeEnum.YNN_ANSWER', 'three-way'],
    ['QuestionTypeEnum.SHORT_ANSWER', 'text-blank'],
    ['QuestionTypeEnum.MATCHING_HEADING', 'select-per-statement'],
    ['QuestionTypeEnum.NOTE_COMPLETION_NO_HINT', 'text-blank'],
    ['QuestionTypeEnum.NOTE_COMPLETION_WITH_HINT', 'select-into-blank'],
    ['QuestionTypeEnum.DIAGRAM_LABEL_COMPLETION', 'text-blank', ['spots']],
    ['QuestionTypeEnum.DRAG_IN', 'drag-pair'],
    ['QuestionTypeEnum.ARRANGEMENT_ORGANISE_THE_PHRASES', 'ordered-list'],
    ['QuestionTypeV2Enum.MATCHING_DRAG_DROP_V2', 'select-into-blank'],
    ['QuestionTypeV2Enum.DRAG_IN_GAP_FILL_V2', 'drag-pair'],
    ['EntranceTestQuizQuestionTypeEnum.SENTENCE_COMPLETE', 'text-blank'],
    ['ExerciseQuestionTypeEnum.INFO_MATCHING', 'select-per-statement'],
    ['ExerciseQuestionTypeEnum.VOCAB_CATEGORIZE', 'categorize'],
    ['ExerciseQuestionTypeEnum.REPEATING', 'record-audio'],
    ['ExerciseQuestionTypeEnum.CONVERSATION', 'record-audio'],
    ['ExerciseQuestionTypeEnum.VOCAB_WORD_SCRAMBLE', 'ordered-list'],
    ['K10QuestionTypeEnum.T_F_NG', 'three-way'],
    ['K10QuestionTypeEnum.WRITE_A_PARAGRAPH', 'text-blank', ['essay']],
    ['K10QuestionTypeToK10AnswerType.MULTIPLE_CHOICE', 'single-choice'],
    ['K10QuestionTypeToK10AnswerType.T_F_NG', 'three-way'],
    ['K10QuestionTypeToK10AnswerType.WRITE_A_PARAGRAPH', 'text-blank', ['essay']],
    ['K12QuestionTypeEnum.REORDER', 'ordered-list'],
    ['MathQuestionTypeEnum.SELF_RESPONSIVE', 'text-blank', ['math']],
    ['MathQuestionTypeEnum.DRAG_AND_DROP', 'drag-pair'],
  ];

  it('các cặp key→semantic khoá theo bảng passport', () => {
    for (const [key, semantic, variants] of cases.slice(0, -1)) {
      const e = legacyEntry(key);
      expect(e, key).toBeDefined();
      expect(e!.semantic, key).toBe(semantic);
      if (variants) expect(variants, key).toContain(e!.variant);
    }
  });

  it('G12 MIX là composite — không ép 1 semantic', () => {
    expect(legacyEntry('G12QuestionTypeEnum.MIX')).toMatchObject({
      kind: 'composite',
      semantic: null,
    });
  });

  it('auxiliary không mang semantic (layout/display-name/CSS-var/attached-media)', () => {
    expect(semanticForLegacyKey('QuestionLayoutEnum.ONE_ROW')).toBeNull();
    expect(semanticForLegacyKey('G12EnglishSubQuestionDisplayTypeNameMapping.RELATIVE_CLAUSE')).toBeNull();
    expect(semanticForLegacyKey('AttachedQuestionTypeEnum.AUDIO')).toBeNull();
    expect(semanticForLegacyKey('QUESTION_CSS_VARIABLES.QUESTION_CIRCLE_LR_PADDING')).toBeNull();
    expect(semanticForLegacyKey('ExerciseSkillDisplayEnum.LISTENING')).toBeNull();
  });

  it('key lạ → null, không throw (boundary an toàn cho import legacy)', () => {
    expect(semanticForLegacyKey('KhongTonTaiEnum.X')).toBeNull();
  });
});
