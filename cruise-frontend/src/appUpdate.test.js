import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyUpdate, dismissUpdate, isCruiseDate, isUpdateWaiting, localDate, markUpdateWaiting, reloadPage,
  resetUpdateState, setUpdater, shouldCheckForUpdate, shouldShowUpdatePrompt, subscribeUpdate,
} from './appUpdate';
import { embarkDay, lastDay } from './tripSchedule';

beforeEach(() => resetUpdateState());

describe('שאלת העדכון', () => {
  it('לא מוצגת עד שיש גרסה חדשה שמחכה', () => {
    expect(shouldShowUpdatePrompt()).toBe(false);
    markUpdateWaiting();
    expect(isUpdateWaiting()).toBe(true);
    expect(shouldShowUpdatePrompt()).toBe(true);
  });

  it('מודיעה לרכיב כשמשהו משתנה', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeUpdate(listener);
    markUpdateWaiting();
    dismissUpdate();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    markUpdateWaiting();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('"אחר כך" מסתיר את השאלה, והגרסה ממשיכה לחכות', () => {
    markUpdateWaiting();
    dismissUpdate();
    expect(shouldShowUpdatePrompt()).toBe(false);
    expect(isUpdateWaiting()).toBe(true);
  });

  it('"לעדכן" מפעיל את הגרסה שמחכה (והדף נטען מחדש כשהיא נכנסת)', () => {
    const updater = vi.fn();
    setUpdater(updater);
    markUpdateWaiting();
    expect(applyUpdate()).toBe(true);
    expect(updater).toHaveBeenCalledWith(true);
    expect(shouldShowUpdatePrompt()).toBe(false);
  });

  it('בלי Service Worker (דפדפן ישן) אין מה להפעיל', () => {
    expect(applyUpdate()).toBe(false);
  });
});

describe('reloadPage', () => {
  it('טעינה רגילה כשאין גרסה שמחכה', () => {
    const reload = vi.fn();
    const updater = vi.fn();
    setUpdater(updater);
    reloadPage(reload);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(updater).not.toHaveBeenCalled();
  });

  it('כשיש גרסה שמחכה, נכנסים אליה במקום טעינה רגילה', () => {
    const reload = vi.fn();
    const updater = vi.fn();
    setUpdater(updater);
    markUpdateWaiting();
    reloadPage(reload);
    expect(updater).toHaveBeenCalledWith(true);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('בדיקת עדכונים כשחוזרים לאתר', () => {
  const ok = { visible: true, online: true, saveData: false, date: '2027-06-01' };

  it('בודקת בימים רגילים', () => {
    expect(shouldCheckForUpdate(ok)).toBe(true);
  });
  it('לא בודקת בלי חיבור, ברקע או במצב חיסכון בנתונים', () => {
    expect(shouldCheckForUpdate({ ...ok, online: false })).toBe(false);
    expect(shouldCheckForUpdate({ ...ok, visible: false })).toBe(false);
    expect(shouldCheckForUpdate({ ...ok, saveData: true })).toBe(false);
  });
  it('לא בודקת בימי ההפלגה (Wi-Fi בתשלום), מהעלייה לספינה ועד הירידה', () => {
    expect(shouldCheckForUpdate({ ...ok, date: embarkDay.date })).toBe(false);
    expect(shouldCheckForUpdate({ ...ok, date: lastDay.date })).toBe(false);
    expect(isCruiseDate('2027-08-18')).toBe(true);
  });
  it('בודקת ברומא לפני העלייה ואחרי הירידה', () => {
    expect(isCruiseDate('2027-08-14')).toBe(false);
    expect(isCruiseDate('2027-08-23')).toBe(false);
  });
});

describe('localDate', () => {
  it('מחזירה את התאריך המקומי בפורמט של לוח הטיול', () => {
    expect(localDate(new Date(2027, 7, 5, 23, 30))).toBe('2027-08-05');
  });
});
