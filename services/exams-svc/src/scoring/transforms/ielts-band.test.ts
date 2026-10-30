// ielts-band.test.ts — golden-master: quy tắc round + bảng converter/range
// khóa VERBATIM theo legacy doltech libs/utils/src/lib/score-util.ts
// (S0.5 oracle substitute — behavior lock trước khi legacy BE source có, Open Q12).
import { describe, expect, it } from 'vitest';
import {
  bandFromFraction,
  getIeltsConverter,
  getIeltsRange,
  overallFromSkillBands,
  roundIeltsOverall,
  toIeltsBand,
} from './ielts-band.js';
import type { SectionScore } from '../engine.js';

describe('roundIeltsOverall — legacy calculatorIELTSScore rounding rule (verbatim)', () => {
  it('.25 → lên .5; .5 → .5; .75 → lên (IELTS official + legacy inRange bounds)', () => {
    // 6.25 → 0.5 (inRange(0.25, 0.25, 0.75) — start inclusive)
    expect(roundIeltsOverall(6.25)).toBe(6.5);
    // 6.5 → 0.5
    expect(roundIeltsOverall(6.5)).toBe(6.5);
    // 6.75 → 1 (inRange(0.75, 0.75, 0.99) — start inclusive)
    expect(roundIeltsOverall(6.75)).toBe(7);
  });

  it('dưới .25 → làm tròn XUỐNG (6.125 → 6.0 — official behavior)', () => {
    // legacy: (25.5/4).toFixed(2) = "6.38"? — dùng đúng vector: 6.125 → "6.13" → 0.13 → 0
    expect(roundIeltsOverall(6.125)).toBe(6);
    expect(roundIeltsOverall(7.125)).toBe(7);
  });

  it('biên legacy quirk: .99 rơi khỏi cả 3 nhánh → XUỐNG (parity, đừng "sửa giúp")', () => {
    // inRange(0.99, 0.75, 0.99) = false (end-exclusive) → 0 — legacy behavior
    expect(roundIeltsOverall(6.99)).toBe(6);
    // .98 vẫn lên bình thường
    expect(roundIeltsOverall(6.98)).toBe(7);
  });

  it('band tròn số — giữ nguyên', () => {
    expect(roundIeltsOverall(9)).toBe(9);
    expect(roundIeltsOverall(4)).toBe(4);
  });
});

describe('overallFromSkillBands — đủ 4 skill = legacy calculatorIELTSScore', () => {
  it('vector legacy: [6, 6.5, 7, 6.5] → 6.5', () => {
    expect(overallFromSkillBands([6, 6.5, 7, 6.5])).toBe(6.5);
  });
  it('vector legacy: [6, 6, 6.5, 6.5] → 6.5 (avg 6.25 → .5)', () => {
    expect(overallFromSkillBands([6, 6, 6.5, 6.5])).toBe(6.5);
  });
  it('vector legacy: [6, 6, 6, 6.5] → 6.0 (avg 6.125 → xuống)', () => {
    expect(overallFromSkillBands([6, 6, 6, 6.5])).toBe(6);
  });
  it('vector legacy: [7, 7.5, 8, 8] → 7.5 (avg 7.625 → 7.63 → .5)', () => {
    expect(overallFromSkillBands([7, 7.5, 8, 8])).toBe(7.5);
  });
});

describe('bandFromFraction — engineering default (linear .5-step, CHƯA có oracle legacy)', () => {
  it('biên: full → 9, 0 → 1 (clamp dưới — 0 câu đúng vẫn band thấp nhất, không "Bỏ thi")', () => {
    expect(bandFromFraction(40, 40)).toBe(9);
    expect(bandFromFraction(0, 40)).toBe(1);
  });
  it('giữa: 0.75 → 7; 0.5 → 4.5; 0.8 → 7.0 (round .5-step)', () => {
    expect(bandFromFraction(30, 40)).toBe(7);
    expect(bandFromFraction(20, 40)).toBe(4.5);
    expect(bandFromFraction(32, 40)).toBe(7);
  });
});

describe('getIeltsConverter — bảng IETLSScoreConverter port', () => {
  it('6.5 → toeic 605-780, CEFR B2', () => {
    expect(getIeltsConverter(6.5)).toMatchObject({ ielts: '6.5', toeic: '605-780', cefr: 'B2' });
  });
  it('9 → 785-990, C2', () => {
    expect(getIeltsConverter(9)).toMatchObject({ cefr: 'C2', toefl: '118-120' });
  });
  it("4.5 → bucket ' 4.5' legacy (trim) — B1", () => {
    expect(getIeltsConverter(4.5)).toMatchObject({ ielts: '4.5', cefr: 'B1', pte: '30' });
  });
  it("4.0 → bucket '<4' — cefr A1B1 (giá trị legacy verbatim)", () => {
    expect(getIeltsConverter(4)).toMatchObject({ ielts: '<4', cefr: 'A1B1', toeic: '0-405' });
  });
});

describe('getIeltsRange — bảng IETLSScoreRange port', () => {
  it('9 → Thông thạo; 6.5 → Khá; 0 → Bỏ thi; 4.5 → Hạn chế', () => {
    expect(getIeltsRange(9)?.headline).toContain('Thông thạo');
    expect(getIeltsRange(6.5)?.headline).toContain('Khá');
    expect(getIeltsRange(0)?.headline).toContain('Bỏ thi');
    expect(getIeltsRange(4.5)?.headline).toContain('Hạn chế');
  });
});

describe('toIeltsBand — transform chính', () => {
  const sections: SectionScore[] = [
    { sectionId: 'sec-listening', skill: 'listening', correct: 3, total: 4, pending: false },
    { sectionId: 'sec-reading', skill: 'reading', correct: 3, total: 4, pending: false },
    { sectionId: 'sec-writing', skill: 'writing', correct: 2, total: 4, pending: true },
    { sectionId: 'sec-speaking', skill: 'speaking', correct: 0, total: 4, pending: true },
  ];

  it('skill settled → band theo fraction; skill pending → band null', () => {
    const out = toIeltsBand(sections);
    expect(out.transform).toBe('ielts-band');
    const listening = out.skills.find((s) => s.skill === 'listening');
    expect(listening?.band).toBe(7); // 0.75 → 7
    const writing = out.skills.find((s) => s.skill === 'writing');
    expect(writing?.band).toBeNull();
    expect(writing?.pending).toBe(true);
  });

  it('overall = trung bình skill SETTLED rồi round legacy: (7+7)/2 = 7 → C1', () => {
    const out = toIeltsBand(sections);
    expect(out.overall).toBe(7);
    expect(out.cefr).toBe('C1');
    expect(out.range?.headline).toContain('Tốt');
  });

  it('mọi skill pending → overall/cefr/range null (chưa đủ dữ liệu chấm)', () => {
    const out = toIeltsBand([sections[2], sections[3]]);
    expect(out.overall).toBeNull();
    expect(out.cefr).toBeNull();
    expect(out.range).toBeNull();
  });
});
