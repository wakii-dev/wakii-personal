// Smoke — the Page renders its Table with sample rows (jsdom; no provider needed
// because the Page does not use react-query yet — wrap QueryClientProvider here
// once useQuery lands).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AiMockTestPage } from '../src/AiMockTestPage';

afterEach(() => {
  cleanup();
});

describe('AiMockTestPage', () => {
  it('renders the title + sample rows', () => {
    render(<AiMockTestPage />);
    expect(screen.getByText('AiMockTest')).toBeInTheDocument();
    expect(screen.getByText('sample row 1')).toBeInTheDocument();
  });
});
