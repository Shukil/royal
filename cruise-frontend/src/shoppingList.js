import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import api from './api';
import { tripDays } from './tripDays';
import { dayLabel } from './planChecks';
import { scopedKey } from './tripSelection';

// רשימת מזכרות וקניות: הרשימה נשמרת בטלפון (localStorage) ובשרת.
// כל שינוי נשמר קודם בטלפון, ונשלח לשרת כשיש חיבור. כך הרשימה עובדת גם בנמל בלי אינטרנט.
// רשימה אישית של משתמש אחד, אז כשיש שני עותקים, האחרון שנשמר הוא שקובע
// לכל טיול רשימה משלו (tripSelection.js)
const KEY = scopedKey('royal-shopping-list');
const CHANGE = 'royal-shopping-change';

// הימים שאפשר לקנות בהם: כל הימים חוץ מהימים בים
export const SHOP_DAYS = tripDays.filter((d) => !d.sea);
export const dayName = (id) => {
  const d = SHOP_DAYS.find((x) => x.id === id);
  return d ? `${d.place} · ${dayLabel(d)}` : 'בכל מקום';
};

const empty = { userId: null, items: [], dirty: false };
let cached = null;
const read = () => {
  if (cached) return cached;
  try {
    cached = { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    cached = empty;
  }
  return cached;
};
const write = (next) => {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // אין מקום בטלפון: הרשימה עדיין בזיכרון עד שהדף נסגר
  }
  window.dispatchEvent(new Event(CHANGE));
};
const subscribe = (cb) => {
  const onStorage = (e) => {
    if (e.key !== KEY) return;
    cached = null;
    cb();
  };
  window.addEventListener(CHANGE, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE, cb);
    window.removeEventListener('storage', onStorage);
  };
};

// ===== פונקציות טהורות (נבדקות ב-shoppingList.test.js) =====
export const toServer = (items) => items.map(({ text, forWhom, day, bought }) => ({ text, forWhom: forWhom || '', day: day || '', bought: Boolean(bought) }));

// מה לקנות ביום מסוים: מה שסומן ליום הזה, ומה שלא סומן לשום יום. מה שכבר נקנה לא מופיע
export const itemsForDay = (items, dayId) => items.filter((i) => !i.bought && (i.day === dayId || !i.day));

// הרשימה לפי ימים, לפי סדר הטיול, ו"בכל מקום" בסוף
export const groupByDay = (items) => {
  const groups = SHOP_DAYS.map((d) => ({ id: d.id, title: dayName(d.id), items: items.filter((i) => i.day === d.id) }));
  groups.push({ id: '', title: 'בכל מקום', items: items.filter((i) => !i.day) });
  return groups.filter((g) => g.items.length > 0);
};

export const newItem = ({ text, forWhom = '', day = '' }) => ({
  id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  text: text.trim(), forWhom: forWhom.trim(), day, bought: false,
});

// ===== הרשימה במסך, עם השמירה לשרת =====
const push = async (userId) => {
  const state = read();
  if (state.userId !== userId || !state.dirty) return;
  const sent = state.items;
  const { data } = await api.put('/shopping-list', { items: toServer(sent) });
  // אם השתנה משהו בזמן השליחה, השינוי החדש יישלח בפעם הבאה
  if (read().items === sent) write({ userId, items: data.items, dirty: false });
};

export const useShoppingList = (userId) => {
  const state = useSyncExternalStore(subscribe, read, () => empty);
  const mine = state.userId === userId;

  const sync = useCallback(async () => {
    if (!userId) return;
    const current = read();
    if (current.userId === userId && current.dirty) {
      await push(userId).catch(() => {});
      return;
    }
    const { data } = await api.get('/shopping-list');
    if (!read().dirty || read().userId !== userId) write({ userId, items: data.items, dirty: false });
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    sync().catch(() => {});
    const onOnline = () => sync().catch(() => {});
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId, sync]);

  // שינוי: נשמר מיד בטלפון, ונשלח לשרת. בלי חיבור הוא מחכה, ונשלח כשהחיבור חוזר
  const save = useCallback((items) => {
    write({ userId, items, dirty: true });
    return push(userId);
  }, [userId]);

  return { items: mine ? state.items : [], loaded: mine, pending: mine && state.dirty, save };
};

// ===== הרשימה המשותפת של המשפחה =====
// כל בני המשפחה בטיול רואים אותה ומסמנים בה. נשמרת רק בשרת, אז עובדת עם חיבור לאינטרנט
export const useFamilyShopping = (userId) => {
  const [state, setState] = useState({ items: [], family: null, loaded: false, error: false });

  const fetchList = useCallback(() => api.get('/shopping-list/family').then(
    ({ data }) => setState({ items: data.items, family: data.family, loaded: true, error: false }),
    () => setState((s) => ({ ...s, loaded: true, error: true })),
  ), []);

  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    const load = () => api.get('/shopping-list/family').then(
      ({ data }) => alive && setState({ items: data.items, family: data.family, loaded: true, error: false }),
      () => alive && setState((s) => ({ ...s, loaded: true, error: true })),
    );
    load();
    window.addEventListener('online', load);
    return () => {
      alive = false;
      window.removeEventListener('online', load);
    };
  }, [userId]);

  // כל שינוי מחזיר את הרשימה המעודכנת, כולל מה שבני משפחה אחרים הוסיפו בינתיים
  const apply = useCallback(async (request) => {
    const { data } = await request;
    setState((s) => ({ ...s, items: data.items, error: false }));
  }, []);

  const add = useCallback((item) => apply(api.post('/shopping-list/family', item)), [apply]);
  const toggle = useCallback((item) => apply(api.put(`/shopping-list/family/${item.id}`, { bought: !item.bought })), [apply]);
  const remove = useCallback((item) => apply(api.delete(`/shopping-list/family/${item.id}`)), [apply]);

  return { ...state, reload: fetchList, add, toggle, remove };
};
