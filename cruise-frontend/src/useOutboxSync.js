import { useEffect } from 'react';
import api from './api';
import { entriesOf, syncNow, useOutbox } from './outbox';

// שולח את השינויים שמחכים בטלפון (outbox.js) כשיש הזדמנות: בפתיחת האתר, כשהחיבור חוזר,
// כשחוזרים לאפליקציה, כשנוסף שינוי חדש, ופעם בדקה כל עוד משהו מחכה
const RETRY_EVERY = 60 * 1000;

const useOutboxSync = (user) => {
  const userId = user?.id ? String(user.id) : null;
  const waiting = entriesOf(useOutbox(), userId).length;

  useEffect(() => {
    if (!userId || !waiting) return undefined;
    const trySync = () => {
      if (navigator.onLine) syncNow(userId, api).catch(() => {});
    };
    const onVisible = () => document.visibilityState === 'visible' && trySync();
    trySync();
    window.addEventListener('online', trySync);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(trySync, RETRY_EVERY);
    return () => {
      window.removeEventListener('online', trySync);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [userId, waiting]);
};

export default useOutboxSync;
