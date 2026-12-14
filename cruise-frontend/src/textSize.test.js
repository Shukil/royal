import { describe, expect, it } from 'vitest';
import { KEY, readTextSize, setTextSize, showTextSize, startTextSize, TEXT_SIZES } from './textSize';

const memory = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
};
const root = () => ({ dataset: {} });

describe('גודל הטקסט', () => {
  it('שלושה גדלים, רגיל קודם', () => {
    expect(TEXT_SIZES.map((s) => s.id)).toEqual(['normal', 'large', 'xl']);
  });

  it('בלי בחירה, או עם ערך לא מוכר, הגודל רגיל', () => {
    expect(readTextSize(memory())).toBe('normal');
    expect(readTextSize(memory({ [KEY]: 'huge' }))).toBe('normal');
    expect(readTextSize(null)).toBe('normal');
  });

  it('בחירה נשמרת במכשיר ומסמנת את הדף', () => {
    const store = memory();
    const page = root();
    expect(setTextSize('xl', { store, root: page })).toBe('xl');
    expect(store.data[KEY]).toBe('xl');
    expect(page.dataset.textSize).toBe('xl');
    expect(readTextSize(store)).toBe('xl');
  });

  it('חזרה לרגיל מוחקת את השמירה ואת הסימון', () => {
    const store = memory({ [KEY]: 'large' });
    const page = { dataset: { textSize: 'large' } };
    setTextSize('normal', { store, root: page });
    expect(store.data).toEqual({});
    expect(page.dataset.textSize).toBeUndefined();
  });

  it('בטעינה מחילים את מה שנבחר קודם', () => {
    const page = root();
    expect(startTextSize({ store: memory({ [KEY]: 'large' }), root: page })).toBe('large');
    expect(page.dataset.textSize).toBe('large');
  });

  it('אחסון חסום לא שובר את הבחירה', () => {
    const page = root();
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => {} };
    expect(setTextSize('large', { store: broken, root: page })).toBe('large');
    expect(page.dataset.textSize).toBe('large');
    expect(readTextSize(broken)).toBe('normal');
  });

  it('ערך לא מוכר לא מסמן את הדף', () => {
    const page = { dataset: { textSize: 'xl' } };
    showTextSize('huge', page);
    expect(page.dataset.textSize).toBeUndefined();
  });
});
