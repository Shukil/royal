import api from './api';
import { TRIP_KEY, isUsableTrip } from './tripSource';
import { TRIP_PARAM, scopedKey, selectionFor, writeSelection } from './tripSelection';
import { saveTrip } from './tripSync';

// מעבר לטיול אחר (מהתפריט או מדף "הטיולים שלי"). קודם מביאים את ימי הטיול החדש ושומרים אותם
// במכשיר, ורק אז שומרים את הבחירה ופותחים את האתר מחדש, כדי שכל הדפים יציגו מיד את הטיול החדש.
// בלי אינטרנט אפשר לעבור רק לטיול שכבר נשמר במכשיר. summary: טיול מ-user.trips או מ-/trips.
// to: לאיזה דף לעבור (ברירת מחדל: דף הבית)
export const switchTrip = async (summary, { to = '/' } = {}) => {
  const selection = selectionFor(summary);
  const key = scopedKey(TRIP_KEY, selection);
  try {
    const { data } = await api.get('/trip', { params: { [TRIP_PARAM]: String(summary.id) } });
    if (isUsableTrip(data?.trip)) saveTrip(data.trip, key);
  } catch (err) {
    let haveCopy = false;
    try {
      haveCopy = Boolean(localStorage.getItem(key));
    } catch {
      // בלי אחסון אין עותק
    }
    if (err?.response || !haveCopy) throw err;
  }
  writeSelection(selection);
  window.location.assign(to);
};
