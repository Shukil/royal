import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ErrorBoundary from './ErrorBoundary.jsx';

// השרת של React לא מפעיל את תפיסת השגיאה, אז בודקים את המסך עצמו: מצב אחרי תקלה ומה מוצג
const screenFor = (error, { online = true } = {}) => {
  vi.stubGlobal('navigator', { onLine: online });
  const boundary = new ErrorBoundary({ children: 'תוכן הדף' });
  boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(error) };
  return renderToStaticMarkup(boundary.render());
};

afterEach(() => vi.unstubAllGlobals());

describe('ErrorBoundary', () => {
  it('בלי תקלה מציג את הדף עצמו', () => {
    const boundary = new ErrorBoundary({ children: 'תוכן הדף' });
    expect(boundary.render()).toBe('תוכן הדף');
  });

  it('תקלה רגילה: מסך בעברית עם טעינה מחדש, דף הבית ומידע החירום', () => {
    const html = screenFor(new TypeError("Cannot read properties of undefined (reading 'map')"));
    expect(html).toContain('role="alert"');
    expect(html).toContain('משהו השתבש בדף הזה');
    expect(html).toContain('לטעון מחדש');
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/emergency"');
  });

  it('דף שלא נטען בלי חיבור מסביר שאין חיבור', () => {
    const html = screenFor(new TypeError('Importing a module script failed.'), { online: false });
    expect(html).toContain('הדף הזה לא נשמר במכשיר');
  });

  it('בזמן טעינה מחדש לגרסה החדשה מציג הודעה ולא מסך לבן', () => {
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = { error: new Error('x'), reloading: true };
    expect(renderToStaticMarkup(boundary.render())).toContain('טוען את הגרסה החדשה');
  });
});
