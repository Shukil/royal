import { describe, expect, it } from 'vitest';
import { inGroup, tabsFor } from './pageGroups';

const main = { kind: 'cruise', cruise: true, main: true };
const other = { kind: 'land', cruise: false, main: false };

describe('pageGroups', () => {
  it('shows both route tabs on our cruise and only the map elsewhere', () => {
    expect(tabsFor('route', main).map((t) => t.path)).toEqual(['/itinerary', '/route']);
    expect(tabsFor('route', other).map((t) => t.path)).toEqual(['/route']);
  });

  it('keeps both cabin tabs on every trip', () => {
    expect(tabsFor('cabin', other).map((t) => t.path)).toEqual(['/cabin', '/cabin-checklist']);
  });

  it('groups tasks, the personal checklist and documents as preparations', () => {
    expect(tabsFor('prep', other).map((t) => t.path)).toEqual(['/tasks', '/personal-checklist', '/documents', '/travel']);
    expect(inGroup('/documents', 'prep', other)).toBe(true);
  });

  it('knows which group a page belongs to', () => {
    expect(inGroup('/cabin-checklist', 'cabin', main)).toBe(true);
    expect(inGroup('/cabin', 'route', main)).toBe(false);
    expect(inGroup('/itinerary', 'route', other)).toBe(false);
  });

  it('returns nothing for an unknown group', () => {
    expect(tabsFor('nope', main)).toEqual([]);
  });
});
