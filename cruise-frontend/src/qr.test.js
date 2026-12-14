import { describe, expect, it } from 'vitest';
import { penalty, qrCode, qrPath } from './qr';

// סימן פינה: 7x7, מסגרת כהה, טבעת בהירה ומרכז כהה של 3x3
const finderAt = (m, x0, y0) => {
  for (let dy = 0; dy < 7; dy++) {
    for (let dx = 0; dx < 7; dx++) {
      const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      if (m[y0 + dy][x0 + dx] !== (ring !== 2)) return false;
    }
  }
  return true;
};

describe('קוד QR', () => {
  it('קישור הזמנה רגיל יוצא בגרסה קטנה עם שלושה סימני פינה', () => {
    const q = qrCode('https://royalshuki.vercel.app/join?code=AB12CD');
    expect(q.version).toBe(4);
    expect(q.size).toBe(33);
    expect(q.modules).toHaveLength(33);
    expect(finderAt(q.modules, 0, 0)).toBe(true);
    expect(finderAt(q.modules, 26, 0)).toBe(true);
    expect(finderAt(q.modules, 0, 26)).toBe(true);
  });

  it('קווי התזמון מתחלפים בין כהה לבהיר, והריבוע הכהה הקבוע במקומו', () => {
    const { modules: m, size } = qrCode('hello');
    for (let i = 8; i < size - 8; i++) {
      expect(m[6][i]).toBe(i % 2 === 0);
      expect(m[i][6]).toBe(i % 2 === 0);
    }
    expect(m[size - 8][8]).toBe(true);
  });

  // מטריצה מוכרת מהספרייה qrcode של Python (גרסה 1, רמה M, מסכה 0) לטקסט "A"
  it('תואם למטריצה מוכרת', () => {
    const rows = qrCode('A', { mask: 0 }).modules.map((r) => r.map((c) => (c ? 1 : 0)).join(''));
    expect(rows[0]).toBe('111111100111001111111');
    expect(rows[8]).toBe('101010100011000010010');
    expect(rows[20]).toBe('111111101000101010111');
  });

  it('עברית עוברת כ-UTF-8, וגרסה גדולה יותר כשהטקסט ארוך', () => {
    expect(qrCode('שלום').version).toBe(1);
    expect(qrCode('x'.repeat(150)).version).toBe(8);
    expect(() => qrCode('x'.repeat(300))).toThrow();
  });

  it('בוחר את המסכה עם הניקוד הנמוך', () => {
    const best = qrCode('https://example.com/join?code=Q1');
    for (let mask = 0; mask < 8; mask++) {
      expect(penalty(best.modules)).toBeLessThanOrEqual(penalty(qrCode('https://example.com/join?code=Q1', { mask }).modules));
    }
  });

  it('נתיב SVG עם שוליים', () => {
    expect(qrPath([[true, false], [false, true]])).toBe('M4 4h1v1h-1zM5 5h1v1h-1z');
  });
});
