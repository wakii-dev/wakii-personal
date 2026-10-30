// AuthoringPage demo smoke — page renders wizard với IELTS config + user switcher
// (jsdom; InMemoryWizardApi — không cần backend).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import AuthoringPage from '../src/AuthoringPage';

afterEach(() => {
  cleanup();
});

describe('AuthoringPage', () => {
  it('render demo wizard: title + governance tag + step đầu (basicInfo)', () => {
    render(<AuthoringPage />);
    expect(screen.getByText(/Authoring — wizard v1/)).toBeInTheDocument();
    expect(screen.getByText(/governance: draft → in_review → approved → published/)).toBeInTheDocument();
    expect(screen.getByLabelText('Tiêu đề section')).toBeInTheDocument();
  });

  it('default export (RemoteSlot contract — module.default)', () => {
    expect(typeof AuthoringPage).toBe('function');
  });
});
