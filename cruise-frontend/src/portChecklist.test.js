import { describe, expect, it } from 'vitest';
import { PORT_ITEMS, readChecked, toggleChecked } from './portChecklist';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

describe('הרשימה לפני שיורדים לנמל', () => {
  it('יש בה את כרטיס הספינה, תעודה, מזומן, מים וקרם הגנה', () => {
    expect(PORT_ITEMS.map((i) => i.id)).toEqual(expect.arrayContaining(['seapass', 'id', 'cash', 'water', 'sun']));
  });

  it('סימון וביטול נשמרים ליום הזה', () => {
    const store = memory();
    expect(readChecked('2027-08-15', store, 'k')).toEqual([]);
    expect(toggleChecked('2027-08-15', 'seapass', store, 'k')).toEqual(['seapass']);
    expect(toggleChecked('2027-08-15', 'water', store, 'k')).toEqual(['seapass', 'water']);
    expect(toggleChecked('2027-08-15', 'seapass', store, 'k')).toEqual(['water']);
    expect(readChecked('2027-08-15', store, 'k')).toEqual(['water']);
  });

  it('יום נמל חדש מתחיל רשימה נקייה', () => {
    const store = memory();
    toggleChecked('2027-08-15', 'cash', store, 'k');
    expect(readChecked('2027-08-16', store, 'k')).toEqual([]);
  });

  it('ערך לא תקין או פריט שלא קיים לא שוברים את הרשימה', () => {
    const store = memory();
    store.setItem('k', 'nonsense');
    expect(readChecked('2027-08-15', store, 'k')).toEqual([]);
    store.setItem('k', JSON.stringify({ date: '2027-08-15', done: ['old', 'sun'] }));
    expect(readChecked('2027-08-15', store, 'k')).toEqual(['sun']);
  });
});
