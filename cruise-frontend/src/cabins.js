// פרטי סוגי החדרים של הקבוצה ב-Odyssey of the Seas.
// המידע על סוג החדר נלקח מאתרי מפות הסיפונים (iCruise, CruiseMapper);
// הגודל הוא ממוצע לקטגוריה ולא מדידה של החדר הספציפי.
// אילו חדרים יש לקבוצה, מה הסוג של כל אחד ומי גר בו נשמרים רק בשרת (המאגר ציבורי), ומגיעים עם פרטי המשתמש
// (cabinNumber, cabinGuests, cabins, cabinTypes). חדר בלי סוג ידוע מוצג עם המספר והשותפים בלבד

const INTERIOR = {
  category: '4V',
  type: 'חדר פנימי',
  typeEn: 'Interior Stateroom',
  size: '15.4 מ״ר (166 sq ft)',
  balcony: null,
  maxGuests: 4,
  beds: 'שתי מיטות יחיד שמתחברות למיטה זוגית (Royal King)',
  amenities: ['פינת ישיבה', 'חדר רחצה פרטי עם מקלחת', 'פינת איפור ושולחן', 'מייבש שיער', 'טלוויזיה', 'טלפון', 'כספת'],
  note: 'חדר ללא חלון, שקט וחשוך במיוחד. מושלם לשינה טובה אחרי יום ארוך בחוף.',
};

const BALCONY = {
  category: '1D',
  type: 'חדר עם מרפסת',
  typeEn: 'Ocean View Balcony',
  size: '18.4 מ״ר (198 sq ft)',
  balcony: '5.1 מ״ר (55 sq ft)',
  maxGuests: 3,
  beds: 'שתי מיטות יחיד שמתחברות למיטה זוגית (Royal King)',
  amenities: ['מרפסת פרטית עם נוף לים', 'פינת ישיבה עם ספה', 'חדר רחצה פרטי עם מקלחת', 'פינת איפור ושולחן', 'מייבש שיער', 'טלוויזיה', 'טלפון', 'כספת'],
  note: 'מרפסת פרטית לקפה של בוקר מול הים ולכניסה לנמלים.',
};

// לפי הערך type של החדר במסד (models/Cabin.js)
export const CABIN_TYPES = {
  interior: INTERIOR,
  balcony: BALCONY,
};

// הסיפון לפי מספר החדר: כל הספרות חוץ משלוש האחרונות (12345 → 12)
export const deckOf = (number) => (number.length > 3 ? number.slice(0, -3) : '');

// פרטי סוג החדר לפי המספר, מהסוגים שהשרת שלח עם פרטי המשתמש. null אם הסוג לא ידוע
export const cabinType = (user, number) => CABIN_TYPES[user?.cabinTypes?.[number]] || null;

// מספרי החדרים של הקבוצה (אלה שיש להם סוג במסד)
export const groupCabinNumbers = (user) => Object.keys(user?.cabinTypes || {}).sort();

// החדר של המשתמש המחובר, עם השמות של מי שגר בו. null אם עוד לא שויך לחדר
export const findCabin = (user) => {
  const number = user?.cabinNumber;
  if (!number || !/^\d+$/.test(number)) return null;
  const details = cabinType(user, number);
  return { number, guests: user.cabinGuests || [], known: Boolean(details), ...details };
};
