// toeic-990.test.ts — golden: bounds 5–495/skill, 10–990 total, CEFR bracket
// theo legacy IETLSScoreConverter cột `toeic`. Linear scale là engineering
// default (ETS bảng thật độc quyền — không có trong legacy repo) — test khóa
// hành vi hiện tại để đổi sang bảng thật có oracle rõ ràng.
import { describe, expect, it } from 'vitest';
import { cefrFromTotal, scaleTo495, toToeic990 } from './toeic-990.js';
import type { SectionScore } from '../engine.js';

describe('scaleTo495 — linear 5–495 (engineering default)', () => {
  it('biên: full → 495; 0 đúng → 5; 0/0 (section trống) → 5', () => {
    expect(scaleTo495(100, 100)).toBe(495);
    expect(scaleTo495(0, 100)).toBe(5);
    expect(scaleTo495(0, 0)).toBe(5);
  });
  it('giữa: nửa skill → 250; câu lẻ scale theo linear', () => {
    expect(scaleTo495(50, 100)).toBe(250); // 5 + round(0.5*490) = 5+245
    expect(scaleTo495(2, 100)).toBe(15); // 5 + round(0.02*490) = 5 + round(9.8)
  });
});

describe('cefrFromTotal — bracket theo legacy converter cột toeic', () => {
  it('990/785 → C2 · 780/605 → B2 · 600/405 → B1 · dưới 405 → A1B1 (verbatim legacy bucket)', () => {
    expect(cefrFromTotal(990)).toBe('C2');
    expect(cefrFromTotal(785)).toBe('C2');
    expect(cefrFromTotal(780)).toBe('B2');
    expect(cefrFromTotal(605)).toBe('B2');
    expect(cefrFromTotal(600)).toBe('B1');
    expect(cefrFromTotal(405)).toBe('B1');
    expect(cefrFromTotal(404)).toBe('A1B1');
    expect(cefrFromTotal(10)).toBe('A1B1');
  });
});

describe('toToeic990 — transform chính', () => {
  const sections: SectionScore[] = [
    { sectionId: 'sec-listening', skill: 'listening', correct: 92, total: 100, pending: false },
    { sectionId: 'sec-reading', skill: 'reading', correct: 90, total: 100, pending: false },
  ];

  it('golden vector: 92/100 + 90/100 → 456 + 446 = 902 → C2 (khớp fixture exam.scored.json)', () => {
    expect(scaleTo495(92, 100)).toBe(456); // 5 + round(0.92*490) = 5 + round(450.8)
    expect(scaleTo495(90, 100)).toBe(446); // 5 + round(0.90*490) = 5 + 441
    const out = toToeic990(sections);
    expect(out.transform).toBe('toeic-990');
    expect(out.listening).toEqual({ correct: 92, total: 100, scaled: 456 });
    expect(out.reading).toEqual({ correct: 90, total: 100, scaled: 446 });
    expect(out.total).toBe(902);
    expect(out.cefr).toBe('C2');
  });

  it('thiếu section listening → scaled min 5, total vẫn trong 10–990', () => {
    const out = toToeic990([{ sectionId: 'sec-reading', skill: 'reading', correct: 50, total: 100, pending: false }]);
    expect(out.listening).toEqual({ correct: 0, total: 0, scaled: 5 });
    expect(out.reading.scaled).toBe(250);
    expect(out.total).toBe(255);
    expect(out.cefr).toBe('A1B1'); // 255 < 405 — bracket cuối (thiếu 1 skill kéo total xuống)
  });

  it('toàn 0 đúng → total 10 (min)', () => {
    const out = toToeic990([
      { sectionId: 'sec-listening', skill: 'listening', correct: 0, total: 100, pending: false },
      { sectionId: 'sec-reading', skill: 'reading', correct: 0, total: 100, pending: false },
    ]);
    expect(out.total).toBe(10);
    expect(out.cefr).toBe('A1B1');
  });
});
