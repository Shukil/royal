import { describe, expect, it } from 'vitest';
import bundled from '../../utils/tripSchedule.json';
import { isUsableTrip, pickTrip, sameTrip } from './tripSource';

// הטיול שהאתר מציג: השמור מהשרת אם הוא תקין, ואחרת העותק שנבנה עם האתר
const fromServer = { ...bundled, version: '2027-01-01T00:00:00.000Z', days: bundled.days.map((d) => (d.id === 'santorini' ? { ...d, boardBy: '21:30' } : d)) };

describe('הטיול שהאתר מציג', () => {
  it('העותק של האתר תקין', () => {
    expect(isUsableTrip(bundled)).toBe(true);
  });

  it('בלי טיול שמור, או עם שמור לא תקין: העותק של האתר', () => {
    expect(pickTrip(null, bundled)).toBe(bundled);
    expect(pickTrip('not json', bundled)).toBe(bundled);
    expect(pickTrip(JSON.stringify({ days: [] }), bundled)).toBe(bundled);
    const gap = { ...bundled, days: bundled.days.filter((d) => d.id !== 'rome-2') };
    expect(pickTrip(JSON.stringify(gap), bundled)).toBe(bundled);
    const badTime = { ...bundled, days: bundled.days.map((d, i) => (i === 5 ? { ...d, boardBy: '9:30' } : d)) };
    expect(pickTrip(JSON.stringify(badTime), bundled)).toBe(bundled);
    const twice = { ...bundled, days: [bundled.days[0], { ...bundled.days[1], id: bundled.days[0].id }] };
    expect(pickTrip(JSON.stringify(twice), bundled)).toBe(bundled);
  });

  it('טיול שמור מהשרת גובר על העותק של האתר', () => {
    const picked = pickTrip(JSON.stringify(fromServer), bundled);
    expect(picked.days.find((d) => d.id === 'santorini').boardBy).toBe('21:30');
  });

  it('השוואה לפי מה שמוצג, בלי המזהה ותאריך העדכון', () => {
    expect(sameTrip(bundled, { ...bundled, id: 'x', version: 'y' })).toBe(true);
    expect(sameTrip(bundled, fromServer)).toBe(false);
    expect(sameTrip(null, bundled)).toBe(false);
  });
});
