import { describe, expect, it } from 'vitest';
import {
  SELECTED_KEY, adoptTripFromUrl, inviteLink, pinFor, readSelection, scopedKey, selectionFor, shownTrip, withTripParam, writeSelection,
} from './tripSelection';
import { planSync } from './tripSync';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);

const memoryStore = () => {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
};

const days = [
  { id: 'd1', date: '2027-03-01', tz: '+02:00' },
  { id: 'd2', date: '2027-03-02', tz: '+02:00' },
];
const cruise = { name: 'ההפלגה', kind: 'cruise', days: [{ id: 'x', date: '2027-08-15', tz: '+03:00' }] };

describe('הטיול שנבחר במכשיר', () => {
  it('נשמר ונקרא, ורק מזהה תקין נחשב', () => {
    const store = memoryStore();
    expect(readSelection(store)).toBe(null);
    writeSelection(A, store);
    expect(readSelection(store)).toBe(A);
    store.setItem(SELECTED_KEY, 'not-an-id');
    expect(readSelection(store)).toBe(null);
    writeSelection(null, store);
    expect(store.getItem(SELECTED_KEY)).toBe(null);
  });

  it('הטיול הראשי שומר על המפתחות הקיימים, וכל טיול אחר מקבל סיומת משלו', () => {
    expect(scopedKey('outbox', null)).toBe('outbox');
    expect(scopedKey('outbox', A)).toBe(`outbox@${A}`);
    expect(scopedKey('outbox', A)).not.toBe(scopedKey('outbox', B));
  });

  it('מוסיף ?trip= לכתובת, בלי לדרוס טיול שכבר בכתובת', () => {
    expect(withTripParam('/api/events', null)).toBe('/api/events');
    expect(withTripParam('/api/events', A)).toBe(`/api/events?trip=${A}`);
    expect(withTripParam('/api/plan?day=d1', A)).toBe(`/api/plan?day=d1&trip=${A}`);
    expect(withTripParam(`/api/plan?trip=${B}`, A)).toBe(`/api/plan?trip=${B}`);
  });

  it('מעבר לטיול הראשי מוחק את הבחירה, ולטיול אחר שומר אותו', () => {
    expect(selectionFor({ id: A, primary: true })).toBe(null);
    expect(selectionFor({ id: B, primary: false })).toBe(B);
  });

  it('משתמש שהטיול שלו אינו ההפלגה מקבל בחירה קבועה', () => {
    const trips = [{ id: A, primary: true }, { id: B, primary: false }];
    expect(pinFor({ tripId: B, trips }, null)).toBe(B);
    expect(pinFor({ tripId: A, trips }, null)).toBe(null);
    expect(pinFor({ tripId: B, trips }, B)).toBe(null);
    expect(pinFor(null, null)).toBe(null);
    expect(shownTrip({ tripId: B, trips })).toEqual({ id: B, primary: false });
  });

  it('קישור הזמנה עם הקוד', () => {
    expect(inviteLink('ab cd', 'https://x.test')).toBe('https://x.test/join?code=ab%20cd');
  });

  it('קישור מהתראה עם ?trip= עובר לטיול של ההתראה ומוריד את הפרמטר מהכתובת', () => {
    const store = memoryStore();
    let replaced = null;
    const win = {
      location: { href: `https://x.test/schedule/e1?trip=${B}#top` },
      history: { state: null, replaceState: (_s, _t, url) => { replaced = url; } },
    };
    expect(adoptTripFromUrl(win, store)).toBe(true);
    expect(readSelection(store)).toBe(B);
    expect(replaced).toBe('/schedule/e1#top');
    // אותו טיול שכבר נבחר: לא משנים כלום
    win.location.href = `https://x.test/?trip=${B}`;
    expect(adoptTripFromUrl(win, store)).toBe(false);
    // פרמטר לא תקין לא נשמר
    win.location.href = 'https://x.test/?trip=evil';
    expect(adoptTripFromUrl(win, store)).toBe(false);
    expect(readSelection(store)).toBe(B);
  });
});

describe('planSync: מה עושים עם הטיול שהגיע מהשרת', () => {
  const north = { id: B, primary: false, name: 'צפון', kind: 'trip', days };

  it('ההפלגה בלי בחירה: נשמרת כמו קודם, בלי בחירה ובלי טעינה מחדש', () => {
    const plan = planSync({ trip: { ...cruise, id: A, primary: true }, selected: null, hasCopy: () => false, shown: cruise });
    expect(plan).toEqual({ save: true, pin: null, reload: false });
  });

  it('טיול אחר בלי בחירה (נרשם עם קוד של טיול אחר): בחירה קבועה וטעינה מחדש בפעם הראשונה', () => {
    expect(planSync({ trip: north, selected: null, hasCopy: () => false, shown: cruise })).toEqual({ save: true, pin: B, reload: true });
    expect(planSync({ trip: north, selected: null, hasCopy: (id) => id === B, shown: cruise }).reload).toBe(false);
  });

  it('תשובה של טיול אחר ממה שנבחר לא נשמרת', () => {
    expect(planSync({ trip: north, selected: A, hasCopy: () => true, shown: cruise }).save).toBe(false);
  });

  it('טיול לא תקין לא נשמר', () => {
    expect(planSync({ trip: { id: B, days: [] }, selected: null, hasCopy: () => false, shown: cruise }).save).toBe(false);
  });
});
