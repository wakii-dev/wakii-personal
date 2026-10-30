// Setup chung cho vitest của fe-shared — chạy cho CẢ node (schema/legacy-map)
// lẫn jsdom (renderers .tsx), nên mọi thứ DOM phải guard `typeof window`.
export {};
if (typeof window !== 'undefined') {
  // jest-dom matchers — chỉ jsdom (import tĩnh làm node spec nổ "Node is not defined")
  await import('@testing-library/jest-dom/vitest');

  // matchMedia — jsdom thiếu; ui-kit useMediaQuery (host QuestionRenderer) đọc nó.
  // Desktop mặc định: width query → false.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}
