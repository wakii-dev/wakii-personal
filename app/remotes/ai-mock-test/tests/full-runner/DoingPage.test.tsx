// CONTRACT DoingPage (HOI-14) — value contract theo skill:
//  - writing: value = string (answerText); word count live theo từng gõ phím;
//    submit khóa ngoài khoảng min/max, confirm modal trước khi nộp.
//  - speaking: value = recorded flag (+ audioUrl); submit khóa tới khi ghi xong.
import { useState } from 'react';
import { render, screen, createEvent, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoingPage, createInitialDoingValue, type DoingValue } from '../../src/progress/DoingPage';
import * as api from '../../src/api';
import type { FullRunnerExam } from '../../src/do-test/model';
import {
  SMALL_WRITING_EXAM,
  SPEAKING_EXAM,
  stubRecorderEnv,
  teardownRecorderEnv,
} from './helpers';
import { createWrapper } from '../test-utils';

vi.mock('../../src/api', async () => {
  const actual = await vi.importActual<typeof api>('../../src/api');
  return { ...actual, fetchSpeechToken: vi.fn() };
});
const mockedApi = vi.mocked(api);

beforeEach(() => {
  vi.clearAllMocks();
  mockedApi.fetchSpeechToken.mockResolvedValue({
    mode: 'fake',
    token: 'dev-token',
    expiresIn: 600,
  });
});
afterEach(teardownRecorderEnv);

/** Render DoingPage controlled (mirror runner: value state + setValue). */
function renderControlled(exam: FullRunnerExam) {
  const captured: { value: DoingValue | null; submitted: DoingValue | null } = {
    value: null,
    submitted: null,
  };
  function Harness() {
    const [value, setValue] = useState<DoingValue>(() => createInitialDoingValue(exam));
    captured.value = value;
    return (
      <DoingPage
        exam={exam}
        value={value}
        onChange={setValue}
        onSubmit={(v) => {
          captured.submitted = v;
        }}
        onBack={() => {}}
      />
    );
  }
  render(<Harness />, { wrapper: createWrapper() });
  return captured;
}

/** Nút OK trong modal confirm (tránh đụng nút "Nộp bài" trên trang). */
async function confirmSubmit(user: ReturnType<typeof userEvent.setup>) {
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));
}

describe('DoingPage — writing value contract (string + word count live)', () => {
  it('gõ chữ → answerText thay đổi + word count nhảy theo (controlled)', async () => {
    const user = userEvent.setup();
    const captured = renderControlled(SMALL_WRITING_EXAM);

    const editor = screen.getByLabelText('Bài làm writing');
    expect(screen.getByText('0')).toBeInTheDocument(); // Số từ: 0 ban đầu

    await user.type(editor, 'one two three');

    // Word count LIVE: 3 từ sau khi gõ
    expect(screen.getByText('3')).toBeInTheDocument();
    // VALUE CONTRACT: string thuần trong answerText
    expect(captured.value).toEqual({ skill: 'writing', answerText: 'one two three' });

    // Đủ min (3) → confirm modal → onSubmit với value
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByText('Xác nhận nộp bài')).toBeInTheDocument();
    await confirmSubmit(user);
    expect(captured.submitted).toEqual({ skill: 'writing', answerText: 'one two three' });
  });

  it('quá ngắn → modal "Chưa đủ số chữ" + không gọi onSubmit', async () => {
    const user = userEvent.setup();
    const captured = renderControlled(SMALL_WRITING_EXAM);
    await user.type(screen.getByLabelText('Bài làm writing'), 'one two'); // < min 3

    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByText('Chưa đủ số chữ !!!')).toBeInTheDocument();
    expect(captured.submitted).toBeNull();
  });

  it('paste bị chặn (port preventPaste)', async () => {
    renderControlled(SMALL_WRITING_EXAM);
    const editor = screen.getByLabelText('Bài làm writing') as HTMLTextAreaElement;
    const paste = createEvent.paste(editor, {
      clipboardData: { getData: () => 'pasted words here' },
    });
    fireEvent(editor, paste);
    expect(editor.value).toBe('');
  });
});

describe('DoingPage — speaking value contract (recorded flag)', () => {
  it('chưa ghi → recorded=false + nộp khóa; ghi xong → recorded=true + audioUrl + nộp mở', async () => {
    const user = userEvent.setup();
    stubRecorderEnv();
    const captured = renderControlled(SPEAKING_EXAM);

    // VALUE CONTRACT khởi tạo: recorded flag false
    expect(captured.value).toEqual({ skill: 'speaking', recorded: false, audioUrl: null });
    const submit = screen.getByRole('button', { name: 'Nộp bài' });
    expect(submit).toBeDisabled();

    // Question prompt + suggestion (port SectionDoTestQuestionSidebar)
    expect(screen.getByText('Describe a place you like.')).toBeInTheDocument();
    expect(screen.getByText('Gợi ý: where / what / why')).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Bắt đầu ghi âm' }));
    await user.click(await screen.findByRole('button', { name: 'Dừng ghi âm' }));
    expect(await screen.findByText(/đã ghi xong bản trả lời/i)).toBeInTheDocument();

    // VALUE CONTRACT sau ghi: recorded=true + audioUrl blob
    expect(captured.value).toMatchObject({
      skill: 'speaking',
      recorded: true,
      audioUrl: 'blob:mock-url',
    });
    expect(submit).toBeEnabled();

    // Nộp → confirm → onSubmit với recorded flag
    await user.click(submit);
    expect(await screen.findByText('Xác nhận nộp bài')).toBeInTheDocument();
    await confirmSubmit(user);
    expect(captured.submitted).toMatchObject({ skill: 'speaking', recorded: true });
  });

  it('môi trường thiếu media APIs → recorder disabled-placeholder, nộp khóa', async () => {
    renderControlled(SPEAKING_EXAM);

    expect(await screen.findByText(/trình duyệt không hỗ trợ ghi âm/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bắt đầu ghi âm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nộp bài' })).toBeDisabled();
  });
});
