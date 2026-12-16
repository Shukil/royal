// מי שביקש במכשיר פחות תנועה (prefers-reduced-motion): גלילה מיידית במקום גלילה חלקה.
// ה-CSS מטפל באנימציות (styles/base.css), וזה לגלילות שהאתר עושה בעצמו
const prefersLessMotion = (win = typeof window === 'undefined' ? null : window) =>
  Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export const scrollBehavior = (win) => (prefersLessMotion(win) ? 'auto' : 'smooth');

// גלילה לראש הדף
export const scrollToTop = (win = typeof window === 'undefined' ? null : window) => {
  win?.scrollTo({ top: 0, behavior: scrollBehavior(win) });
};
