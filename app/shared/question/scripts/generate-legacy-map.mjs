#!/usr/bin/env node
// Sinh `legacy-map.ts` từ `question-types.inventory.json` (S0.5 characterization).
// Nguyên tắc master plan §S3a-T1 Step 2: "the file IS the mapping source, no
// hand-typing" — chạy lại script này khi inventory đổi:  node generate-legacy-map.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const INVENTORY = JSON.parse(readFileSync(join(HERE, '..', 'question-types.inventory.json'), 'utf8'));

// ── Bảng phân loại (§21.1/§21.2 passport + S3a-T1) ──────────────────────────

const AUX_KIND_BY_ENUM = {
  AttachedQuestionTypeEnum: 'attached-media',
  ExerciseAttachedQuestionTypeEnum: 'attached-media',
  EnumQuestionLayout: 'layout',
  QuestionLayoutEnum: 'layout',
  G12QuestionDisplayTypeEnum: 'display-type',
  G12EnglishSubQuestionDisplayType: 'display-type',
  G12QuestionDisplayTypeNameMapping: 'display-name',
  G12EnglishSubQuestionDisplayTypeNameMapping: 'display-name',
  ExerciseSkillDisplayEnum: 'skill-display',
  EXERCISE_DEFAULT_SKILL_DISPLAY_BY_TYPE: 'skill-default',
  QUESTION_CSS_VARIABLES: 'style-var',
  G12SectionTypeMappingQuestionType: 'section-map',
};

const QUESTION_TYPE_ENUMS = new Set([
  'QuestionTypeEnum',
  'QuestionTypeV2Enum',
  'EntranceTestQuizQuestionTypeEnum',
  'ExerciseQuestionTypeEnum',
  'K10QuestionTypeEnum',
  'K12QuestionTypeEnum',
  'G12EnglishQuestionTypeEnum',
  'G12QuestionTypeEnum',
  'MathQuestionTypeEnum',
]);

const ANSWER_TYPE_ENUMS = new Set([
  'K10QuestionTypeToK10AnswerType',
  'K10AnswerTypeEnum', // supplemental HOI-87 — enum answer-model gốc k10
  'MathAnswerTypeEnum', // supplemental HOI-87 — enum answer-model hsa math
]);

// HOI-87 — enum state đáp án (kind answer-state, không mang answer semantics)
const AUX_SUPPLEMENTAL = { K10AnswerStateEnum: 'answer-state' };

// member (đã strip hậu tố _V2) → [semantic, variant?, note?]
const MEMBER_SEMANTIC = {
  // S1 single-choice
  SINGLE_ANSWER: ['single-choice'],
  MULTIPLE_CHOICE: ['single-choice'],
  STRESS: ['single-choice'],
  PRONUNCIATION: ['single-choice'],
  BASIC: ['single-choice'],
  FORM: ['single-choice'],
  CONVERSATION: ['single-choice', undefined, 'k10/k12/g12: passage-conversation MC (answer PICK_OPTION)'],
  PASSAGE: ['single-choice'],
  OPPOSITE_MEANING: ['single-choice'],
  CLOSEST_MEANING: ['single-choice'],
  MISTAKE_CORRECTION: ['single-choice'],
  READING: ['single-choice'],
  CONTEXTUAL_UNDERSTANDING: ['single-choice'],
  MINI_MENTAL_MODAL: ['single-choice', undefined, 'page-typed (§21.2)'],
  DICTATION_WORD_WITH_MULTIPLE_CHOICE: ['single-choice', 'dictation'],
  DICTATION_SENTENCE_WITH_MULTIPLE_CHOICE: ['single-choice', 'dictation'],
  DICTATION_GAP_FILL_MULTIPLE_CHOICE: ['single-choice', 'dictation'],
  COMPLETION_SENTENCE_MULTIPLE_CHOICE: ['single-choice'],
  COMPLETION_CONVERSATION_MULTIPLE_CHOICE: ['single-choice'],
  VOCAB_WORD_MULTIPLE_CHOICE: ['single-choice'],
  VOCAB_WORD_MULTIPLE_CHOICE_AUDIO: ['single-choice'],
  VOCAB_LISTENING_MULTIPLE_CHOICE: ['single-choice'],
  VOCAB_ILLUSTRATED_LISTENING_WORD_MULTIPLE_CHOICE: ['single-choice'],
  // S2 multi-choice
  MULTIPLE_ANSWER: ['multi-choice'],
  MULTIPLE_SELECTION: ['multi-choice'],
  // S3 three-way
  TFN_ANSWER: ['three-way', undefined, 'preset 3 options; TFN/YNN near-identical legacy (§21.2)'],
  YNN_ANSWER: ['three-way'],
  T_F_NG: ['three-way'],
  TRUE_FALSE_STATEMENTS: ['three-way'],
  TRUE_FALSE_STATEMENT: ['three-way'],
  CORRECT_INCORRECT: ['three-way'],
  // S4 select-per-statement (matching family — 4 near-dupes gộp 1 renderer)
  MATCHING_PARAGRAPH: ['select-per-statement'],
  MATCHING_HEADING: ['select-per-statement'],
  MATCHING_ENDING: ['select-per-statement'],
  MATCHING_FEATURE_NAME: ['select-per-statement'],
  MATCHING: ['select-per-statement'],
  MATCHING_WITH_BLANK: ['select-per-statement'],
  INFO_MATCHING: ['select-per-statement'],
  CONNECTION_READING: ['select-per-statement'],
  VOCAB_MATCHING_TEXT: ['select-per-statement'],
  VOCAB_MATCHING_AUDIO: ['select-per-statement'],
  VOCAB_MATCHING_IMAGE: ['select-per-statement'],
  // S5 text-blank (≥8 shape legacy gộp về blanks id-keyed)
  SHORT_ANSWER: ['text-blank'],
  NOTE_COMPLETION_NO_HINT: ['text-blank'],
  SENTENCE_COMPLETE: ['text-blank'],
  SENTENCE_COMPLETION: ['text-blank'],
  FLOWCHART_ANSWER: ['text-blank', undefined, '= sentence-complete + heading (§21.2)'],
  TABLE_COMPLETION: ['text-blank'],
  DIAGRAM_LABEL_COMPLETION: ['text-blank', 'spots', 'positioned blanks trên ảnh (S5+Spots)'],
  FLOW_CHART_COMPLEX: ['text-blank', 'spots', 'ALIAS của DIAGRAM_LABEL_COMPLETION (§21.2)'],
  NOTE_FORM_COMPLETION: ['text-blank'],
  FLOW_CHART_GAP_FILL: ['text-blank'],
  DESCRIBE_THE_PICTURE_SINGLE_FILL: ['text-blank'],
  DESCRIBE_THE_PICTURE_DOUBLE_FILL: ['text-blank'],
  DESCRIBE_THE_PICTURE_DOUBLE_FILL_SEQUENCE: ['text-blank', 'sequence'],
  COMPLETION_WITHOUT_HINTS: ['text-blank'],
  COMPLETION_WITH_GIVEN_LETTERS: ['text-blank', 'given-letters', 'S5 với mask chữ cái cho trước'],
  NOTE_COMPLETION_BY_SENTENCE: ['text-blank'],
  NOTE_COMPLETION_BY_PARAGRAPH: ['text-blank'],
  NOTE_COMPLETION_FULL_QUESTION: ['text-blank'],
  PREDICTING_ANSWERS_BY_SENTENCE: ['text-blank', 'predicting'],
  PREDICTING_ANSWERS_FULL_QUESTION: ['text-blank', 'predicting'],
  LISTENING_TEST: ['text-blank', 'listening-test'],
  DICTATION: ['text-blank', 'dictation', 'word-compare display → shared-logic util'],
  DICTATION_SENTENCE_MAIN_IDEA: ['text-blank', 'dictation'],
  DICTATION_CONNECTION_AND_RELATIONSHIP: ['text-blank', 'dictation'],
  DICTATION_GAP_FILL: ['text-blank', 'dictation'],
  DICTATION_WITH_TEXT_AREA: ['text-blank', 'essay', 'passport S12 (text-input) → v1 fold vào text-blank'],
  SIMPLIFY_SENTENCE: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay'],
  SIMPLIFY_SENTENCE_MAIN_IDEA: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay'],
  SINGLE_ANSWER_GAP_FILL: ['text-blank'],
  COMPLETION_SENTENCE_GAP_FILL: ['text-blank'],
  VOCAB_WORD_COMPLETION: ['text-blank'],
  VOCAB_LISTENING_COMPLETION: ['text-blank'],
  VOCAB_LISTENING_AND_GAP_FILL: ['text-blank'],
  VOCAB_ILLUSTRATED_LISTENING_TEXT_AREA: ['text-blank', 'essay'],
  ERROR_DETECTION: ['text-blank', 'error-correction', 'value legacy là MISTAKES_CORRECTION (typo-không-mang-theo)'],
  WORD_FORMATION: ['text-blank'],
  FORM_COMPLETION: ['text-blank'],
  PARAGRAPH_COMPLETION: ['text-blank'],
  SAME_WORD_GAP_FILL: ['text-blank'],
  ERROR_IDENTIFICATION: ['text-blank'],
  ERROR_IDENTIFICATION_AND_FIX: ['text-blank', 'find-error-fix', 'answer legacy FIND_ERROR_FIXED'],
  SENTENCE_TRANSFORMATION: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay'],
  WRITE_A_PARAGRAPH: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay (manual-review path)'],
  SENTENCE_REWRITING: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay'],
  SENTENCE_COMBINING: ['text-blank', 'essay', 'passport S12 → v1 text-blank variant essay'],
  SELF_RESPONSIVE: ['text-blank', 'math', 'passport S12-math → v1 text-blank variant math (MathInput port)'],
  GAP_FILL: ['text-blank'],
  // S6 select-into-blank
  NOTE_COMPLETION_WITH_HINT: ['select-into-blank', undefined, 'option bank vào blanks (§21.2)'],
  COMPLETION_WITH_HINTS: ['select-into-blank'],
  MATCHING_DRAG_DROP: ['select-into-blank', undefined, 'groupName legacy "Matching Paragraph" — tên误导 chết ở registry (§21.2)'],
  FLOW_CHART_DRAG_DROP: ['select-into-blank'],
  DICTATION_GAP_FILL_SELECTION: ['select-into-blank', 'dictation'],
  // S7 drag-pair (±image)
  DRAG_IN: ['drag-pair'],
  DRAG_OUT: ['drag-pair'],
  DRAG_IN_GAP_FILL: ['drag-pair'],
  DRAG_AND_DROP: ['drag-pair'],
  VOCAB_LABELING: ['drag-pair', 'labeling'],
  VOCAB_SPOT: ['drag-pair', 'spot'],
  // S8 ordered-list
  ARRANGEMENT_ORGANISE_THE_PHRASES: ['ordered-list'],
  SENTENCE_ARRANGEMENT: ['ordered-list'],
  COMPLETION_SENTENCE_ARRANGEMENT: ['ordered-list'],
  DICTATION_WITH_ARRANGEMENT: ['ordered-list', 'dictation'],
  REORDER: ['ordered-list'],
  SENTENCE_ORDERING: ['ordered-list'],
  SENTENCE_BUILDING: ['ordered-list', 'dual-mode', 'dual-mode (writing vs arranging) = ONE type mode config (§21.2)'],
  VOCAB_WORD_SCRAMBLE: ['ordered-list'],
  VOCAB_ILLUSTRATED_LISTENING_WORD_SCRAMBLE: ['ordered-list'],
  // S9 record-audio
  REPEATING: ['record-audio', undefined, 'correctPercent>70 là UX flag — server authoritative (§R3 split-brain fix)'],
  REPEATING_SIMPLE: ['record-audio'],
  SPEAKING_MINI_MOCK_TEST_SIMPLE: ['record-audio'],
  SPEAKING_MINI_MOCK_TEST_CUECARD: ['record-audio'],
  SPEAKING_MINI_MOCK_TEST_IMAGE: ['record-audio'],
  // S10 categorize
  VOCAB_CATEGORIZE: ['categorize'],
};

// Ghi đè theo family (drift thật giữa các vertical — §21.2).
// CONVERSATION mặc định single-choice (k10/k12/g12 passage-conversation MC,
// answer PICK_OPTION); riêng exercise-v2 = FreeSpeech recorder → @wakii/speech (§21.2 S9).
const FAMILY_MEMBER_SEMANTIC = {
  'exercise-v2': {
    CONVERSATION: ['record-audio', undefined, 'FreeSpeech/Conversation recorder → @wakii/speech; server authoritative (§R3)'],
  },
};

// K10 answer model (K10QuestionTypeToK10AnswerType) — value → semantic.
const ANSWER_VALUE_SEMANTIC = {
  PICK_OPTION: ['single-choice'],
  MULTIPLE_OPTION: ['multi-choice'],
  CORRECT_INCORRECT: ['three-way'],
  TRUE_FALSE_NOT_GIVEN: ['three-way'],
  FILL_ANSWER: ['text-blank'],
  FILL_BLANK: ['text-blank'],
  MATCHING_OPTION: ['select-per-statement'],
  MATCHING_BLANK: ['select-into-blank'],
  FIND_ERROR: ['text-blank', 'find-error'],
  FIND_ERROR_FIXED: ['text-blank', 'find-error-fix'],
  FREE_TEXT: ['text-blank', 'essay'],
  SINGLE: ['single-choice', undefined, 'hsa math — 1 đáp án (HOI-87)'],
  MULTIPLE: ['multi-choice', undefined, 'hsa math — nhiều đáp án (HOI-87)'],
};

// HOI-87 — supplemental scan: 3 enum K10/hsa thiếu trong inventory (S0.5 chụp
// trước khi chốt answer-model). Đọc thẳng constants doltech, deterministic.
const SUPPLEMENTAL_DOLTECH_ENUMS = ['K10AnswerTypeEnum', 'MathAnswerTypeEnum', 'K10AnswerStateEnum'];

function classify(key, value) {
  const dot = key.indexOf('.');
  const enumName = key.slice(0, dot);
  const member = key.slice(dot + 1);

  const aux = AUX_KIND_BY_ENUM[enumName] ?? AUX_SUPPLEMENTAL[enumName];
  if (aux) return { kind: aux, semantic: null };

  if (ANSWER_TYPE_ENUMS.has(enumName)) {
    const hit = ANSWER_VALUE_SEMANTIC[value];
    if (!hit) throw new Error(`unclassified answer value: ${key} → ${value}`);
    return { kind: 'answer-type', semantic: hit[0], variant: hit[1], note: hit[2] };
  }

  if (QUESTION_TYPE_ENUMS.has(enumName)) {
    if (member === 'DEFAULT') return { kind: 'default-sentinel', semantic: null, note: 'sentinel "0" legacy — không mang answer semantics' };
    if (member === 'MIX') return { kind: 'composite', semantic: null, note: 'section MIX — gom nhiều semantic, phân rã ở section level' };
    const canonical = member.endsWith('_V2') ? member.slice(0, -3) : member;
    const family = INVENTORY.families.find((f) => f.types.some((t) => t.key === key))?.family;
    const override = family ? FAMILY_MEMBER_SEMANTIC[family]?.[canonical] : undefined;
    const hit = override ?? MEMBER_SEMANTIC[canonical];
    if (!hit) throw new Error(`unclassified question member: ${key} (canonical ${canonical})`);
    return {
      kind: 'question-type',
      semantic: hit[0],
      variant: canonical === member ? hit[1] : hit[1],
      note: hit[2] ?? (canonical !== member ? 'V2 variant — cùng semantic với V1 (§21.2)' : undefined),
    };
  }

  throw new Error(`unclassified key: ${key}`);
}

// ── Emit ────────────────────────────────────────────────────────────────────

const rows = [];
for (const fam of INVENTORY.families) {
  for (const t of fam.types) {
    const c = classify(t.key, t.value);
    rows.push({
      key: t.key,
      family: fam.family,
      kind: c.kind,
      semantic: c.semantic,
      value: t.value,
      variant: c.variant ?? null,
      note: c.note ?? null,
    });
  }
}

if (rows.length !== INVENTORY.totalTypes) {
  throw new Error(`coverage ${rows.length} ≠ inventory.totalTypes ${INVENTORY.totalTypes}`);
}

// HOI-87 — supplemental: quét constants doltech cho 3 enum thiếu trong
// inventory (K10AnswerTypeEnum · MathAnswerTypeEnum · K10AnswerStateEnum).
// argv[2] = path doltech (vd ../doltech). Đầu ra deterministic theo tên member.
const dolRoot = process.argv[2];
if (dolRoot) {
  const { readdirSync, statSync: st } = await import('node:fs');
  const seen = new Set(rows.map((r) => r.value));
  const libDirs = ['k10', 'g12', 'hsa'].map((d) => join(dolRoot, 'libs/modules/src/lib', d));
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      st(p).isDirectory() ? walk(p) : p.endsWith('.ts') && files.push(p);
    }
  };
  libDirs.forEach((l) => { try { walk(l) } catch {} });
  const scanEnum = (name) => {
    for (const f of files) {
      const s = readFileSync(f, 'utf8');
      const m = new RegExp(`export const ${name} = \\{([^}]*)\\}`).exec(s);
      if (m) return [...m[1].matchAll(/'([A-Z][A-Z0-9_]+)'/g)].map((x) => x[1]);
    }
    return [];
  };
  const FAMILY_OF = { K10AnswerTypeEnum: 'k10', MathAnswerTypeEnum: 'hsa', K10AnswerStateEnum: 'k10' };
  for (const enumName of SUPPLEMENTAL_DOLTECH_ENUMS) {
    for (const member of scanEnum(enumName)) {
      if (seen.has(member)) continue;
      seen.add(member);
      const key = `${enumName}.${member}`;
      const c = classify(key, member);
      rows.push({
        key, family: FAMILY_OF[enumName], kind: c.kind, semantic: c.semantic,
        value: member, variant: c.variant ?? null, note: c.note ?? `supplemental HOI-87 — ${enumName}`,
      });
    }
  }
}

const lit = (s) => JSON.stringify(s);
const entry = (r) => {
  const parts = [
    `key: ${lit(r.key)}`,
    `family: ${lit(r.family)}`,
    `mapKey: ${lit(`${r.family}:${r.key}`)}`,
    `kind: ${lit(r.kind)}`,
    `semantic: ${r.semantic === null ? 'null' : lit(r.semantic)}`,
    `value: ${lit(r.value)}`,
  ];
  if (r.variant) parts.push(`variant: ${lit(r.variant)}`);
  if (r.note) parts.push(`note: ${lit(r.note)}`);
  return `  { ${parts.join(', ')} },`;
};

const semanticCounts = {};
for (const r of rows) if (r.semantic) semanticCounts[r.semantic] = (semanticCounts[r.semantic] ?? 0) + 1;
const kindCounts = {};
for (const r of rows) kindCounts[r.kind] = (kindCounts[r.kind] ?? 0) + 1;

const out = `// GENERATED by scripts/generate-legacy-map.mjs từ question-types.inventory.json
// (S0.5 characterization, generatedAt ${INVENTORY.generatedAt}). DO NOT hand-edit.
// Tổng: ${rows.length} legacy keys → ${Object.keys(semanticCounts).length} answer-semantics + ${rows.length - Object.values(semanticCounts).reduce((a, b) => a + b, 0)} auxiliary constants.
// Quy tắc mapping: master plan §21.2 (doltech WAKII-MASTER-PLAN.md).
import type { SemanticId } from './schema';

export type LegacyFamily =
  | 'ielts-core'
  | 'exercise-v2'
  | 'entrance-test-quiz'
  | 'k10'
  | 'k12'
  | 'g12'
  | 'hsa';

export type LegacyEntryKind =
  | 'question-type' // enum key mang answer semantics
  | 'answer-type' // answer-model key (K10QuestionTypeToK10AnswerType)
  | 'default-sentinel' // DEFAULT "0" legacy
  | 'composite' // MIX — section gom nhiều semantic
  | 'attached-media' // PASSAGE/AUDIO/IMAGE đính kèm
  | 'layout' // ONE_ROW/TWO_ROWS/FOUR_ROWS
  | 'display-type' // nhóm hiển thị (g12)
  | 'display-name' // mapping tên hiển thị (g12)
  | 'skill-display' // READING/LISTENING/… (exercise-v2)
  | 'skill-default' // default skill by type
  | 'style-var' // CSS variable
  | 'section-map' // section → question-type mapping
  | 'answer-state'; // state machine đáp án (K10AnswerStateEnum — HOI-87)

export interface LegacyMapEntry {
  /** Full key "EnumName.MEMBER" — khớp 1:1 với inventory (có thể共享 giữa families). */
  key: string;
  family: LegacyFamily;
  /** "family:key" — unique id (MathQuestionTypeEnum.* thuộc cả k12 lẫn hsa). */
  mapKey: string;
  kind: LegacyEntryKind;
  /** null = auxiliary (không mang answer semantics) — vẫn được map đầy đủ. */
  semantic: SemanticId | null;
  /** Giá trị legacy gốc (vd "TFN_ANSWER", "PICK_OPTION"). */
  value: string;
  /** Rendering variant (essay/spots/dictation/…) — input cho renderer registry. */
  variant?: string;
  note?: string;
}

export const LEGACY_MAP: readonly LegacyMapEntry[] = [
${rows.map(entry).join('\n')}
];

const LEGACY_MAP_BY_MAP_KEY: Map<string, LegacyMapEntry> = new Map(
  LEGACY_MAP.map((e) => [e.mapKey, e]),
);

export function legacyEntry(key: string): LegacyMapEntry | undefined {
  return LEGACY_MAP.find((e) => e.key === key);
}

export function legacyEntryInFamily(family: LegacyFamily, key: string): LegacyMapEntry | undefined {
  return LEGACY_MAP_BY_MAP_KEY.get(\`\${family}:\${key}\`);
}

/** Semantic của 1 legacy key; auxiliary key → null (không throw). */
export function semanticForLegacyKey(key: string): SemanticId | null {
  return LEGACY_MAP.find((e) => e.key === key)?.semantic ?? null;
}

/** keys theo semantic — input cho renderer parity harness (S3a-T2 Step 4). */
export function legacyKeysBySemantic(): Record<SemanticId, string[]> {
  const out = {} as Record<SemanticId, string[]>;
  for (const e of LEGACY_MAP) {
    if (!e.semantic) continue;
    (out[e.semantic] ??= []).push(e.key);
  }
  return out;
}

/** Thống kê snapshot — test khoá để inventory drift = CI đỏ. */
export const LEGACY_STATS = {
  total: ${rows.length},
  uniqueKeys: ${new Set(rows.map((r) => r.key)).size},
  families: ${JSON.stringify(Object.fromEntries(Object.entries(INVENTORY.totals)))},
  answerBearing: ${Object.values(semanticCounts).reduce((a, b) => a + b, 0)},
  auxiliary: ${rows.length - Object.values(semanticCounts).reduce((a, b) => a + b, 0)},
  bySemantic: ${JSON.stringify(semanticCounts, null, 2).split('\n').join('\n  ')},
  byKind: ${JSON.stringify(kindCounts, null, 2).split('\n').join('\n  ')},
} as const;
`;

writeFileSync(join(HERE, '..', 'src', 'legacy-map.ts'), out);
console.log(`legacy-map.ts: ${rows.length} keys (answer-bearing ${Object.values(semanticCounts).reduce((a, b) => a + b, 0)}, auxiliary ${rows.length - Object.values(semanticCounts).reduce((a, b) => a + b, 0)})`);
console.log('bySemantic:', semanticCounts);
