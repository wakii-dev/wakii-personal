// Wizard integration (jsdom) — chrome doltech 1:1 (StepNavbar + StepActionGroup):
// create mode [Create]; edit [Save][Back][Next][Finish]. InMemoryWizardApi = luật thật.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ROLE_AUTHOR, ROLE_REVIEWER, type Actor } from '@wakii/fe-shared/question-editor';

import AuthoringPage from '../src/AuthoringPage';
import { Wizard } from '../src/wizard/Wizard';
import { InMemoryWizardApi } from '../src/wizard/wizard-api';
import { EMPTY_DRAFT } from '../src/wizard/useWizard';

const author: Actor = { id: 'data-entry-1', displayName: 'Lan (Data Entry)', roles: [ROLE_AUTHOR] };
const reviewer: Actor = { id: 'reviewer-1', displayName: 'Minh (Reviewer)', roles: [ROLE_AUTHOR, ROLE_REVIEWER] };

const FLAT_CONFIG = {
  steps: ['basicInfo', 'content', 'preview', 'publishFor'] as const,
  contentEditor: 'flat' as const,
  reviewMode: 'required' as const,
  excelImportMode: 'validate' as const,
  api: {
    create: '/c',
    update: '/u',
    publish: '/p',
    detail: '/d',
    submitReview: '/sr',
    approve: '/ap',
    reject: '/rj',
  },
};

afterEach(() => {
  cleanup();
});

async function renderWizard(actor: Actor = author) {
  const api = new InMemoryWizardApi();
  render(<Wizard config={FLAT_CONFIG} api={api} actor={actor} />);
  return api;
}

describe('Wizard — chrome doltech (StepNavbar + StepActionGroup)', () => {
  it('create mode: chỉ nút [Create]; Create disabled khi basicInfo thiếu title', () => {
    render(<Wizard config={FLAT_CONFIG} api={new InMemoryWizardApi()} actor={author} />);
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    // nav items theo STEP_LABEL doltech (current±1 layout full — còn lại simplify
    // chỉ icon, faithful doltech: Preview/Publish ở simplified → truy cập qua aria-label)
    expect(screen.getAllByText('Basic info').length).toBeGreaterThan(0);
    expect(screen.getByText('Tạo câu hỏi')).toBeInTheDocument();
    expect(screen.getByLabelText('Bước 4: Publish')).toBeInTheDocument();
    // description states (Waiting/In progress)
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });

  it('Create → tạo resource + chuyển edit mode [Save][Back][Next][Finish]', async () => {
    await renderWizard();
    fireEvent.change(screen.getByLabelText('Tiêu đề section'), { target: { value: 'S1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument());
    // Finish chỉ ở step cuối
    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
  });
});

describe('Wizard — Simulation B happy path (author)', () => {
  it('basicInfo → content (thêm matching question) → preview renders student renderer', async () => {
    await renderWizard();
    fireEvent.change(screen.getByLabelText('Tiêu đề section'), { target: { value: 'C19 T2 P3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // content: thêm câu single-choice qua picker
    fireEvent.click(screen.getByLabelText('Thêm câu hỏi'));
    fireEvent.click(await screen.findByText('single-choice — options[] + 1 key — radio (CircleText-style)'));
    await waitFor(() => expect(screen.getByText('Câu 1 — single-choice')).toBeInTheDocument());
    // next → preview: renderer student render
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Câu 1')).toBeInTheDocument());
  });
});

describe('Wizard — governance (S3a-T3 Step 3)', () => {
  it('author gửi duyệt → không thấy nút Duyệt + publish bị chặn (chưa approved)', async () => {
    await renderWizard(author);
    fireEvent.change(screen.getByLabelText('Tiêu đề section'), { target: { value: 'S' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(screen.getByText('Gửi duyệt (in_review)')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Gửi duyệt (in_review)'));
    await waitFor(() => expect(screen.getByText(/Đang chờ reviewer/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Duyệt (approved)' })).toBeNull();
    // publish bị chặn (status in_review ≠ approved) — sang step Publish
    fireEvent.click(screen.getByLabelText('Bước 4: Publish'));
    await waitFor(() => expect(screen.getByText(/Cần status = approved/)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('publish chỉ bật khi approved — approve qua API rồi wizard render lại', async () => {
    const api = new InMemoryWizardApi();
    const { id } = await api.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    await api.submitReview(id, author);
    await api.approve(id, reviewer);
    render(<Wizard config={FLAT_CONFIG} api={api} actor={author} resourceId={id} />);
    // mount-load detail (approved) — chờ thấy rồi mới sang step Publish
    await waitFor(() => expect(screen.getByText(/Audit chain/)).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Bước 4: Publish'));
    // pill "For cohort" chọn target (doltech ButtonDataEntryPublishFor) → input ref hiện
    fireEvent.click(screen.getByText('For cohort'));
    fireEvent.change(screen.getByLabelText('Publish target ref'), {
      target: { value: '2026-12-cohort' },
    });
    await waitFor(() => {
      const publishBtn = screen.getByRole('button', { name: 'Publish' });
      expect(publishBtn).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(screen.getAllByText('published').length).toBeGreaterThan(0));
    const detail = await api.detail(id);
    expect(detail.status).toBe('published');
  });

  it('audit chain hiển thị đầy đủ who/when/from→to', async () => {
    const api = new InMemoryWizardApi();
    const { id } = await api.create({ basicInfo: { ...EMPTY_DRAFT.basicInfo, title: 'S' } }, author);
    await api.submitReview(id, author);
    render(<Wizard config={FLAT_CONFIG} api={api} actor={author} resourceId={id} />);
    expect(await screen.findByText(/Audit chain/)).toBeInTheDocument();
    expect(screen.getByText(/draft → in_review — data-entry-1/)).toBeInTheDocument();
  });
});

describe('Wizard — Excel import 2 behavior sau config', () => {
  const GOOD_CSV = [
    'type,content,options,correctAnswer',
    'QuestionTypeEnum.SINGLE_ANSWER,"Capital of France?",A:Paris|B:London,A',
  ].join('\n');

  it('validate (k10): CSV sạch → câu xuất hiện trong content', async () => {
    render(
      <Wizard
        config={{ ...FLAT_CONFIG, steps: ['excelImport', 'content'] }}
        api={new InMemoryWizardApi()}
        actor={author}
      />,
    );
    fireEvent.change(screen.getByLabelText('CSV import'), { target: { value: GOOD_CSV } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByText(/Import xong \(validate \(k10\)\)/)).toBeInTheDocument());
    fireEvent.click(screen.getByText('Tạo câu hỏi'));
    await waitFor(() => expect(screen.getByText('Câu 1 — single-choice')).toBeInTheDocument());
  });

  it('validate: CSV lỗi → alert + KHÔNG thêm câu', async () => {
    render(
      <Wizard
        config={{ ...FLAT_CONFIG, steps: ['excelImport', 'content'] }}
        api={new InMemoryWizardApi()}
        actor={author}
      />,
    );
    fireEvent.change(screen.getByLabelText('CSV import'), {
      target: { value: 'type,content\nQuestionTypeEnum.WRONG,x' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByText(/1 row lỗi — không import gì/)).toBeInTheDocument());
    fireEvent.click(screen.getByText('Tạo câu hỏi'));
    expect(screen.getByText('Chưa có câu hỏi')).toBeInTheDocument();
  });

  it('queue (g12): upload → poll tới done', async () => {
    render(
      <Wizard
        config={{
          ...FLAT_CONFIG,
          steps: ['excelImport'],
          excelImportMode: 'queue',
          api: { ...FLAT_CONFIG.api, importExcel: '/imp', importStatus: '/imp/:jobId' },
        }}
        api={new InMemoryWizardApi({ importLatencyMs: 10 })}
        actor={author}
      />,
    );
    fireEvent.change(screen.getByLabelText('CSV import'), { target: { value: GOOD_CSV } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByText(/Import xong \(queue \(g12\)\)/)).toBeInTheDocument(), {
      timeout: 3000,
    });
  });
});

describe('AuthoringPage demo', () => {
  it('render + user switcher + governance tag + chrome doltech', () => {
    render(<AuthoringPage />);
    expect(screen.getByText(/Authoring — wizard v1/)).toBeInTheDocument();
    expect(screen.getByText(/governance: draft → in_review → approved → published/)).toBeInTheDocument();
    expect(screen.getByLabelText('Tiêu đề section')).toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });
});
