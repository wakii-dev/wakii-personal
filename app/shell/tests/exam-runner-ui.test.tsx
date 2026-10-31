import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContinueModal } from '../src/components/exam/ContinueModal';
import { QuestionPalette } from '../src/components/exam/QuestionPalette';
import { TimeUpModal, TIME_UP_COUNTDOWN_MS } from '../src/components/exam/TimeUpModal';

// WEAVER exam runner — component behavior: TimeUpModal (15s red countdown +
// auto-submit), ContinueModal (resume/start), QuestionPalette (chip states +
// section grouping).

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('TimeUpModal — doltech TimeUpModal port', () => {
  it('hiện title "Time\'s up" + desc + countdown đỏ, KHÔNG có nút huỷ', () => {
    vi.useFakeTimers();
    render(<TimeUpModal open={true} onTimeout={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: "Time's up" });
    expect(dialog.textContent).toMatch(/We will redirect you to home page/);
    expect(within(dialog).getByText('in 15 seconds')).toBeInTheDocument(); // span countdown
    expect(within(dialog).getByRole('timer')).toHaveAttribute(
      'aria-label',
      'Tự động nộp sau 15 giây',
    );
    // footer=null + closable=false — không nút hành động (nút × bị ẩn bằng
    // class 'hidden', jsdom không áp tailwind nên chỉ khẳng định không có nút OK/Huỷ)
    expect(within(dialog).queryByRole('button', { name: /OK|Huỷ|Nộp/ })).not.toBeInTheDocument();
  });

  it('delay 1s rồi đếm 15s → gọi onTimeout ĐÚNG 1 lần', () => {
    vi.useFakeTimers();
    const onTimeout = vi.fn();
    render(<TimeUpModal open={true} onTimeout={onTimeout} />);

    act(() => {
      vi.advanceTimersByTime(1_000); // hết delay mới bắt đầu đếm
      vi.advanceTimersByTime(7_000);
    });
    expect(screen.getByText('in 8 seconds')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(8_000); // đủ 15s
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('đếm lùi tuần tự tới "in 1 seconds" trước khi tắt', () => {
    vi.useFakeTimers();
    render(<TimeUpModal open={true} onTimeout={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(1_000 + TIME_UP_COUNTDOWN_MS - 500);
    });
    expect(screen.getByText('in 1 seconds')).toBeInTheDocument();
  });

  it('open=false → không render gì', () => {
    render(<TimeUpModal open={false} onTimeout={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ContinueModal — doltech ContinueOrStartoverModal port', () => {
  it('mode start: "Bắt đầu" + "Bấm vào start khi bạn đã sẵn sàng" + nút Start', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    render(<ContinueModal open={true} mode="start" onContinue={onContinue} />);
    const dialog = await screen.findByRole('dialog', { name: 'Bắt đầu' });
    expect(within(dialog).getByText('Bấm vào start khi bạn đã sẵn sàng')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Start' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('mode resume: "Tiếp tục làm bài" + số câu/phút còn lại + Làm lại từ đầu/Làm tiếp', async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    const onStartOver = vi.fn();
    render(
      <ContinueModal
        open={true}
        mode="resume"
        remainingQuestions={4}
        remainingMinutes={9}
        onContinue={onContinue}
        onStartOver={onStartOver}
      />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Tiếp tục làm bài' });
    // content doltech: "Bạn còn <b>X câu</b> trong vòng <b>Y phút</b>…"
    expect(within(dialog).getByText('4 câu')).toBeInTheDocument();
    expect(within(dialog).getByText('9 phút')).toBeInTheDocument();
    expect(within(dialog).getByText(/Bạn có thể chọn làm tiếp/)).toBeInTheDocument();
    expect(dialog.textContent).toMatch(/Bạn còn/);

    await user.click(within(dialog).getByRole('button', { name: 'Làm lại từ đầu' }));
    expect(onStartOver).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: 'Làm tiếp' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('mode resume không có remainingMinutes → bản "còn X câu" không nhắc phút', async () => {
    render(<ContinueModal open={true} mode="resume" remainingQuestions={2} onContinue={vi.fn()} />);
    const dialog = await screen.findByRole('dialog', { name: 'Tiếp tục làm bài' });
    expect(within(dialog).queryByText('phút')).not.toBeInTheDocument();
    expect(within(dialog).getByText('2 câu')).toBeInTheDocument();
  });
});

describe('QuestionPalette — chip + section grouping', () => {
  const sections = [
    {
      key: 'sec-a',
      label: 'Passage 1',
      questions: [
        { no: 1, uuid: 'q1', answered: false, current: true },
        { no: 2, uuid: 'q2', answered: true },
      ],
    },
    {
      key: 'sec-b',
      label: 'Section 2',
      questions: [
        { no: 3, uuid: 'q3', answered: false, flagged: true },
        { no: 4, uuid: 'q4', answered: true },
      ],
    },
  ];

  it('grid: đủ chip theo section + label Passage/Section (AllSectionQuestionBar)', () => {
    render(<QuestionPalette sections={sections} currentSectionIndex={0} onSelect={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Passage 1' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Section 2' })).toBeInTheDocument();
    for (const no of [1, 2, 3, 4]) {
      expect(screen.getByRole('button', { name: new RegExp(`^Câu ${no}`) })).toBeInTheDocument();
    }
  });

  it('chip answered có nhãn "(đã trả lời)", current có aria-current (outline cộng thêm)', () => {
    render(<QuestionPalette sections={sections} currentSectionIndex={0} onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Câu 2 (đã trả lời)' })).toBeInTheDocument();
    const current = screen.getByRole('button', { name: 'Câu 1' }); // current nhưng CHƯA trả lời
    expect(current).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Câu 3' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Câu 4 (đã trả lời)' })).toBeInTheDocument();
  });

  it('click chip → onSelect(sectionIndex, questionIndex)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<QuestionPalette sections={sections} currentSectionIndex={0} onSelect={onSelect} />);
    await user.click(screen.getByRole('button', { name: 'Câu 4 (đã trả lời)' }));
    expect(onSelect).toHaveBeenCalledWith(1, 1);
  });

  it('bar variant: chỉ chip section hiện tại (QuestionBar)', () => {
    render(
      <QuestionPalette
        sections={sections}
        currentSectionIndex={1}
        onSelect={vi.fn()}
        variant="bar"
      />,
    );
    const bar = screen.getByRole('group', { name: 'Bảng câu hỏi' });
    expect(within(bar).getByRole('button', { name: /^Câu 3/ })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: /^Câu 4/ })).toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: /^Câu 1/ })).not.toBeInTheDocument();
  });
});
