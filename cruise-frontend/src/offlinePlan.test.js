import { describe, expect, it } from 'vitest';
import { allTiles, apiPaths, fitZoom, guideTiles, mapSize, photoUrls, prepSummary, tileXY } from './offlinePlan';
import { mapPoints } from './mapData';
import { planDays } from './planChecks';
import { scheduleDays } from './tripSchedule';

const phone = mapSize(390, 844);

describe('אריחי מפה', () => {
  it('tileXY לפי הנוסחה של OpenStreetMap', () => {
    // הקולוסאום בזום 13
    expect(tileXY(41.89094, 12.4919, 13)).toEqual({ x: 4380, y: 3044 });
    expect(tileXY(0, 0, 1)).toEqual({ x: 1, y: 1 });
  });

  it('גודל המפה בטלפון כמו ב-styles/guide-map.css', () => {
    expect(phone).toEqual({ width: 358, height: 460 });
    expect(mapSize(1400, 400)).toEqual({ width: 868, height: 280 });
  });

  it('הזום הפותח מכניס את כל הנקודות למסך', () => {
    for (const points of Object.values(mapPoints)) {
      const z = fitZoom(points, phone);
      expect(z).toBeGreaterThanOrEqual(8);
      expect(z).toBeLessThanOrEqual(16);
      // זום אחד פנימה כבר לא מכניס את כולן
      expect(fitZoom(points, { ...phone, maxZoom: z + 1 })).toBe(z);
    }
  });

  it('כל מפה: עד 80 אריחים, כולם כתובות של OpenStreetMap, בלי כפילויות', () => {
    for (const points of Object.values(mapPoints)) {
      const tiles = guideTiles(points, phone);
      expect(tiles.length).toBeGreaterThan(4);
      expect(tiles.length).toBeLessThanOrEqual(80);
      expect(new Set(tiles).size).toBe(tiles.length);
      tiles.forEach((url) => expect(url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/));
    }
  });

  it('האריח שבו נמצאת כל נקודה נשמר בזום הפותח', () => {
    for (const points of Object.values(mapPoints)) {
      const tiles = new Set(guideTiles(points, phone));
      const z = fitZoom(points, phone);
      for (const p of points) {
        const { x, y } = tileXY(p.lat, p.lon, z);
        expect(tiles.has(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`)).toBe(true);
      }
    }
  });

  it('בסך הכול פחות מ-1000 אריחים (מדיניות השימוש של OpenStreetMap)', () => {
    expect(allTiles(phone).length).toBeLessThan(1000);
    expect(allTiles(mapSize(1400, 900)).length).toBeLessThan(1000);
  });

  it('בלי נקודות אין אריחים', () => {
    expect(guideTiles([], phone)).toEqual([]);
  });
});

describe('תמונות', () => {
  it('כל תמונה בשני הגדלים', () => {
    const urls = photoUrls({ a: { src: 'https://upload.wikimedia.org/x/960px-A.jpg' }, b: [{ src: 'https://upload.wikimedia.org/x/960px-B.jpg' }] });
    expect(urls.sort()).toEqual([
      'https://upload.wikimedia.org/x/500px-A.jpg',
      'https://upload.wikimedia.org/x/500px-B.jpg',
      'https://upload.wikimedia.org/x/960px-A.jpg',
      'https://upload.wikimedia.org/x/960px-B.jpg',
    ]);
  });

  it('כל התמונות באתר מ-Wikimedia', () => {
    const urls = photoUrls();
    expect(urls.length).toBeGreaterThan(20);
    urls.forEach((u) => expect(new URL(u).hostname.endsWith('wikimedia.org')).toBe(true));
  });
});

describe('נתונים מהשרת', () => {
  it('כל הכתובות שהדפים צריכים, כולל כל אירוע והחדר של המשתמש בלבד', () => {
    const paths = apiPaths({ user: { cabinNumber: '12001' }, events: [{ id: 'e1' }, { id: 'e2' }, { id: 'e1' }] });
    expect(paths).toEqual(expect.arrayContaining([
      '/events', '/events/people', '/plan', '/tasks', '/personal-checklist', '/ship-clock', '/announcements', '/helper/info',
      '/events/e1', '/events/e2', '/cabin-tasks/12001',
    ]));
    planDays.forEach((d) => expect(paths).toContain(`/plan/${d.date}`));
    scheduleDays.filter((d) => d.boardBy).forEach((d) => expect(paths).toContain(`/port-day/${d.date}`));
    expect(paths.filter((p) => p.startsWith('/cabin-tasks/'))).toEqual(['/cabin-tasks/12001']);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('בלי חדר לא מבקשים צ׳ק ליסט חדר', () => {
    expect(apiPaths({ user: {} }).some((p) => p.startsWith('/cabin-tasks/'))).toBe(false);
  });

  it('לא נשמרים דפים שאסור לשמור (התחברות, ניהול, עדכוני האתר)', () => {
    const paths = apiPaths({ user: { cabinNumber: '1' }, events: [] });
    expect(paths.some((p) => /^\/(auth|admin|updates|health)/.test(p))).toBe(false);
  });
});

describe('prepSummary', () => {
  it('מוכן רק כשכל הנתונים מהשרת נשמרו', () => {
    expect(prepSummary(null)).toBe('none');
    expect(prepSummary({ api: { ok: 3, total: 4 } })).toBe('partial');
    expect(prepSummary({ api: { ok: 4, total: 4 }, maps: { ok: 9, total: 10 }, photos: { ok: 5, total: 5 } })).toBe('mostly');
    expect(prepSummary({ api: { ok: 4, total: 4 }, maps: { ok: 10, total: 10 }, photos: { ok: 5, total: 5 } })).toBe('full');
  });
});
