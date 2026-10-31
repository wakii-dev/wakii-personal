// Sider menu LMS — cấu trúc 1:1 doltech useStudentDashboardLeftSidebarMenu:
// 7 item đúng nhãn + path, 2 nhóm main/footer, DOL Linearculture visible:false
// (có dữ liệu, không render), active theo pathname, click navigate.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LMS_SIDEBAR_MENU_GROUPS,
  StudentSider,
} from '../src/components/lms/StudentSider';

function renderSiderAt(path: string) {
  const locs: string[] = [];
  function LocationProbe() {
    const location = useLocation();
    locs.push(location.pathname);
    return null;
  }
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <StudentSider />
    </MemoryRouter>,
  );
  return { ...utils, locs };
}

afterEach(cleanup);

describe('LMS sider — cấu trúc menu (parity doltech)', () => {
  it('2 nhóm main/footer với 7 item đúng nhãn + path doltech', () => {
    expect(LMS_SIDEBAR_MENU_GROUPS.map((g) => g.id)).toEqual(['main', 'footer']);

    const main = LMS_SIDEBAR_MENU_GROUPS[0].items;
    expect(main.map((i) => i.label)).toEqual(['Home', 'Courses', 'Room & schedule']);
    expect(main.map((i) => i.path)).toEqual([
      '/my-classes',
      '/my-classes/courses',
      '/my-classes/room-n-schedule',
    ]);

    const footer = LMS_SIDEBAR_MENU_GROUPS[1].items;
    expect(footer.map((i) => i.label)).toEqual([
      'Test history',
      'Certificates',
      'Memory capsule',
      'DOL Linearculture',
    ]);
    expect(footer.map((i) => i.path)).toEqual([
      '/my-classes/test-history',
      '/my-classes/certificates',
      '/my-classes/memories',
      '/my-classes/linear-culture',
    ]);
  });

  it('DOL Linearculture visible:false như doltech — giữ dữ liệu, KHÔNG render', () => {
    const linearculture = LMS_SIDEBAR_MENU_GROUPS[1].items.find((i) => i.id === 'linearculture');
    expect(linearculture?.visible).toBe(false);

    renderSiderAt('/my-classes');
    expect(screen.queryByText('DOL Linearculture')).not.toBeInTheDocument();
    // 6 item visible còn lại đều render
    for (const label of ['Home', 'Courses', 'Room & schedule', 'Test history', 'Certificates', 'Memory capsule']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('render đủ 6 nút menu (button) trong 2 nhóm', () => {
    renderSiderAt('/my-classes');
    const buttons = screen
      .getAllByRole('button')
      .filter((b) => b.dataset.testid?.startsWith('lms-sider-item-'));
    expect(buttons).toHaveLength(6);
  });
});

describe('LMS sider — hành vi active + navigate', () => {
  it('item khớp pathname mang aria-current=page', () => {
    renderSiderAt('/my-classes/courses');
    const courses = screen.getByTestId('lms-sider-item-courses');
    expect(courses).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('lms-sider-item-home')).not.toHaveAttribute('aria-current');
  });

  it('click item → navigate sang path doltech', async () => {
    const { locs } = renderSiderAt('/my-classes');
    await userEvent.setup().click(screen.getByTestId('lms-sider-item-room-n-schedule'));
    expect(locs.at(-1)).toBe('/my-classes/room-n-schedule');
  });

  it('activePath override — dùng khi route chưa wire đầy đủ', () => {
    render(
      <MemoryRouter initialEntries={['/my-classes']}>
        <StudentSider activePath="/my-classes/certificates" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('lms-sider-item-certifications')).toHaveAttribute('aria-current', 'page');
  });
});
