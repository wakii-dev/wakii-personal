import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  LEGACY_MAP,
  LEGACY_STATS,
  getSemantic,
  legacyEntryInFamily,
  type SemanticId,
} from '@wakii/fe-shared/question';

// Side-effect import — đăng ký 4 grade definitions lúc module evaluate.
import './index';
import { getGradeDefinition, registerGradeDefinition, registeredThptGrades } from './definition';
import { g12Fixture, k10Fixture } from './fixtures';
import { SchemaMismatch, assertJsonSchema } from './mini-schema';
import { runGradePipeline } from './pipeline';

// Repo root từ <root>/app/remotes/exams/src/verticals/thpt → lùi 6 cấp.
const repoRoot = fileURLToPath(new URL('../../../../../..', import.meta.url));
const contractPath = `${repoRoot}contracts/exams/schemas/thpt-grade.schema.json`;
const inventoryPath = `${repoRoot}app/shared/question/question-types.inventory.json`;

const THPT_FAMILIES = ['k10', 'k12', 'g12', 'hsa'] as const;

describe('Slice 3b T1 — ThptGradeDefinition (§17)', () => {
  it('đăng ký đủ 4 grade — registry integrity', () => {
    expect(registeredThptGrades()).toEqual(['g12', 'hsa', 'k10', 'k12']);
    for (const grade of THPT_FAMILIES) {
      expect(getGradeDefinition(grade).grade).toBe(grade);
    }
  });

  it('grade lạ thì throw LOUD — không silent-default như legacy', () => {
    expect(() => getGradeDefinition('sat' as never)).toThrow(/no THPT grade definition/);
    expect(
      () =>
        registerGradeDefinition({
          ...getGradeDefinition('k10'),
          grade: 'g12',
          purposes: [], // sai contract — purposes min 1
        }),
    ).toThrow();
  });

  it('contract sync — cả 4 definition validate qua JSON Schema contracts/exams', () => {
    const contract = JSON.parse(readFileSync(contractPath, 'utf8'));
    expect(contract.$id).toContain('thpt-grade.schema.json');
    for (const grade of THPT_FAMILIES) {
      expect(() => assertJsonSchema(getGradeDefinition(grade), contract)).not.toThrow();
    }
    // zod mirror chặn def sai trước khi vào registry (double-net với JSON Schema):
    expect(() => assertJsonSchema({ grade: 'sat' } as never, contract)).toThrow(SchemaMismatch);
  });

  it('golden coverage — mọi legacy key THPT families (k10 55 · k12 20 · g12 70 · hsa 9) map được lên canonical semantics', () => {
    const inventory = JSON.parse(readFileSync(inventoryPath, 'utf8'));

    for (const family of THPT_FAMILIES) {
      const fam = inventory.families.find((f: { family: string }) => f.family === family);
      expect(fam, `inventory thiếu family ${family}`).toBeDefined();

      const keys: string[] = fam.types.map((t: { key: string }) => t.key);
      // 1:1 với LEGACY_STATS (sinh từ cùng inventory — T1).
      expect(keys.length).toBe(LEGACY_STATS.families[family]);
      expect(
        LEGACY_MAP.filter((e) => e.family === family).length,
        `legacy-map coverage thiếu key family ${family}`,
      ).toBe(keys.length);

      // Không key nào bị bỏ sót khi map sang legacy-map.
      const unmapped = keys.filter((k) => legacyEntryInFamily(family, k) === undefined);
      expect(unmapped).toEqual([]);

      // Mọi answer-bearing key của grade đều có canonical semantic.
      const answerBearing = LEGACY_MAP.filter((e) => e.family === family && e.kind === 'question-type');
      expect(answerBearing.length, `${family} không có answer-bearing key nào?`).toBeGreaterThan(0);
      for (const entry of answerBearing) {
        expect(entry.semantic, `${entry.key} chưa map semantic`).not.toBeNull();
      }
    }
  });

  it('§17 Step 4 golden — fixture k10 + g12 đi qua CÙNG pipeline, renderer/semantic do QUESTION quyết (không do grade)', () => {
    const k10 = runGradePipeline('k10', k10Fixture);
    const g12 = runGradePipeline('g12', g12Fixture);

    expect(k10.questions.map((q) => q.semantic)).toEqual(['single-choice', 'single-choice']);
    expect(g12.questions.map((q) => q.semantic)).toEqual(['single-choice', 'text-blank']);

    // Cùng semantic → cùng rendererId bất kể grade nào chạy (shared core).
    expect(k10.questions[0].rendererId).toBe(g12.questions[0].rendererId);

    // rendererId luôn mirror bảng SEMANTICS của @wakii/question.
    for (const q of [...k10.questions, ...g12.questions]) {
      expect(q.rendererId).toBe(getSemantic(q.semantic as SemanticId).rendererId);
      expect(q.scorerKind).toBe(getSemantic(q.semantic as SemanticId).scorerKind);
    }

    // Legacy key giữ nguyên để trace ngược legacy-map.
    expect(k10.questions[0].type).toBe('K10QuestionTypeEnum.PRONUNCIATION');
    expect(g12.questions[1].type).toBe('MathQuestionTypeEnum.GAP_FILL');
  });

  it('§17 Step 4 golden — chỉ DEFINITION đổi giữa các grade (gắn fixture g12 vào k12 → per-question identical)', () => {
    const onG12 = runGradePipeline('g12', g12Fixture);
    const onK12 = runGradePipeline('k12', g12Fixture); // k12 cùng hệ 11 môn

    expect(onK12.questions).toEqual(onG12.questions);

    // Metadata grade-specific lại đổi theo definition — đúng seam.
    expect(onG12.grade).toBe('g12');
    expect(onK12.grade).toBe('k12');
    expect(onK12.transformId).toBe('thpt-10');
  });

  it('config theo grade khớp design §230/§246 + plan §17 (purposes · scoring · editor)', () => {
    const k10 = getGradeDefinition('k10');
    const k12 = getGradeDefinition('k12');
    const g12 = getGradeDefinition('g12');
    const hsa = getGradeDefinition('hsa');

    // purposes — k10 entry · g12/k12 graduation · hsa aptitude.
    expect(k10.purposes).toEqual(['entry']);
    expect(k12.purposes).toEqual(['graduation']);
    expect(g12.purposes).toEqual(['graduation']);
    expect(hsa.purposes).toEqual(['aptitude']);

    // scoring — thang 10 cho bank đề, quy-doi cho hsa per-university (§230).
    expect(k10.scoring.transform).toBe('thpt-10');
    expect(k12.scoring.transform).toBe('thpt-10');
    expect(g12.scoring.transform).toBe('thpt-10');
    expect(hsa.scoring.transform).toBe('quy-doi');

    // contentEditor — k10 'section' (variant cùng wizard), g12 'flat' (§17 Step 2),
    // hsa 'section' (full-test/practices-test theo university section).
    expect(k10.wizard.contentEditor).toBe('section');
    expect(g12.wizard.contentEditor).toBe('flat');
    expect(k12.wizard.contentEditor).toBe('flat');
    expect(hsa.wizard.contentEditor).toBe('section');

    // subjects — 11 môn evidence-based cho k12/g12; k10 Toán/Văn/NN; hsa 9 topic.
    expect(g12.subjects).toHaveLength(11);
    expect(k12.subjects).toHaveLength(11);
    expect(k10.subjects.map((s) => s.key)).toEqual(['math', 'literature', 'english']);
    expect(hsa.subjects).toHaveLength(9);

    // hsa per-university (§17 Step 3) + marketer dimension 'university'.
    expect(hsa.universities).toEqual(['dhqg-hn', 'dhqg-hcm', 'dh-bach-khoa-hn']);
    expect(hsa.marketer?.dimensions).toContain('university');
    expect(g12.marketer?.dimensions).toEqual(['subject']);

    // provinces — OPEN QUESTION (§17 Step 1): chưa set cho tới khi owner đưa list.
    expect(k10.provinces).toBeUndefined();

    // Mọi grade đều có wizard api seam (placeholder authoring contract).
    for (const def of [k10, k12, g12, hsa]) {
      expect(def.wizard.api.create).toContain(`/v1/exams/authoring/${def.grade}/tests`);
    }
  });
});
