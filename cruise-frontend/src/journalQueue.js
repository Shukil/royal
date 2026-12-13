import { currentTripId } from './tripSelection';

// תמונות ליומן שעוד לא עלו (אין אינטרנט, או ש-Drive לא ענה) נשמרות בטלפון, ב-IndexedDB,
// ועולות כשהחיבור חוזר. כל פריט שמור עם מזהה המשתמש, כך שמי שמתחבר באותו מכשיר מעלה רק את שלו
const DB_NAME = 'royal-journal';
const STORE = 'uploads';

const open = () =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no-indexeddb'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('user', 'user');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async (mode, action) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const result = action(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(result?.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
};

// item: { date, caption, tags, thumb, full }
export const queueUpload = (user, item) =>
  run('readwrite', (store) => store.add({
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    user,
    // התמונה שייכת ליומן של הטיול שמוצג עכשיו, ועולה רק כשהטיול הזה מוצג שוב
    trip: currentTripId(),
    addedAt: Date.now(),
  }));

export const listQueued = async (user) => {
  const items = (await run('readonly', (store) => store.index('user').getAll(user))) || [];
  const trip = currentTripId();
  return items.filter((item) => (item.trip || null) === trip).sort((a, b) => a.addedAt - b.addedAt);
};

export const removeQueued = (id) => run('readwrite', (store) => store.delete(id));
