import { useSyncExternalStore } from 'react';
import { isServerSlow, subscribeServerSlow } from './api';
import { clearSyncProblem, entriesOf, getSyncStatus, subscribeSyncStatus, useOutbox } from './outbox';
import { useUser } from './session';

// פס שמופיע כשאין חיבור לאינטרנט (למשל על הספינה בלי חבילת גלישה).
// האתר ממשיך לעבוד עם המידע האחרון שנשמר. סימונים בצ׳ק ליסטים ובמשימות נשמרים בטלפון
// ונשלחים כשהחיבור חוזר (outbox.js); שאר השינויים דורשים חיבור.
// כשיש חיבור אבל השרת מתעכב (נרדם ב-Render ומתעורר), מוצג במקומו פס "השרת מתעורר"
const subscribe = (onChange) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

const OfflineBanner = () => {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const slow = useSyncExternalStore(subscribeServerSlow, isServerSlow, () => false);
  const sync = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, () => '');
  const user = useUser();
  const waiting = entriesOf(useOutbox(), user?.id ? String(user.id) : null).length;
  const waitingText = waiting === 1 ? 'שינוי אחד שמור בטלפון' : `${waiting} שינויים שמורים בטלפון`;

  if (!online) {
    return (
      <p className="offline-banner" role="status">
        📡 אין חיבור לאינטרנט. מוצג המידע האחרון שנשמר. סימונים בצ׳ק ליסטים ובמשימות נשמרים בטלפון ויישלחו כשהחיבור יחזור;
        אישורי הגעה ותגובות יתאפשרו רק עם חיבור.
        {waiting > 0 && <> ({waitingText} ומחכים לשליחה.)</>}
      </p>
    );
  }
  if (sync === 'dropped') {
    return (
      <p className="offline-banner" role="status">
        ⚠️ חלק מהשינויים שנשמרו בטלפון לא נשלחו, כי בינתיים מישהו מחק את הפריט או שהשרת לא קיבל אותם. כדאי לבדוק את הרשימה.{' '}
        <button type="button" className="link-button" onClick={clearSyncProblem}>הבנתי</button>
      </p>
    );
  }
  if (waiting > 0) {
    return (
      <p className="offline-banner" role="status">
        🕓 {waitingText} ומחכים לשליחה.{sync === 'syncing' ? ' שולח עכשיו…' : ' הם יישלחו לבד ברגע שהחיבור לשרת יעבוד.'}
      </p>
    );
  }
  if (slow) {
    return (
      <p className="offline-banner" role="status">
        ⏳ השרת מתעורר… אחרי הפסקה זה לוקח עד דקה, ומשם הכול חוזר למהירות הרגילה.
      </p>
    );
  }
  return null;
};

export default OfflineBanner;
