import { useSyncExternalStore } from 'react';
import { scopedKey } from './tripSelection';

// ===== שינויים שמחכים לחיבור (תור במכשיר) =====
// על הספינה האינטרנט בתשלום, ולרוב אין חיבור. סימון בצ׳ק ליסט או במשימות לא הולך לאיבוד:
// הוא נשמר כאן, בטלפון (localStorage), ונשלח לשרת לבד כשהחיבור חוזר.
// התור שייך למשתמש שסימן (userId), ונשלח רק כשהוא מחובר. כך שינויים שנעשו לפני שההתחברות פגה
// נשלחים אחרי שמתחברים שוב, ומשתמש אחר באותו טלפון לא שולח אותם בשמו.
//
// מה נכנס לתור (kind):
// - personal: הצ׳ק ליסט האישי כולו (סימון, הוספה, עריכה, מחיקה), עם הגרסה שהייתה לפני השינוי (base)
// - cabin-toggle / cabin-add / cabin-delete: צ׳ק ליסט החדר (משותף לשותפים לחדר)
// - task-toggle: סימון משימה בדף המשימות
//
// התנגשויות: לפני השליחה קוראים מהשרת את המצב הנוכחי, ושולחים רק את מה שהמשתמש עצמו שינה.
// סימון שמישהו אחר כבר עשה לא נשלח שוב, פריט שנמחק בינתיים לא חוזר, ובצ׳ק ליסט האישי
// שינויים ממכשיר אחר נשמרים (mergeChecklist)

// לכל טיול תור משלו (tripSelection.js), והתור נשלח רק כשהטיול שלו מוצג
const KEY = 'outbox';
const key = () => scopedKey(KEY);
const CHANGE = 'outbox-change';
export const SYNCED = 'outbox-synced';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000; // שינוי שלא נשלח חודש כבר לא רלוונטי

// ===== אחסון =====
const readAll = () => {
  try {
    const list = JSON.parse(localStorage.getItem(key()) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const writeAll = (list) => {
  try {
    if (list.length) localStorage.setItem(key(), JSON.stringify(list));
    else localStorage.removeItem(key());
  } catch {
    // בלי אחסון השינוי פשוט לא נשמר לשליחה מאוחרת
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE));
};

// ===== פעולות על התור (פונקציות טהורות, נבדקות ב-outbox.test.js) =====

// מזהה ייחודי לשינוי: שינוי חדש לאותו פריט מחליף את הקודם
const keyOf = (e) => {
  if (e.kind === 'personal') return `${e.userId}:personal`;
  if (e.kind === 'cabin-add') return `${e.userId}:cabin-add:${e.clientId}`;
  return `${e.userId}:${e.kind}:${e.id}`;
};

const sameList = (a, b) =>
  a.length === b.length && a.every((x, i) => x.text === b[i].text && Boolean(x.done) === Boolean(b[i].done));

export const LOCAL_PREFIX = 'local-';
export const localCabinId = (clientId) => `${LOCAL_PREFIX}${clientId}`;
const clientIdOf = (id) => (String(id).startsWith(LOCAL_PREFIX) ? String(id).slice(LOCAL_PREFIX.length) : null);

// מוסיף שינוי לתור ומאחד אותו עם מה שכבר מחכה לאותו פריט
export const addToQueue = (queue, entry) => {
  const list = queue.filter((e) => Date.now() - (e.at || 0) < MAX_AGE);
  const key = keyOf(entry);
  const existing = list.find((e) => keyOf(e) === key);
  const rest = list.filter((e) => keyOf(e) !== key);

  if (entry.kind === 'personal') {
    const base = existing ? existing.base : entry.base;
    // חזרו בדיוק למה שהיה בשרת: אין מה לשלוח
    if (sameList(base, entry.items)) return rest;
    return [...rest, { ...entry, base }];
  }

  if (entry.kind === 'cabin-toggle' || entry.kind === 'task-toggle') {
    // סימון של פריט שעוד לא נשלח לשרת: מעדכנים את ההוספה עצמה
    const clientId = entry.kind === 'cabin-toggle' && clientIdOf(entry.id);
    if (clientId) {
      return list.map((e) => (e.kind === 'cabin-add' && e.userId === entry.userId && e.clientId === clientId ? { ...e, done: entry.done } : e));
    }
    const from = existing ? existing.from : entry.from;
    // סימנו וביטלו (או להפך): חזרנו למצב שבשרת
    if (Boolean(from) === Boolean(entry.done)) return rest;
    return [...rest, { ...entry, from }];
  }

  if (entry.kind === 'cabin-delete') {
    const clientId = clientIdOf(entry.id);
    // מחיקה של פריט שעוד לא נשלח: פשוט לא שולחים אותו
    if (clientId) return list.filter((e) => !(e.kind === 'cabin-add' && e.userId === entry.userId && e.clientId === clientId));
    const withoutToggle = rest.filter((e) => !(e.kind === 'cabin-toggle' && e.userId === entry.userId && e.id === entry.id));
    return [...withoutToggle, entry];
  }

  return [...rest, entry];
};

// השינויים של משתמש אחד
export const entriesOf = (queue, userId) => (userId ? queue.filter((e) => e.userId === String(userId)) : []);

// צ׳ק ליסט החדר כפי שהוא נראה עם השינויים שמחכים (pending: עוד לא נשלח)
export const applyCabinPending = (tasks, entries, me = '') => {
  const deleted = new Set(entries.filter((e) => e.kind === 'cabin-delete').map((e) => e.id));
  const toggles = new Map(entries.filter((e) => e.kind === 'cabin-toggle').map((e) => [e.id, e.done]));
  const shown = (tasks || [])
    .filter((t) => !deleted.has(t._id))
    .map((t) =>
      toggles.has(t._id)
        ? { ...t, isCompleted: toggles.get(t._id), completedBy: toggles.get(t._id) ? me : '', pending: true }
        : t,
    );
  const added = entries
    .filter((e) => e.kind === 'cabin-add')
    .map((e) => ({
      _id: localCabinId(e.clientId),
      text: e.text,
      assignedTo: e.assignedTo || '',
      createdBy: me,
      isCompleted: Boolean(e.done),
      completedBy: e.done ? me : '',
      pending: true,
    }))
    .reverse(); // השרת מחזיר את החדשות ראשונות
  return [...added, ...shown];
};

// המשימות (דף המשימות ומסך "היום") עם הסימונים שמחכים
export const applyTasksPending = (data, entries) => {
  if (!data?.tasks) return data;
  const toggles = new Map(entries.filter((e) => e.kind === 'task-toggle').map((e) => [e.id, e.done]));
  if (!toggles.size) return data;
  return {
    ...data,
    tasks: data.tasks.map((t) => (toggles.has(t.id) ? { ...t, done: toggles.get(t.id), doneBy: '', pending: true } : t)),
  };
};

// ===== איחוד הצ׳ק ליסט האישי =====
// base: הרשימה בשרת לפני השינוי במכשיר הזה. local: הרשימה במכשיר. server: מה שבשרת עכשיו.
// אם השרת לא השתנה בינתיים, נשלחת הרשימה מהמכשיר כמו שהיא (כולל הסדר).
// אם השתנה (למשל ממחשב אחר), מחילים על הרשימה מהשרת רק את מה שהשתנה במכשיר, לפי הטקסט:
// פריטים שנמחקו כאן נמחקים, סימונים שהשתנו כאן מתעדכנים, ופריטים חדשים נוספים בסוף.
// עריכת טקסט נחשבת מחיקה של הישן והוספה של החדש
export const mergeChecklist = (base, local, server) => {
  const clean = (list) => list.map(({ text, done }) => ({ text, done: Boolean(done) }));
  if (sameList(clean(base), clean(server))) return clean(local);

  const baseDone = new Map(base.map((i) => [i.text, Boolean(i.done)]));
  const localTexts = new Set(local.map((i) => i.text));
  const removed = new Set(base.filter((i) => !localTexts.has(i.text)).map((i) => i.text));
  const changedDone = new Map(
    local.filter((i) => baseDone.has(i.text) && baseDone.get(i.text) !== Boolean(i.done)).map((i) => [i.text, Boolean(i.done)]),
  );

  const merged = server
    .filter((i) => !removed.has(i.text))
    .map((i) => ({ text: i.text, done: changedDone.has(i.text) ? changedDone.get(i.text) : Boolean(i.done) }));
  const present = new Set(merged.map((i) => i.text));
  for (const i of local) {
    if (!baseDone.has(i.text) && !present.has(i.text)) {
      merged.push({ text: i.text, done: Boolean(i.done) });
      present.add(i.text);
    }
  }
  return merged;
};

// ===== שגיאות =====
// בלי תשובה מהשרת (אין אינטרנט, Wi-Fi של הספינה בלי חבילה, תם הזמן): השינוי נשאר בתור.
// שגיאת שרת זמנית (5xx) או התחברות שפגה (401): גם נשאר. כל שגיאה אחרת (פריט שנמחק, טקסט לא תקין)
// לא תסתדר בניסיון חוזר, אז השינוי יורד מהתור
export const isOfflineError = (err) => !err?.response;
export const shouldKeep = (err) => isOfflineError(err) || err.response.status === 401 || err.response.status >= 500;

// ===== שליחה לשרת =====
// client: מופע axios (api.js). מחזיר מה קרה, כדי שהדפים ידעו לרענן
// בקשה שלא נענית תוך חצי דקה (Wi-Fi של ספינה שמחובר אבל לא מעביר כלום) נחשבת "אין חיבור"
export const SEND_TIMEOUT = 30 * 1000;
const opts = { timeout: SEND_TIMEOUT };

export const flushEntries = async (entries, client) => {
  const done = [];
  const dropped = [];
  let stopped = null;
  const cache = {};
  const once = (name, load) => (cache[name] ??= load());

  for (const e of entries) {
    try {
      if (e.kind === 'personal') {
        const { data } = await client.get('/personal-checklist', opts);
        const items = mergeChecklist(e.base, e.items, data.items);
        if (!sameList(items, data.items.map(({ text, done }) => ({ text, done: Boolean(done) })))) {
          await client.put('/personal-checklist', { items }, opts);
        }
      } else if (e.kind.startsWith('cabin-')) {
        if (e.kind === 'cabin-add') {
          const { data: task } = await client.post('/cabin-tasks', { text: e.text, assignedTo: e.assignedTo, clientId: e.clientId }, opts);
          if (e.done) await client.put(`/cabin-tasks/${task._id}`, { isCompleted: true }, opts);
        } else {
          const list = await once('cabin', () => client.get(`/cabin-tasks/${e.cabinNumber || 'mine'}`, opts).then((r) => r.data));
          const current = list.find((t) => t._id === e.id);
          if (!current) {
            // שותף לחדר מחק את המשימה בינתיים: אין מה לסמן או למחוק
            if (e.kind === 'cabin-toggle') dropped.push({ entry: e, reason: 'gone' });
          } else if (e.kind === 'cabin-delete') {
            await client.delete(`/cabin-tasks/${e.id}`, opts);
          } else if (Boolean(current.isCompleted) !== Boolean(e.done)) {
            await client.put(`/cabin-tasks/${e.id}`, { isCompleted: e.done }, opts);
          }
        }
      } else if (e.kind === 'task-toggle') {
        const data = await once('tasks', () => client.get('/tasks', opts).then((r) => r.data));
        const current = data.tasks?.find((t) => t.id === e.id);
        if (!current) dropped.push({ entry: e, reason: 'gone' });
        else if (Boolean(current.done) !== Boolean(e.done)) await client.put(`/tasks/${e.id}`, { done: e.done }, opts);
      }
      done.push(e);
    } catch (err) {
      if (shouldKeep(err)) {
        stopped = err;
        break; // לא ממשיכים בלי חיבור; הסדר נשמר לפעם הבאה
      }
      dropped.push({ entry: e, reason: 'rejected' });
      done.push(e);
    }
  }
  return { done, dropped, stopped };
};

// ===== מצב התור לאתר =====
let snapshotRaw;
let snapshot = [];
const current = () => {
  let raw;
  try {
    raw = localStorage.getItem(key());
  } catch {
    raw = null;
  }
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    snapshot = readAll();
  }
  return snapshot;
};

const subscribe = (onChange) => {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener('storage', onChange);
  };
};

// כל התור (מתעדכן גם מלשונית אחרת)
export const useOutbox = () => useSyncExternalStore(subscribe, current, () => snapshot);

export const queueChange = (entry) => {
  writeAll(addToQueue(readAll(), { ...entry, userId: String(entry.userId), at: Date.now() }));
};

// האם יש כבר שינויים מאותו סוג שמחכים. אז גם השינוי הבא נכנס לתור, כדי שהסדר יישמר
export const hasPending = (userId, area) =>
  entriesOf(readAll(), userId).some((e) => (area === 'cabin' ? e.kind.startsWith('cabin-') : area === 'tasks' ? e.kind === 'task-toggle' : e.kind === 'personal'));

// שינוי מהמסך: נשלח מיד כשיש חיבור, ונכנס לתור כשאין (או כשכבר מחכים שינויים מאותו סוג).
// send מקבל אפשרויות לבקשה (זמן מקסימלי). מחזיר { queued } או { response }.
// שגיאה שהשרת החזיר (למשל טקסט ארוך מדי) נזרקת כרגיל, כדי שהמסך יציג אותה
export const sendOrQueue = async ({ area, entry, send }) => {
  const queue = () => {
    queueChange(entry);
    return { queued: true };
  };
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!online || hasPending(entry.userId, area)) return queue();
  try {
    return { queued: false, response: await send(opts) };
  } catch (err) {
    if (isOfflineError(err)) return queue();
    throw err;
  }
};

// ===== שליחה אוטומטית =====
let syncing = false;
let syncError = '';
const statusListeners = new Set();
const notifyStatus = () => statusListeners.forEach((l) => l());
export const subscribeSyncStatus = (l) => {
  statusListeners.add(l);
  return () => statusListeners.delete(l);
};
export const getSyncStatus = () => (syncing ? 'syncing' : syncError);

// שולח את מה שמחכה של המשתמש המחובר. userId ו-client מגיעים מבחוץ (App.jsx), כדי שהקובץ לא יהיה תלוי בהתחברות
export const syncNow = async (userId, client) => {
  if (syncing || !userId) return null;
  const mine = entriesOf(readAll(), userId);
  if (!mine.length) return null;
  syncing = true;
  syncError = '';
  notifyStatus();
  try {
    const result = await flushEntries(mine, client);
    const sent = new Set(result.done.map(keyOf));
    writeAll(readAll().filter((e) => !sent.has(keyOf(e))));
    if (result.dropped.length) syncError = 'dropped';
    if (result.done.length && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SYNCED, { detail: { kinds: [...new Set(result.done.map((e) => e.kind))] } }));
    }
    return result;
  } finally {
    syncing = false;
    notifyStatus();
  }
};

export const clearSyncProblem = () => {
  syncError = '';
  notifyStatus();
};
