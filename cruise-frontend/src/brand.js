import { features, firstDay, trip } from './tripSchedule';
import { monthLabel } from './tripFeatures';

// השם של הטיול כפי שמופיע באתר (בסרגל, בכותרת הלשונית ובדפי ההתחברות).
// בהפלגה שלנו "ההפלגה שלנו", ובכל טיול אחר השם שנתנו לו בדף "טיולים", עם החודש של היום הראשון.
// (שם האונייה, Odyssey of the Seas, ומועדי ההפלגה מופיעים בדפים עצמם)
export const TRIP_NAME = features.main ? 'ההפלגה שלנו' : trip.name || 'הטיול שלנו';
export const TRIP_DATE = features.main ? 'אוגוסט 2027' : monthLabel(firstDay.date);
