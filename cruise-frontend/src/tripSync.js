import api from './api';
import { getToken, subscribeSession } from './session';
import { TRIP_KEY, isUsableTrip, sameTrip } from './tripSource';
import { trip as shownTrip } from './tripSchedule';
import { currentTripId, scopedKey, writeSelection } from './tripSelection';

// מביא את הטיול מהשרת ושומר אותו במכשיר. האתר משתמש בו מהפתיחה הבאה (tripSchedule.js),
// ולא מחליף את הימים באמצע שימוש. נקרא בטעינת האתר ואחרי התחברות. בלי חיבור פשוט לא קורה כלום.
// לכל טיול עותק משלו (tripSelection.js)
export const saveTrip = (trip, key = scopedKey(TRIP_KEY)) => {
  try {
    localStorage.setItem(key, JSON.stringify(trip));
  } catch {
    // בלי אחסון האתר ממשיך עם העותק שלו
  }
};

const saved = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
};

// מה לעשות עם הטיול שהגיע מהשרת. בלי בחירה במכשיר השרת מחזיר את טיול ברירת המחדל: אם זה לא
// הטיול הראשי (למשל משתמש שנרשם עם קוד של טיול אחר), הטיול נשמר כבחירה קבועה (pin), כדי שהנתונים
// שלו במכשיר לא יתערבבו עם ההפלגה. reload: האתר מציג עכשיו ימים של טיול אחר לגמרי (פתיחה ראשונה
// של טיול שאינו ההפלגה), ואז פותחים מחדש במקום לחכות לפתיחה הבאה
// hasCopy(id): האם כבר יש במכשיר עותק של הטיול הזה
export const planSync = ({ trip, selected, hasCopy, shown }) => {
  if (!isUsableTrip(trip)) return { save: false };
  if (selected && String(trip.id) !== String(selected)) return { save: false };
  const pin = !selected && trip.primary === false && trip.id ? String(trip.id) : null;
  const own = selected || pin;
  return { save: true, pin, reload: Boolean(own) && !hasCopy(own) && !sameTrip(trip, shown) };
};

let running = null;
export const syncTrip = () => {
  if (!getToken() || running) return running;
  running = api.get('/trip')
    .then(({ data }) => {
      const trip = data?.trip;
      const selected = currentTripId();
      const hasCopy = (id) => Boolean(saved(scopedKey(TRIP_KEY, id)));
      const plan = planSync({ trip, selected, hasCopy, shown: shownTrip });
      if (!plan.save) return false;
      if (plan.pin) writeSelection(plan.pin);
      const key = scopedKey(TRIP_KEY, plan.pin || selected);
      const prev = saved(key);
      if (!(sameTrip(prev, trip) && prev.version === trip.version)) saveTrip(trip, key);
      if (plan.reload) window.location.reload();
      // האם בפתיחה הבאה יוצג משהו אחר ממה שמוצג עכשיו
      return !sameTrip(trip, shownTrip);
    })
    .catch(() => false)
    .finally(() => { running = null; });
  return running;
};

export const startTripSync = () => {
  syncTrip();
  // אחרי התחברות (או התחברות של משתמש אחר)
  let token = getToken();
  subscribeSession(() => {
    if (getToken() && getToken() !== token) syncTrip();
    token = getToken();
  });
};
