import { describe, expect, it } from 'vitest';
import { featuresFor, monthLabel, pathAllowed, tripWord } from './tripFeatures';
import bundled from '../../utils/tripSchedule.json';

const MAIN = bundled.slug;

describe('featuresFor', () => {
  it('treats the copy built with the site as our cruise', () => {
    expect(featuresFor(bundled, MAIN)).toEqual({ kind: 'cruise', cruise: true, main: true, off: [] });
    expect(featuresFor({ kind: 'cruise' }, MAIN)).toEqual({ kind: 'cruise', cruise: true, main: true, off: [] });
  });

  it('keeps another cruise a cruise, but not ours', () => {
    expect(featuresFor({ kind: 'cruise', slug: 'cruise-2028-ab12' }, MAIN)).toEqual({ kind: 'cruise', cruise: true, main: false, off: [] });
  });

  it('turns off the ship for flights and trips at home', () => {
    expect(featuresFor({ kind: 'flight', slug: 'flight-2027-x' }, MAIN)).toEqual({ kind: 'flight', cruise: false, main: false, off: [] });
    expect(featuresFor({ kind: 'land', slug: MAIN }, MAIN)).toEqual({ kind: 'land', cruise: false, main: false, off: [] });
  });

  it('falls back to a cruise for an unknown kind', () => {
    expect(featuresFor({ kind: 'boat' }, MAIN).kind).toBe('cruise');
  });
});

describe('pathAllowed', () => {
  const ours = { cruise: true, main: true };
  const other = { cruise: false, main: false };

  it('opens everything on our cruise', () => {
    ['/odyssey', '/guides', '/guide/santorini', '/rome-guide', '/itinerary', '/plan'].forEach((p) => {
      expect(pathAllowed(p, ours)).toBe(true);
    });
  });

  it('hides the pages written for our cruise on any other trip', () => {
    ['/odyssey', '/guides', '/guide/santorini', '/rome-guide', '/itinerary'].forEach((p) => {
      expect(pathAllowed(p, other)).toBe(false);
    });
  });

  it('keeps the pages that work on any trip', () => {
    ['/', '/plan', '/tasks', '/journal', '/cabin', '/cabin-checklist', '/guidelines'].forEach((p) => {
      expect(pathAllowed(p, other)).toBe(true);
    });
  });
});

describe('words', () => {
  it('says cruise or trip', () => {
    expect(tripWord({ cruise: true })).toBe('הפלגה');
    expect(tripWord({ cruise: false })).toBe('טיול');
  });

  it('names the month of the first day', () => {
    expect(monthLabel('2027-08-12')).toBe('אוגוסט 2027');
  });
});

describe('sections turned off by the trip admin', () => {
  it('keeps only known section keys', () => {
    expect(featuresFor({ kind: 'land', off: ['journal', 'nope'] }, MAIN).off).toEqual(['journal']);
    expect(featuresFor({ kind: 'land', off: 'journal' }, MAIN).off).toEqual([]);
  });

  it('hides the pages of a section that is off, and nothing else', () => {
    const f = featuresFor({ kind: 'land', slug: 'land-2028-ab12', off: ['journal', 'cabin'] }, MAIN);
    expect(pathAllowed('/journal', f)).toBe(false);
    expect(pathAllowed('/journal/book', f)).toBe(false);
    expect(pathAllowed('/cabin', f)).toBe(false);
    expect(pathAllowed('/cabin-checklist', f)).toBe(false);
    expect(pathAllowed('/plan', f)).toBe(true);
    expect(pathAllowed('/shopping', f)).toBe(true);
  });
});
