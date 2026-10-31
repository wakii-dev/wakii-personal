// TOEIC data-entry (port doltech lms-toeic course-data-entry) — spec theo tests/ pattern:
// render 5 mode + listing filter/table + flow create → edit (lưu thật qua ToeicDataApi
// fixture/localStorage) + preview read-only. KHÔNG gọi API thật.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ToeicDataApi } from '../src/toeic/api';
import { ToeicDataEntryPage } from '../src/toeic/ToeicDataEntryPage';
import { TOEIC_SEED_FIXTURES } from '../src/toeic/fixtures';
import { TOEIC_MODE_CONFIG } from '../src/toeic/model';

function freshApi() {
  return new ToeicDataApi(TOEIC_SEED_FIXTURES.map((t) => JSON.parse(JSON.stringify(t))));
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);
});

afterEach(() => {
  cleanup();
});

describe('ToeicDataEntryPage — mode switch (5 mode doltech)', () => {
  it('render 5 mode ?mode=toeic-* + default toeic-full với listing full test', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    expect(screen.getByRole('radiogroup', { name: 'TOEIC data-entry mode' })).toBeInTheDocument();
    for (const label of ['Full test', 'Reading', 'Listening', 'Practice', 'Mini test']) {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    }
    // listing full test — đúng menu "Toeic full test" + đề full fixture
    expect(screen.getByText(/Toeic full test — data-entry/)).toBeInTheDocument();
    expect(screen.getByText('TOEIC 550 - Full test 2 skills - 09.2026')).toBeInTheDocument();
  });

  it('đổi mode Listening → listing listening-full + sync query ?mode=toeic-listening', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Listening' }));
    expect(screen.getByText(/Toeic listening full test — data-entry/)).toBeInTheDocument();
    expect(screen.getByText('TOEIC 550 - Listening full test - 09.2026')).toBeInTheDocument();
    expect(window.location.search).toContain('mode=toeic-listening');
    // đề full-test 2 skills KHÔNG còn trong listing listening-full
    expect(screen.queryByText('TOEIC 550 - Full test 2 skills - 09.2026')).toBeNull();
  });

  it('mode Practice gộp 2 skill (listening + reading practice), mini loại khỏi listing', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Practice' }));
    expect(screen.getByText('TOEIC 350 - Listening part 1 - 09.2026')).toBeInTheDocument();
    expect(screen.getByText('TOEIC 750 - Reading part 5 - 09.2026')).toBeInTheDocument();
    expect(screen.queryByText('TOEIC 350 - Mini test part 1 - 09.2026')).toBeNull();
  });
});

describe('ToeicListing — chrome doltech (filter + columns + action)', () => {
  it('đủ cột listing doltech: Test name/Exam source/Số câu - phút/Status/For/Used/Created date', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    for (const header of ['Test name', 'Exam source', 'Số câu - phút', 'Status', 'For', 'Used', 'Created date']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    // cell Số câu - phút (CellQuestionAndMinutes — "200 câu"/"120 phút")
    expect(screen.getByText('200 câu')).toBeInTheDocument();
    expect(screen.getByText('120 phút')).toBeInTheDocument();
    // search bar 1:1 doltech
    expect(screen.getByRole('searchbox', { name: 'Search by name / ID' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create test' })).toBeInTheDocument();
  });

  it('search theo tên (setSearch → filterQuery) lọc đúng đề', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name / ID' }), {
      target: { value: 'TF_FULL_001' },
    });
    expect(screen.getByText('TOEIC 550 - Full test 2 skills - 09.2026')).toBeInTheDocument();
    expect(screen.queryByText('TOEIC 550 - Reading full test - 09.2026')).toBeNull();
  });

  it('menu action: Preview/Edit/Delete (doltech DropdownListMoreAction)', () => {
    render(<ToeicDataEntryPage api={freshApi()} />);
    fireEvent.click(screen.getByRole('button', { name: /More actions for TOEIC 550 - Full test/ }));
    const menu = screen.getByRole('menu');
    // status EDITING → được Preview (canReview), Delete disabled khi usedCount < 1 → hiện
    expect(within(menu).getByRole('menuitem', { name: 'Preview' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });
});

describe('ToeicUpsert — create flow (full test 3 bước doltech)', () => {
  it('Create test → step Basic info: Create disabled khi thiếu Test name; tạo xong chuyển edit', async () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create test' }));

    // chrome step navbar doltech — 3 bước full test (step ngoài current±1 chỉ icon
    // simplify — truy cập qua aria-label, cùng pattern Wizard.test)
    expect(screen.getByText('Basic info')).toBeInTheDocument();
    expect(screen.getByText('Select part')).toBeInTheDocument();
    expect(screen.getByLabelText('Bước 3: Publish for')).toBeInTheDocument();
    // form basic info — labels 1:1 doltech
    expect(screen.getByLabelText('Test name')).toBeInTheDocument();
    expect(screen.getByLabelText('Level')).toBeInTheDocument();
    expect(screen.getByLabelText('Exam source')).toBeInTheDocument();

    // StepActionGroup create mode — chỉ [Create], disabled khi thiếu name
    const createBtn = screen.getByRole('button', { name: 'Create' });
    expect(createBtn).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Test name'), {
      target: { value: 'TOEIC 550 - Full test 2 skills - 10.2026' },
    });
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // create → navigateEdit: edit mode hiện [Save][Next]; Finish chỉ ở step cuối
    // (mirror Wizard.test — Create → Finish null ở step đầu)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
    // sang bước cuối (Publish for) → Finish hiện
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Listening full test')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument());
    // đề đã lưu vào api (fixture store)
    const saved = api.getListing({ testType: 'FULL_TEST' }).content.find(
      (t) => t.testName === 'TOEIC 550 - Full test 2 skills - 10.2026',
    );
    expect(saved?.documentStatus).toBe('DRAFT');
  });
});

describe('ToeicUpsert — edit flow (load từ fixture + lưu)', () => {
  it('Edit từ listing → đổi Test name → Save lưu vào store', async () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} mode="toeic-reading" />);
    // row click = onUpdate (ToeicFullTable onRowClick)
    fireEvent.click(screen.getByText('TOEIC 550 - Reading full test - 09.2026'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument());
    const nameInput = screen.getByLabelText('Test name') as HTMLInputElement;
    expect(nameInput.value).toBe('TOEIC 550 - Reading full test - 09.2026');

    fireEvent.change(nameInput, { target: { value: 'TOEIC 550 - Reading full test - EDITED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByText('Đã lưu thay đổi.')).toBeInTheDocument());

    const saved = api.getDetail('tf-read-1');
    expect(saved?.testName).toBe('TOEIC 550 - Reading full test - EDITED');
  });

  it('Full test — step Select part: 2 section Listening/Reading full test + picker "Chọn Listening TOEIC"', async () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} />);
    fireEvent.click(screen.getByText('TOEIC 550 - Full test 2 skills - 09.2026'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // saveStep async (doltech handleNext await save) — đợi step 1 render
    await waitFor(() => expect(screen.getByText('Listening full test')).toBeInTheDocument());

    // FormGroupFullAllTestToeic — 2 section + selected items từ contentIds fixture
    expect(screen.getByText('Reading full test')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Select test' }).length).toBe(2);
    expect(screen.getByText('TOEIC 550 - Listening full test - 09.2026')).toBeInTheDocument();

    // mở picker — modalTitle doltech "Chọn Listening TOEIC"
    fireEvent.click(screen.getAllByRole('button', { name: 'Select test' })[0]);
    expect(screen.getByRole('dialog', { name: 'Chọn Listening TOEIC' })).toBeInTheDocument();
  });

  it('Publish for — pill "No Publish"/"For All" + Finish publish (đổi status PUBLISHED)', async () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} mode="toeic-reading" />);
    fireEvent.click(screen.getByText('TOEIC 550 - Reading full test - 09.2026'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument());
    // sang bước cuối qua step navbar (Next = await saveStep doltech)
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Basic info → Select part
    await waitFor(() => expect(screen.getByText('Part 5')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Select part → Publish for
    await waitFor(() => expect(screen.getByRole('button', { name: 'No Publish' })).toBeInTheDocument());

    expect(screen.getByRole('button', { name: 'For All' })).toBeInTheDocument();
    // Finish disabled khi chưa chọn publishFor
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'For All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

    await waitFor(() => expect(screen.getByText('Publish test success')).toBeInTheDocument());
    expect(api.getDetail('tf-read-1')?.documentStatus).toBe('PUBLISHED');
    expect(api.getDetail('tf-read-1')?.publishFor).toBe('ALL');
  });
});

describe('ToeicUpsert — practice/mini (6 bước toeicListeningSteps)', () => {
  it('practice: đủ 6 bước (Transcript/Upload/Create question là khung gap)', async () => {
    render(<ToeicDataEntryPage api={freshApi()} mode="toeic-practice" />);
    fireEvent.click(screen.getByRole('button', { name: 'Create test' }));
    // step navbar — 6 bước qua aria-label (ngoài current±1 chỉ icon simplify)
    const sixSteps = [
      'Bước 1: Basic info',
      'Bước 2: Transcript',
      'Bước 3: Upload list question',
      'Bước 4: Create question',
      'Bước 5: Preview',
      'Bước 6: Publish for',
    ];
    for (const step of sixSteps) {
      expect(screen.getByLabelText(step)).toBeInTheDocument();
    }
    // Practice/mini form có thêm Part + Directions (FormGroupBasicInfoListeningToeic)
    expect(screen.getByLabelText('Part')).toBeInTheDocument();
    expect(screen.getByLabelText('Directions')).toBeInTheDocument();
    // step navbar bước 2 → khung gap transcript
    fireEvent.click(screen.getByLabelText('Bước 2: Transcript'));
    await waitFor(() => expect(screen.getByText(/khung port/i)).toBeInTheDocument());
  });

  it('mini: listing chỉ hiện mini test', () => {
    render(<ToeicDataEntryPage api={freshApi()} mode="toeic-mini" />);
    expect(screen.getByText('TOEIC 350 - Mini test part 1 - 09.2026')).toBeInTheDocument();
    expect(screen.queryByText('TOEIC 350 - Listening part 1 - 09.2026')).toBeNull();
  });
});

describe('ToeicPreview — read-only preview (PreviewToeicFullTest skeleton)', () => {
  it('listening full: header testName + part tabs + audio script + câu hỏi', () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} mode="toeic-listening" />);
    fireEvent.click(screen.getByRole('button', { name: /More actions for TOEIC 550 - Listening full test/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Preview' }));

    expect(screen.getByText('TOEIC 550 - Listening full test - 09.2026')).toBeInTheDocument();
    // part tabs 1:1 partInfos
    for (const part of ['Part 1', 'Part 2', 'Part 3', 'Part 4']) {
      expect(screen.getByRole('tab', { name: part })).toBeInTheDocument();
    }
    // part 3 — conversation group + audio script
    fireEvent.click(screen.getByRole('tab', { name: 'Part 3' }));
    expect(screen.getByText(/Questions 32-34 refer to the following conversation/)).toBeInTheDocument();
    expect(screen.getByText(/The delivery of office supplies/)).toBeInTheDocument();
    // điều hướng part Back/Next
    expect(screen.getByRole('button', { name: 'Back to previous part' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to previous part' }));
    expect(screen.getByRole('tab', { name: 'Part 2', selected: true })).toBeInTheDocument();
  });

  it('full test 2 skills: skill switch Listening/Reading ghép parts 2 đề con', () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} mode="toeic-full" />);
    fireEvent.click(screen.getByRole('button', { name: /More actions for TOEIC 550 - Full test/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Preview' }));

    expect(screen.getByText('Full test preview')).toBeInTheDocument();
    // partInfos = listening(4) + reading(3)
    expect(screen.getByRole('tab', { name: 'Part 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Part 7' })).toBeInTheDocument();
    // skill switch — chọn Reading → part 5 active
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }));
    expect(screen.getByRole('tab', { name: 'Part 5', selected: true })).toBeInTheDocument();
  });

  it('passage MAIL template render header to/from/date (part 6 reading)', () => {
    const api = freshApi();
    render(<ToeicDataEntryPage api={api} mode="toeic-reading" />);
    fireEvent.click(screen.getByRole('button', { name: /More actions for TOEIC 550 - Reading full test/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Preview' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Part 6' }));
    expect(screen.getByText(/To: All staff/)).toBeInTheDocument();
    expect(screen.getByText(/Schedule change/)).toBeInTheDocument();
  });
});

describe('TOEIC mode config — đối chiếu doltech', () => {
  it('5 mode: typeId/typeLabel/steps 1:1 step-factory doltech', () => {
    expect(TOEIC_MODE_CONFIG['toeic-full'].typeId).toBe('FULL_TEST');
    expect(TOEIC_MODE_CONFIG['toeic-full'].typeLabel).toBe('Full test 2 skills');
    expect(TOEIC_MODE_CONFIG['toeic-full'].steps).toEqual(['Basic info', 'Select part', 'Publish for']);
    expect(TOEIC_MODE_CONFIG['toeic-reading'].typeId).toBe('FULL_READING');
    expect(TOEIC_MODE_CONFIG['toeic-listening'].typeId).toBe('FULL_LISTENING');
    expect(TOEIC_MODE_CONFIG['toeic-practice'].steps).toEqual([
      'Basic info',
      'Transcript',
      'Upload list question',
      'Create question',
      'Preview',
      'Publish for',
    ]);
    expect(TOEIC_MODE_CONFIG['toeic-mini'].mini).toBe(true);
  });
});
