import { describe, expect, it } from 'vitest';
import { SHOP_DAYS, groupByDay, itemsForDay, newItem, toServer } from './shoppingList';

const item = (text, day = '', bought = false) => ({ id: text, text, forWhom: '', day, bought });

describe('רשימת מזכרות', () => {
  it('leaves sea days out of the days to shop on', () => {
    expect(SHOP_DAYS.some((d) => d.sea)).toBe(false);
    expect(SHOP_DAYS.map((d) => d.id)).toContain('santorini');
  });

  it('shows what is left for the day, plus what fits any day', () => {
    const items = [item('מגנט', 'santorini'), item('שמן זית'), item('צלחת', 'santorini', true), item('שטיח', 'kusadasi')];
    expect(itemsForDay(items, 'santorini').map((i) => i.text)).toEqual(['מגנט', 'שמן זית']);
  });

  it('groups by trip day in order, with any-day items last', () => {
    const items = [item('שמן זית'), item('שטיח', 'kusadasi'), item('מגנט', 'santorini')];
    expect(groupByDay(items).map((g) => g.id)).toEqual(['santorini', 'kusadasi', '']);
  });

  it('trims new items and drops local ids before saving', () => {
    const it1 = newItem({ text: '  מגנט ', forWhom: ' סבתא ', day: 'mykonos' });
    expect(it1).toMatchObject({ text: 'מגנט', forWhom: 'סבתא', day: 'mykonos', bought: false });
    expect(toServer([it1])).toEqual([{ text: 'מגנט', forWhom: 'סבתא', day: 'mykonos', bought: false }]);
  });
});
