import { useEffect } from 'react';
import api from './api';
import { isStandalone } from './installPrompt';
import { getPrepared } from './offlinePrep';
import { readinessPayload, shouldReport } from './readinessRules';
import { scopedKey } from './tripSelection';

// האתר מדווח לשרת על ההכנות לטיול של המשתמש (routes/readiness.js), לדף "מי מוכן לטיול" של המנהלים:
// האם האתר מותקן כאפליקציה, ומתי לחצו "להתכונן להפלגה" ומה נשמר. רק כשיש חיבור,
// ולכל היותר פעם ב-12 שעות (readinessRules.js), אלא אם משהו השתנה (למשל אחרי הכנה חדשה)
// הדיווח שייך לטיול שמוצג (tripSelection.js)
const LAST_KEY = scopedKey('readiness-reported');

const readLast = () => {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY));
  } catch {
    return null;
  }
};
const writeLast = (value) => {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(value));
  } catch {
    // בלי אחסון פשוט נדווח שוב בפעם הבאה
  }
};

// שולח אם צריך. לא זורק אף פעם
export const reportReadiness = async (userId) => {
  try {
    const id = userId ? String(userId) : null;
    const payload = readinessPayload({ installed: isStandalone(), prepared: id ? getPrepared(id) : null });
    const now = Date.now();
    if (!shouldReport({ last: readLast(), userId: id, payload, now, online: navigator.onLine })) return false;
    await api.put('/readiness', payload);
    writeLast({ userId: id, payload, at: now });
    return true;
  } catch {
    return false;
  }
};

// בפתיחת האתר, כשחוזרים אליו וכשהחיבור חוזר (App.jsx)
export const useReadinessReport = (user) => {
  const userId = user?.id ? String(user.id) : null;
  useEffect(() => {
    if (!userId) return undefined;
    const run = () => {
      if (document.visibilityState === 'visible') reportReadiness(userId);
    };
    run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [userId]);
};
