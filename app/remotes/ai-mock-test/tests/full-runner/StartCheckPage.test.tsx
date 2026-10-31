// CONTRACT StartCheckPage (HOI-14): gating thiết bị trước làm bài.
//  - writing: SKIP — onPassed gọi ngay, không render UI mic.
//  - speaking: yêu cầu mic-check pass — probe getUserMedia OK → auto pass
//    (mirror doltech auto-redirect); probe fail → "Bắt đầu" disabled đến khi có
//    bản ghi test thành công (hoặc thử lại pass).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StartCheckPage } from '../../src/start-check/StartCheckPage';
import { SMALL_WRITING_EXAM, SPEAKING_EXAM, stubRecorderEnv, teardownRecorderEnv } from './helpers';

afterEach(teardownRecorderEnv);

describe('StartCheckPage — gating', () => {
  it('WRITING: skip kiểm tra thiết bị — onPassed gọi ngay, không có UI micro', async () => {
    const onPassed = vi.fn();
    render(<StartCheckPage exam={SMALL_WRITING_EXAM} onPassed={onPassed} onBack={vi.fn()} />);

    expect(onPassed).toHaveBeenCalledTimes(1);
    // Writing không bao giờ thấy màn "Kiểm tra Microphone"
    expect(screen.queryByText('Kiểm tra Microphone')).toBeNull();
    expect(screen.getByText(/đề writing không cần kiểm tra micro/i)).toBeInTheDocument();
  });

  it('SPEAKING + quyền mic OK: mic-check pass tự động → onPassed (mirror auto-redirect)', async () => {
    const getUserMedia = stubRecorderEnv();
    const onPassed = vi.fn();
    render(<StartCheckPage exam={SPEAKING_EXAM} onPassed={onPassed} onBack={vi.fn()} />);

    expect(await vi.waitFor(() => expect(onPassed).toHaveBeenCalledTimes(1)));
    expect(getUserMedia).toHaveBeenCalled();
    expect(screen.queryByText('Kiểm tra Microphone')).toBeNull();
  });

  it('SPEAKING + không có mediaDevices (jsdom): blocked — nút Bắt đầu disabled + hướng dẫn', async () => {
    const onPassed = vi.fn();
    render(<StartCheckPage exam={SPEAKING_EXAM} onPassed={onPassed} onBack={vi.fn()} />);

    expect(await screen.findByText('Kiểm tra Microphone')).toBeInTheDocument();
    expect(screen.getByText(/không truy cập được micro/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bắt đầu làm bài' })).toBeDisabled();
    expect(onPassed).not.toHaveBeenCalled();
  });

  it('SPEAKING blocked → "Thử lại" pass quyền → onPassed', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    render(<StartCheckPage exam={SPEAKING_EXAM} onPassed={onPassed} onBack={vi.fn()} />);

    expect(await screen.findByText('Kiểm tra Microphone')).toBeInTheDocument();

    // Sau khi blocked, user bật quyền → probe lại pass (env đã có getUserMedia OK)
    stubRecorderEnv();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await vi.waitFor(() => expect(onPassed).toHaveBeenCalledTimes(1)));
  });

  it('SPEAKING: pass bằng bản ghi test — probe fail lần đầu, ghi thử thành công mới bật Bắt đầu', async () => {
    const user = userEvent.setup();
    const getUserMedia = stubRecorderEnv();
    // Probe đầu bị chặn (lần gọi đầu reject — mirror permission denied ban đầu),
    // các lần sau (recorder test-mic) được phép.
    getUserMedia.mockRejectedValueOnce(new DOMException('Permission denied', 'NotAllowedError'));

    const onPassed = vi.fn();
    render(<StartCheckPage exam={SPEAKING_EXAM} onPassed={onPassed} onBack={vi.fn()} />);

    // Blocked sau probe fail — gate khoá
    expect(await screen.findByText('Kiểm tra Microphone')).toBeInTheDocument();
    const startBtn = screen.getByRole('button', { name: 'Bắt đầu làm bài' });
    expect(startBtn).toBeDisabled();

    // Ghi thử mic (getUserMedia lần 2 OK) → có bản ghi → mic-check pass thủ công
    await user.click(screen.getByRole('button', { name: 'Ghi âm thử' }));
    await user.click(await screen.findByRole('button', { name: 'Dừng ghi thử' }));
    expect(await screen.findByText(/đã ghi thử xong/i)).toBeInTheDocument();
    expect(startBtn).toBeEnabled();

    await user.click(startBtn);
    expect(onPassed).toHaveBeenCalledTimes(1);
  });
});
