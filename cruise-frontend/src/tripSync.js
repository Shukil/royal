import api from './api';
import { getToken, subscribeSession } from './session';
import { TRIP_KEY, isUsableTrip, sameTrip } from './tripSource';
import { trip as shownTrip } from './tripSchedule';

// מביא את הטיול מהשרת ושומר אותו במכשיר. האתר משתמש בו מהפתיחה הבאה (tripSchedule.js),
// ולא מחליף את הימים באמצע שימוש. נקרא בטעינת האתר ואחרי התחברות. בלי חיבור פשוט לא קורה כלום
const save = (trip) => {
  try {
    localStorage.setItem(TRIP_KEY, JSON.stringify(trip));
  } catch {
    // בלי אחסון האתר ממשיך עם העותק שלו
  }
};

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(TRIP_KEY) || 'null');
  } catch {
    return null;
  }
};

let running = null;
export const syncTrip = () => {
  if (!getToken() || running) return running;
  running = api.get('/trip')
    .then(({ data }) => {
      const trip = data?.trip;
      if (!isUsableTrip(trip)) return false;
      const prev = saved();
      if (!(sameTrip(prev, trip) && prev.version === trip.version)) save(trip);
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
