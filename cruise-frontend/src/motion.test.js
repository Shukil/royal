import { describe, expect, it, vi } from 'vitest';
import { scrollBehavior, scrollToTop } from './motion';

const fakeWindow = (reduce) => ({
  matchMedia: (query) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }),
  scrollTo: vi.fn(),
});

describe('גלילה לפי ההגדרה של פחות תנועה', () => {
  it('גלילה חלקה כרגיל, ומיידית למי שביקש פחות תנועה', () => {
    expect(scrollBehavior(fakeWindow(false))).toBe('smooth');
    expect(scrollBehavior(fakeWindow(true))).toBe('auto');
    // דפדפן בלי matchMedia
    expect(scrollBehavior({})).toBe('smooth');
  });

  it('גלילה לראש הדף', () => {
    const win = fakeWindow(true);
    scrollToTop(win);
    expect(win.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });
});
