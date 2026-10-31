// CONTRACT result pages (HOI-14) — render band + per-criteria rows từ FIXTURE
// (visual language StudentVirtualExamMarkedSingleMode: BandBadge, hover breakdown
// qua aria-label, improvement card, vocab card, tabs nhận xét).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mapJobToMarkedResult } from '../../src/user-result/marked-result';
import { AiWritingResult } from '../../src/user-result/AiWritingResult';
import { AiSpeakingResult } from '../../src/user-result/AiSpeakingResult';
import {
  SPEAKING_DONE_JOB,
  SPEAKING_EXAM,
  WRITING_DONE_JOB,
  SMALL_WRITING_EXAM,
} from './helpers';

describe('AiWritingResult — band + criteria rows từ fixture', () => {
  it('render band tổng (TA7 CC7 LR6.5 GRA6 → mean 6.625 → band 6.5) + 4 tiêu chí đúng thứ tự TA/CC/LR/GRA', () => {
    const marked = mapJobToMarkedResult(WRITING_DONE_JOB, 'writing');
    const { container } = render(
      <AiWritingResult
        exam={SMALL_WRITING_EXAM}
        marked={marked}
        answerText="I agree with this statement completely."
      />,
    );

    expect(screen.getByLabelText('Band 6.5')).toBeInTheDocument(); // BandBadge
    expect(screen.getByText('Kết quả làm bài của bạn')).toBeInTheDocument();

    // Criteria rows theo thứ tự chuẩn writing (fixture đảo thứ tự key — mapper phải sort)
    const labels = Array.from(container.querySelectorAll('[aria-label]'))
      .map((el) => el.getAttribute('aria-label') ?? '')
      .filter((l) => /^\((TA|CC|LR|GRA)\)/.test(l));
    expect(labels).toEqual([
      '(TA) Task Achievement — band 7 trên 9',
      '(CC) Coherence and Cohesion — band 7 trên 9',
      '(LR) Lexical Resource — band 6.5 trên 9',
      '(GRA) Grammatical Range and Accuracy — band 6 trên 9',
    ]);

    // Improvement card + vocab card từ fixture
    expect(screen.getByText('Cải thiện luận điểm')).toBeInTheDocument();
    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByText('flexible')).toBeInTheDocument();
    expect(screen.getByText('linh hoạt')).toBeInTheDocument();

    // Bài làm + bài tham khảo
    expect(screen.getByText(/I agree with this statement/)).toBeInTheDocument();
    expect(screen.getByText(/online education has become increasingly popular/i)).toBeInTheDocument();
  });

  it('tabs nhận xét theo tiêu chí — click LR hiện comment của AI', async () => {
    const user = userEvent.setup();
    const marked = mapJobToMarkedResult(WRITING_DONE_JOB, 'writing');
    render(<AiWritingResult exam={SMALL_WRITING_EXAM} marked={marked} answerText="x" />);

    await user.click(screen.getByRole('tab', { name: '(LR) Lexical Resource' }));
    expect(await screen.findByText(/Từ vựng khá nhưng lặp/i)).toBeInTheDocument();
  });
});

describe('AiSpeakingResult — band + criteria rows từ fixture', () => {
  it('render band tổng (FC7 LR6.5 GRA6 P6 → mean 6.375 → band 6) + thứ tự FC/LR/GRA/P', () => {
    const marked = mapJobToMarkedResult(SPEAKING_DONE_JOB, 'speaking');
    const { container } = render(
      <AiSpeakingResult exam={SPEAKING_EXAM} marked={marked} audioUrl="blob:mock-url" />,
    );

    expect(screen.getByLabelText('Band 6')).toBeInTheDocument();
    const labels = Array.from(container.querySelectorAll('[aria-label]'))
      .map((el) => el.getAttribute('aria-label') ?? '')
      .filter((l) => /^\((FC|LR|GRA|P)\)/.test(l));
    expect(labels).toEqual([
      '(FC) Fluency and Coherence — band 7 trên 9',
      '(LR) Lexical Resource — band 6.5 trên 9',
      '(GRA) Grammatical Range and Accuracy — band 6 trên 9',
      '(P) Pronunciation — band 6 trên 9',
    ]);

    // Đề + suggestion + gợi ý trả lời + audio bản ghi
    expect(screen.getByText('Describe a place you like.')).toBeInTheDocument();
    expect(screen.getByText(/I would like to talk about a quiet coffee shop/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Bản ghi của bạn')).toBeInTheDocument();
  });
});

describe('mapJobToMarkedResult — fallback provider fake (không criteria)', () => {
  it('subscores thô 0–100 → band nửa đơn vị + nhãn tiếng Việt, giữ nguyên thứ tự key lạ', () => {
    const marked = mapJobToMarkedResult(
      {
        ...WRITING_DONE_JOB,
        result: { score: 78, subscores: { accuracy: 70, fluency: 80, coherence: 75 } },
      },
      'speaking',
    );
    // 70→6.0, 80→7.0, 75→6.5 → mean 6.5
    expect(marked.overallBand).toBe(6.5);
    expect(marked.criteria.map((c) => `${c.name}:${c.band}:${c.label}`)).toEqual([
      'accuracy:6:Độ chính xác',
      'fluency:7:Trôi chảy',
      'coherence:6.5:Mạch lạc',
    ]);
  });
});
