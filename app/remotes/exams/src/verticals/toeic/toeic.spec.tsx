// ─────────────────────────────────────────────────────────────────────────────
// HOI-7 — contract test TOEIC vertical (viết TRƯỚC, RED → implement → GREEN).
//
// Spec nguồn (doltech, UI/UX 1:1):
//  - libs/domains/toeic/.../do-toeic-entrance-test/constants — TOEICPartText
//    ('Part 1'..'Part 7') + ToeicStartQuestionNumber (P1:1, P2:7, P3:32,
//    P4:71, P5:101, P6:131, P7:147).
//  - .../question-pages/{listening,reading} — split Listening (Parts 1–4,
//    audio-driven) / Reading (Parts 5–7, 2-pane P6/P7).
//
// Counts: P1:6, P2:25, P3:39, P4:30 → L=100; P5:30, P6:16, P7:54 → R=100
// (tổng 200 câu chuẩn TOIC full test). File .tsx theo mandate; spec chỉ assert
// pure model (không mount React — environment node của package này).
// ─────────────────────────────────────────────────────────────────────────────
import { describe, expect, it } from 'vitest';
import {
  TOEIC_PARTS,
  TOEIC_TOTAL_QUESTIONS,
  partOfQuestion,
  skillOfQuestion,
} from './parts-model';

describe('TOEIC vertical config', () => {
  it('7 parts, L(1-4)=100 + R(5-7)=100 questions', () => {
    expect(TOEIC_PARTS).toHaveLength(7);
    const sum = (s: string) =>
      TOEIC_PARTS.filter((p) => p.skill === s).reduce((a, p) => a + p.count, 0);
    expect(sum('listening')).toBe(100);
    expect(sum('reading')).toBe(100);
  });

  it('maps Q101 → reading', () => {
    expect(partOfQuestion(101).skill).toBe('reading');
  });

  // ── Neo thêm bất biến port doltech (constants/index.ts + utils) ────────────

  it('biên phần — Q1→Part 1 (listening), Q100→Part 4, Q101→Part 5, Q200→Part 7', () => {
    expect(partOfQuestion(1).part).toBe(1);
    expect(partOfQuestion(100).part).toBe(4); // 71 + 30 - 1 = 100
    expect(partOfQuestion(101).part).toBe(5);
    expect(partOfQuestion(200).part).toBe(7);
    expect(partOfQuestion(200).skill).toBe('reading');
    expect(skillOfQuestion(1)).toBe('listening');
    expect(skillOfQuestion(101)).toBe('reading');
  });

  it('start numbers khớp ToeicStartQuestionNumber doltech (1·7·32·71·101·131·147)', () => {
    expect(TOEIC_PARTS.map((p) => p.startNo)).toEqual([1, 7, 32, 71, 101, 131, 147]);
    // Liên tục, không chồng lấn: part sau start = part trước start + count.
    for (let i = 1; i < TOEIC_PARTS.length; i++) {
      expect(TOEIC_PARTS[i].startNo).toBe(TOEIC_PARTS[i - 1].startNo + TOEIC_PARTS[i - 1].count);
    }
    expect(TOEIC_TOTAL_QUESTIONS).toBe(200);
    // Part cuối phủ hết 200 câu.
    const last = TOEIC_PARTS[TOEIC_PARTS.length - 1];
    expect(last.startNo + last.count - 1).toBe(200);
  });

  it('mọi question number 1..200 map được; ngoài vùng thì throw LOUD (wakii convention)', () => {
    for (let no = 1; no <= 200; no++) {
      expect(() => partOfQuestion(no)).not.toThrow();
    }
    expect(() => partOfQuestion(0)).toThrow(/TOEIC question number/);
    expect(() => partOfQuestion(201)).toThrow(/TOEIC question number/);
  });

  it('count per part — P1:6 P2:25 P3:39 P4:30 P5:30 P6:16 P7:54', () => {
    expect(TOEIC_PARTS.map((p) => p.count)).toEqual([6, 25, 39, 30, 30, 16, 54]);
  });
});
