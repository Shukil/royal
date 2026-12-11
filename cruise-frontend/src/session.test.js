import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IDLE_LIMIT, RENEW_REMEMBER_AFTER, RENEW_WHEN_LEFT, RETRY_AFTER, clearSession, confirmLogOut, firstNameOf, getLastActivity,
  getToken, getUser, lastNameOf, saveLastActivity, saveSession, saveUser, shouldLogOut, shouldRenew, tokenInfo,
} from './session';

const MIN = 60 * 1000;

// טוקן JWT לדוגמה (רק החלק האמצעי נקרא בדפדפן; החתימה לא נבדקת כאן)
const base64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeToken = (payload) => `header.${base64url(payload)}.signature`;

// אחסון מדומה במקום localStorage של הדפדפן
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
};

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tokenInfo', () => {
  it('קורא מתי הטוקן פג ומתי נוצר, במילישניות', () => {
    const info = tokenInfo(makeToken({ iat: 1_800_000_000, exp: 1_800_000_900, r: false }));
    expect(info).toEqual({ issued: 1_800_000_000_000, exp: 1_800_000_900_000, remember: false });
  });

  it('טוקן עם "השאר אותי מחובר", וגם טוקן ישן בלי הסימון, נחשבים remember', () => {
    expect(tokenInfo(makeToken({ iat: 1, exp: 2, r: true })).remember).toBe(true);
    expect(tokenInfo(makeToken({ iat: 1, exp: 2 })).remember).toBe(true);
  });

  it('קורא base64url עם התווים - ו-_', () => {
    // שם עם תווים שבקידוד יוצרים - או _ (במקום + ו-/)
    const payload = { iat: 1, exp: 2, r: false, n: '???>>>~~~' };
    const token = makeToken(payload);
    expect(token).toMatch(/[-_]/);
    expect(tokenInfo(token).remember).toBe(false);
  });

  it('טוקן לא תקין מחזיר null', () => {
    expect(tokenInfo('garbage')).toBeNull();
    expect(tokenInfo('a.b.c')).toBeNull();
    expect(tokenInfo('')).toBeNull();
  });
});

describe('shouldLogOut', () => {
  const now = 1_800_000_000_000;
  const short = { exp: now + 10 * MIN, issued: now - 5 * MIN, remember: false };
  const remember = { exp: now + 30 * 24 * 60 * MIN, issued: now - MIN, remember: true };

  it('נשאר מחובר כשהיה שימוש לאחרונה והטוקן תקף', () => {
    expect(shouldLogOut(short, { now, lastActivity: now - MIN, online: true })).toBe(false);
  });

  it('מתנתק אחרי 15 דקות בלי שימוש', () => {
    expect(shouldLogOut(short, { now, lastActivity: now - IDLE_LIMIT + 1, online: true })).toBe(false);
    expect(shouldLogOut(short, { now, lastActivity: now - IDLE_LIMIT, online: true })).toBe(true);
  });

  it('מתנתק כשהטוקן פג, גם אם היה שימוש', () => {
    expect(shouldLogOut({ ...short, exp: now }, { now, lastActivity: now, online: true })).toBe(true);
  });

  it('בלי אינטרנט לא מתנתקים, גם אחרי הרבה זמן', () => {
    expect(shouldLogOut({ ...short, exp: now - 60 * MIN }, { now, lastActivity: now - 120 * MIN, online: false })).toBe(false);
  });

  it('עם "השאר אותי מחובר" לא מתנתקים בגלל חוסר שימוש, רק כשהטוקן פג', () => {
    expect(shouldLogOut(remember, { now, lastActivity: now - 24 * 60 * MIN, online: true })).toBe(false);
    expect(shouldLogOut({ ...remember, exp: now }, { now, lastActivity: now, online: true })).toBe(true);
  });

  it('עם "השאר אותי מחובר" וטוקן שפג, בלי אינטרנט לא מתנתקים (בים)', () => {
    expect(shouldLogOut({ ...remember, exp: now - 5 * 24 * 60 * MIN }, { now, lastActivity: now, online: false })).toBe(false);
  });
});

describe('shouldRenew', () => {
  const now = 1_800_000_000_000;
  const DAY = 24 * 60 * MIN;
  const short = (left) => ({ exp: now + left, issued: now - MIN, remember: false });
  const remember = (age) => ({ exp: now + 30 * DAY - age, issued: now - age, remember: true });

  it('מחדשים טוקן קצר כשנשארו 10 דקות או פחות', () => {
    expect(shouldRenew(short(RENEW_WHEN_LEFT + 1), { now, online: true })).toBe(false);
    expect(shouldRenew(short(RENEW_WHEN_LEFT), { now, online: true })).toBe(true);
    expect(shouldRenew(short(MIN), { now, online: true })).toBe(true);
  });

  it('מחדשים טוקן של "השאר אותי מחובר" פעם ביום', () => {
    expect(shouldRenew(remember(RENEW_REMEMBER_AFTER - MIN), { now, online: true })).toBe(false);
    expect(shouldRenew(remember(RENEW_REMEMBER_AFTER), { now, online: true })).toBe(true);
    expect(shouldRenew(remember(29 * DAY), { now, online: true })).toBe(true);
  });

  it('לא מחדשים טוקן שכבר פג או בלי אינטרנט', () => {
    expect(shouldRenew(short(0), { now, online: true })).toBe(false);
    expect(shouldRenew(short(MIN), { now, online: false })).toBe(false);
    expect(shouldRenew(remember(31 * DAY), { now, online: true })).toBe(false);
    expect(shouldRenew(remember(2 * DAY), { now, online: false })).toBe(false);
  });

  it('אחרי ניסיון שנכשל מחכים 5 דקות לפני הניסיון הבא', () => {
    const info = remember(2 * DAY);
    expect(shouldRenew(info, { now, online: true, lastTry: now - RETRY_AFTER + 1 })).toBe(false);
    expect(shouldRenew(info, { now, online: true, lastTry: now - RETRY_AFTER })).toBe(true);
  });
});

describe('confirmLogOut: ניתוק רק כשהשרת עונה', () => {
  const user = { id: 'u1', firstName: 'דנה' };
  let deleteCache;
  beforeEach(() => {
    deleteCache = vi.fn(() => Promise.resolve(true));
    vi.stubGlobal('caches', { delete: deleteCache });
  });

  it('Wi-Fi של ספינה בלי אינטרנט: נשארים מחוברים והעותק השמור לא נמחק', async () => {
    saveSession('tok-sea', user);
    expect(await confirmLogOut('tok-sea', async () => false)).toBe(false);
    expect(getToken()).toBe('tok-sea');
    expect(getUser()).toEqual(user);
    expect(deleteCache).not.toHaveBeenCalled();
  });

  it('השרת עונה: מתנתקים ומוחקים את העותק השמור', async () => {
    saveSession('tok-home', user);
    expect(await confirmLogOut('tok-home', async () => true)).toBe(true);
    expect(getToken()).toBeNull();
    expect(deleteCache).toHaveBeenCalledWith('api');
  });

  it('אם בינתיים נשמר טוקן חדש (חידוש), לא מתנתקים', async () => {
    saveSession('tok-old', user);
    const reachable = async () => {
      saveSession('tok-new', user);
      return true;
    };
    expect(await confirmLogOut('tok-old', reachable)).toBe(false);
    expect(getToken()).toBe('tok-new');
    expect(deleteCache).not.toHaveBeenCalled();
  });
});

describe('שמירת פרטי ההתחברות', () => {
  const user = { id: 'u1', firstName: 'דנה', lastName: 'לוי' };

  it('saveSession שומר את הטוקן והמשתמש ומודיע על השינוי', () => {
    const onChange = vi.fn();
    window.addEventListener('session-change', onChange);
    saveSession('tok-1', user);
    expect(getToken()).toBe('tok-1');
    expect(getUser()).toEqual(user);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('getUser מחזיר את אותו אובייקט כל עוד הנתונים לא השתנו', () => {
    saveUser(user);
    const first = getUser();
    expect(getUser()).toBe(first);
    saveUser({ ...user, firstName: 'נועה' });
    expect(getUser()).not.toBe(first);
    expect(getUser().firstName).toBe('נועה');
  });

  it('משתמש שמור לא תקין נקרא כ-null', () => {
    localStorage.setItem('user', '{not json');
    expect(getUser()).toBeNull();
  });

  it('clearSession מוחק את הטוקן ואת המשתמש', () => {
    saveSession('tok-2', user);
    clearSession();
    expect(getToken()).toBeNull();
    expect(getUser()).toBeNull();
  });

  it('כשהאחסון חסום (חלון פרטי) לא נזרקת שגיאה', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => saveSession('tok-3', user)).not.toThrow();
    expect(getToken()).toBeNull();
    expect(getUser()).toBeNull();
    expect(() => clearSession()).not.toThrow();
    expect(getLastActivity()).toBe(0);
  });

  it('זמן הפעילות האחרונה נשמר ונקרא כמספר', () => {
    expect(getLastActivity()).toBe(0);
    saveLastActivity(1_800_000_000_000);
    expect(getLastActivity()).toBe(1_800_000_000_000);
  });
});

describe('שם פרטי ושם משפחה', () => {
  it('לפי השדות החדשים', () => {
    expect(firstNameOf({ firstName: 'דנה', lastName: 'לוי' })).toBe('דנה');
    expect(lastNameOf({ firstName: 'דנה', lastName: 'לוי' })).toBe('לוי');
  });

  it('משתמש ישן עם שם מלא בלבד', () => {
    expect(firstNameOf({ name: 'דנה בר לוי' })).toBe('דנה');
    expect(lastNameOf({ name: 'דנה בר לוי' })).toBe('בר לוי');
  });

  it('בלי משתמש מחזיר מחרוזת ריקה', () => {
    expect(firstNameOf(null)).toBe('');
    expect(lastNameOf(undefined)).toBe('');
  });
});
