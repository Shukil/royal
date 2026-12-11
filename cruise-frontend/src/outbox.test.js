import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addToQueue, applyCabinPending, applyTasksPending, entriesOf, flushEntries, hasPending, localCabinId, mergeChecklist,
  queueChange, sendOrQueue, shouldKeep, syncNow, useOutbox,
} from './outbox';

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
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const U = 'user-1';
const at = Date.now();
const item = (text, done = false) => ({ text, done });

// שגיאות כמו של axios: בלי תשובה (אין חיבור), או עם קוד מהשרת
const offline = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: {} } });

describe('addToQueue: איחוד שינויים לאותו פריט', () => {
  it('סימון ואז ביטול של אותה משימה מבטלים זה את זה', () => {
    let q = addToQueue([], { kind: 'cabin-toggle', userId: U, id: 't1', from: false, done: true, at });
    expect(q).toHaveLength(1);
    q = addToQueue(q, { kind: 'cabin-toggle', userId: U, id: 't1', from: true, done: false, at });
    expect(q).toHaveLength(0);
  });

  it('שינוי שני לאותה משימה שומר את המצב המקורי מהשרת', () => {
    let q = addToQueue([], { kind: 'task-toggle', userId: U, id: 'a', from: false, done: true, at });
    q = addToQueue(q, { kind: 'task-toggle', userId: U, id: 'b', from: true, done: false, at });
    q = addToQueue(q, { kind: 'task-toggle', userId: U, id: 'a', from: true, done: true, at });
    expect(q).toHaveLength(2);
    expect(q.find((e) => e.id === 'a').from).toBe(false);
  });

  it('הצ׳ק ליסט האישי נשמר כרשימה אחת, עם הגרסה שהייתה בשרת לפני השינוי הראשון', () => {
    const base = [item('דרכון'), item('קרם הגנה')];
    let q = addToQueue([], { kind: 'personal', userId: U, base, items: [item('דרכון', true), item('קרם הגנה')], at });
    q = addToQueue(q, { kind: 'personal', userId: U, base: [item('משהו אחר')], items: [item('דרכון', true)], at });
    expect(q).toHaveLength(1);
    expect(q[0].base).toEqual(base);
    expect(q[0].items).toEqual([item('דרכון', true)]);
    // חזרה בדיוק למה שבשרת: אין מה לשלוח
    q = addToQueue(q, { kind: 'personal', userId: U, base, items: base, at });
    expect(q).toHaveLength(0);
  });

  it('מחיקה של משימה שנוספה בלי חיבור פשוט מורידה את ההוספה', () => {
    let q = addToQueue([], { kind: 'cabin-add', userId: U, clientId: 'c1', text: 'מטען', at });
    q = addToQueue(q, { kind: 'cabin-toggle', userId: U, id: localCabinId('c1'), from: false, done: true, at });
    expect(q).toHaveLength(1);
    expect(q[0].done).toBe(true);
    q = addToQueue(q, { kind: 'cabin-delete', userId: U, id: localCabinId('c1'), at });
    expect(q).toHaveLength(0);
  });

  it('מחיקה של משימה קיימת מחליפה סימון שחיכה לה', () => {
    let q = addToQueue([], { kind: 'cabin-toggle', userId: U, id: 't1', from: false, done: true, at });
    q = addToQueue(q, { kind: 'cabin-delete', userId: U, id: 't1', at });
    expect(q).toEqual([{ kind: 'cabin-delete', userId: U, id: 't1', at }]);
  });

  it('שינויים ישנים מחודש נזרקים', () => {
    const old = { kind: 'task-toggle', userId: U, id: 'x', from: false, done: true, at: Date.now() - 31 * 24 * 60 * 60 * 1000 };
    const q = addToQueue([old], { kind: 'task-toggle', userId: U, id: 'y', from: false, done: true, at });
    expect(q.map((e) => e.id)).toEqual(['y']);
  });

  it('כל משתמש רואה רק את השינויים שלו', () => {
    const q = [
      { kind: 'task-toggle', userId: U, id: 'a' },
      { kind: 'task-toggle', userId: 'other', id: 'b' },
    ];
    expect(entriesOf(q, U).map((e) => e.id)).toEqual(['a']);
    expect(entriesOf(q, null)).toEqual([]);
  });
});

describe('מה מוצג עם השינויים שמחכים', () => {
  const tasks = [
    { _id: 't1', text: 'מטען', isCompleted: false, completedBy: '' },
    { _id: 't2', text: 'מתאם', isCompleted: true, completedBy: 'דנה' },
    { _id: 't3', text: 'כובע', isCompleted: false, completedBy: '' },
  ];

  it('צ׳ק ליסט החדר: סימון, מחיקה והוספה', () => {
    const shown = applyCabinPending(tasks, [
      { kind: 'cabin-toggle', id: 't1', done: true },
      { kind: 'cabin-delete', id: 't3' },
      { kind: 'cabin-add', clientId: 'c1', text: 'חטיפים', assignedTo: '' },
    ], 'יוני כהן');
    expect(shown.map((t) => t._id)).toEqual([localCabinId('c1'), 't1', 't2']);
    expect(shown[1]).toMatchObject({ isCompleted: true, completedBy: 'יוני כהן', pending: true });
    expect(shown[2].pending).toBeUndefined();
    expect(shown[0]).toMatchObject({ text: 'חטיפים', createdBy: 'יוני כהן', pending: true });
  });

  it('משימות: הסימון שמחכה מוצג', () => {
    const data = { tasks: [{ id: 'a', done: false }, { id: 'b', done: true }], people: [] };
    const shown = applyTasksPending(data, [{ kind: 'task-toggle', id: 'b', done: false }]);
    expect(shown.tasks[1]).toMatchObject({ done: false, pending: true });
    expect(shown.tasks[0].pending).toBeUndefined();
    expect(applyTasksPending(data, [])).toBe(data);
    expect(applyTasksPending(null, [])).toBe(null);
  });
});

describe('mergeChecklist: הצ׳ק ליסט האישי מול שינויים ממכשיר אחר', () => {
  const base = [item('דרכון'), item('קרם הגנה'), item('כובע')];

  it('אם השרת לא השתנה, נשלחת הרשימה מהטלפון כמו שהיא', () => {
    const local = [item('כובע', true), item('דרכון'), item('משקפיים')];
    expect(mergeChecklist(base, local, base)).toEqual(local);
  });

  it('אם השרת השתנה, נשמרים גם השינויים ממנו', () => {
    // בטלפון: סימנו דרכון, מחקו כובע, הוסיפו משקפיים
    const local = [item('דרכון', true), item('קרם הגנה'), item('משקפיים')];
    // במחשב בינתיים: סימנו קרם הגנה והוסיפו מטען
    const server = [item('דרכון'), item('קרם הגנה', true), item('כובע'), item('מטען')];
    expect(mergeChecklist(base, local, server)).toEqual([
      item('דרכון', true),
      item('קרם הגנה', true),
      item('מטען'),
      item('משקפיים'),
    ]);
  });

  it('פריט חדש שכבר קיים בשרת לא נוסף פעמיים', () => {
    const local = [...base, item('מטען')];
    const server = [...base, item('מטען', true)];
    expect(mergeChecklist(base, local, server)).toEqual(server);
  });

  it('שליחה חוזרת אחרי ניתוק לא משנה כלום (התוצאה זהה לשרת)', () => {
    const local = [item('דרכון', true), item('משקפיים')];
    const first = mergeChecklist(base, local, base);
    expect(mergeChecklist(base, local, first)).toEqual(first);
  });
});

describe('shouldKeep: מה נשאר בתור אחרי שגיאה', () => {
  it('בלי חיבור, התחברות שפגה או שגיאת שרת זמנית: נשאר', () => {
    expect(shouldKeep(offline())).toBe(true);
    expect(shouldKeep(httpError(401))).toBe(true);
    expect(shouldKeep(httpError(503))).toBe(true);
  });
  it('שגיאה שלא תסתדר בניסיון חוזר: יורד', () => {
    expect(shouldKeep(httpError(400))).toBe(false);
    expect(shouldKeep(httpError(404))).toBe(false);
  });
});

// שרת מדומה: מחזיר תשובות לפי הכתובת ורושם מה נשלח
const fakeServer = (state) => {
  const calls = [];
  const client = {
    get: async (url) => {
      calls.push(['get', url]);
      if (state.down) throw offline();
      if (url === '/personal-checklist') return { data: { items: state.personal } };
      if (url.startsWith('/cabin-tasks/')) return { data: state.cabin };
      if (url === '/tasks') return { data: { tasks: state.tasks } };
      throw httpError(404);
    },
    put: async (url, body) => {
      calls.push(['put', url, body]);
      if (state.down) throw offline();
      if (url === '/personal-checklist') state.personal = body.items;
      const cabin = state.cabin?.find((t) => `/cabin-tasks/${t._id}` === url);
      if (cabin) cabin.isCompleted = body.isCompleted;
      return { data: {} };
    },
    post: async (url, body) => {
      calls.push(['post', url, body]);
      if (state.down) throw offline();
      const task = { _id: `srv-${body.clientId}`, text: body.text, isCompleted: false };
      state.cabin.push(task);
      return { data: task };
    },
    delete: async (url) => {
      calls.push(['delete', url]);
      if (state.down) throw offline();
      state.cabin = state.cabin.filter((t) => `/cabin-tasks/${t._id}` !== url);
      return { data: { ok: true } };
    },
  };
  return { client, calls };
};

describe('flushEntries: שליחה לשרת', () => {
  it('סימון שמישהו אחר כבר עשה לא נשלח שוב, ומשימה שנמחקה בינתיים יורדת', async () => {
    const state = { cabin: [{ _id: 't1', isCompleted: true }] };
    const { client, calls } = fakeServer(state);
    const result = await flushEntries([
      { kind: 'cabin-toggle', id: 't1', from: false, done: true },
      { kind: 'cabin-toggle', id: 'gone', from: false, done: true },
    ], client);
    expect(calls.filter((c) => c[0] === 'put')).toEqual([]);
    expect(result.done).toHaveLength(2);
    expect(result.dropped.map((d) => d.reason)).toEqual(['gone']);
  });

  it('הוספה, סימון ומחיקה בחדר', async () => {
    const state = { cabin: [{ _id: 't1', isCompleted: false }, { _id: 't2', isCompleted: false }] };
    const { client, calls } = fakeServer(state);
    await flushEntries([
      { kind: 'cabin-add', clientId: 'c1', text: 'חטיפים', assignedTo: '', done: true },
      { kind: 'cabin-toggle', id: 't1', from: false, done: true },
      { kind: 'cabin-delete', id: 't2' },
    ], client);
    expect(calls.find((c) => c[0] === 'post')[2]).toMatchObject({ text: 'חטיפים', clientId: 'c1' });
    expect(state.cabin.map((t) => [t._id, t.isCompleted])).toEqual([['t1', true], ['srv-c1', true]]);
  });

  it('בלי חיבור עוצרים, ושום דבר לא יורד מהתור', async () => {
    const { client } = fakeServer({ down: true, cabin: [] });
    const result = await flushEntries([{ kind: 'task-toggle', id: 'a', from: false, done: true }], client);
    expect(result.done).toEqual([]);
    expect(result.stopped).toBeTruthy();
  });

  it('הצ׳ק ליסט האישי מתאחד עם מה שבשרת', async () => {
    const state = { personal: [item('דרכון'), item('מטען', true)] };
    const { client } = fakeServer(state);
    await flushEntries([{ kind: 'personal', base: [item('דרכון')], items: [item('דרכון', true)] }], client);
    expect(state.personal).toEqual([item('דרכון', true), item('מטען', true)]);
  });
});

describe('sendOrQueue ו-syncNow', () => {
  const entry = { kind: 'task-toggle', userId: U, id: 'a', from: false, done: true };

  it('עם חיבור נשלח מיד', async () => {
    const send = vi.fn(async () => ({ data: 'ok' }));
    const result = await sendOrQueue({ area: 'tasks', entry, send });
    expect(result).toEqual({ queued: false, response: { data: 'ok' } });
    expect(entriesOf(JSON.parse(localStorage.getItem('outbox') || '[]'), U)).toEqual([]);
  });

  it('בלי חיבור נשמר בטלפון, וגם השינוי הבא מאותו סוג נכנס לתור', async () => {
    navigator.onLine = false;
    const send = vi.fn();
    expect(await sendOrQueue({ area: 'tasks', entry, send })).toEqual({ queued: true });
    expect(send).not.toHaveBeenCalled();
    navigator.onLine = true;
    expect(hasPending(U, 'tasks')).toBe(true);
    await sendOrQueue({ area: 'tasks', entry: { ...entry, id: 'b' }, send });
    expect(send).not.toHaveBeenCalled();
    expect(entriesOf(JSON.parse(localStorage.getItem('outbox')), U)).toHaveLength(2);
  });

  it('Wi-Fi שמחובר בלי אינטרנט: הבקשה נכשלת בלי תשובה, והשינוי נשמר בתור', async () => {
    const result = await sendOrQueue({ area: 'tasks', entry, send: async () => { throw offline(); } });
    expect(result).toEqual({ queued: true });
  });

  it('שגיאה מהשרת (למשל טקסט ארוך מדי) מוצגת ולא נכנסת לתור', async () => {
    await expect(sendOrQueue({ area: 'tasks', entry, send: async () => { throw httpError(400); } })).rejects.toThrow();
    expect(hasPending(U, 'tasks')).toBe(false);
  });

  it('syncNow שולח רק את השינויים של המשתמש המחובר, ומודיע לדפים', async () => {
    queueChange(entry);
    queueChange({ ...entry, userId: 'other' });
    const synced = vi.fn();
    window.addEventListener('outbox-synced', synced);
    const { client, calls } = fakeServer({ tasks: [{ id: 'a', done: false }] });
    await syncNow(U, client);
    expect(calls).toContainEqual(['put', '/tasks/a', { done: true }]);
    const left = JSON.parse(localStorage.getItem('outbox'));
    expect(left.map((e) => e.userId)).toEqual(['other']);
    expect(synced).toHaveBeenCalledTimes(1);
  });

  it('useOutbox מיוצא לשימוש בדפים', () => {
    expect(typeof useOutbox).toBe('function');
  });
});
