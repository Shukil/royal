import { QUESTIONS, tripPhase } from './tripHelper';
import { tripDays } from './tripDays';
import { features } from './tripSchedule';

// הצ׳אט של "שאלות מהירות": מבין שאלה שכתבו בחופשיות ומתאים אותה לאחת מהשאלות ב-tripHelper.js.
// בלי בינה מלאכותית ובלי שרת: הכול כאן, בטלפון, לפי מילים. מה שהוא יודע לעשות:
// - מילים נרדפות, סלנג, מילים באנגלית ותעתיק ("פורט", "וויפיי") לכל שאלה
// - סלחנות: בלי ניקוד ופיסוק, כתיב מלא או חסר, אותיות שימוש בהתחלה (ו, ה, ב, ל, מ, ש, כ),
//   מילה שמתחילה במילת המפתח, ושגיאת הקלדה אחת במילים ארוכות
// - יום: "היום", "מחר", "מחרתיים", "ביום שלישי", "17.8", "בסנטוריני", "ביוון", "ביום בים", "בנמל הבא"
// - המשך שיחה: "ומחר?" או "ובמיקונוס?" אחרי שאלה, ו"ואיך מגיעים לעיר?" שומר על היום שעליו דיברו
// - שיחת חולין: שלום, תודה, מה נשמע, מי אתה, אתה בוט?, עזרה, ביי
//
// לכל שאלה: strong (מזהה את השאלה, 3 נקודות), weak (נקודה אחת),
// general (כמו strong, אבל לא כששאלו על "היום" או "מחר", ואז עדיף סיכום היום), ו-not (מבטל את השאלה).
// ביטוי של כמה מילים נספר רק כשהמילים מופיעות ברצף.
export const KEYWORDS = {
  today: {
    strong: [
      'מה היום', 'איפה אנחנו', 'מה קורה', 'מה יש', 'מה עושים היום', 'איזה יום', 'איפה נהיה', 'לאן מגיעים',
      'לאן מפליגים', 'איפה הספינה', 'מה המצב היום', 'מה על הפרק', 'סיכום היום', 'מה מחכה', 'מה הולך',
      'whats today', 'where are we', 'what is today', 'whats on', 'מה הסיפור', 'אנחנו כבר', 'כבר בנמל', 'הגענו', 'הגענו כבר',
    ],
    weak: ['מה המצב'],
  },
  tomorrow: { strong: ['למחרת', 'היום הבא', 'יום הבא', 'מה מחר', 'next day'] },
  countdown: {
    strong: [
      'כמה זמן לטיול', 'כמה ימים', 'עוד כמה', 'ספירה לאחור', 'מתי מתחיל', 'מתי הטיול', 'מתי יוצאים לטיול', 'זה מתחיל', 'מתחיל כבר', 'כמה נשאר',
      'איזה יום בטיול', 'מתי נוסעים', 'כמה עוד', 'כמה זמן נשאר', 'כמה ימים נשארו', 'countdown',
      'how many days', 'how long until', 'days left', 'מתי מתחילה ההפלגה',
    ],
    weak: ['כמה זמן', 'טיול', 'נשאר'],
  },
  shipClock: {
    strong: [
      'מה השעה', 'כמה השעה', 'שעון הספינה', 'שעה בספינה', 'שעה בישראל', 'שעה בארץ', 'השעה עכשיו', 'שעה עכשיו',
      'איזו שעה עכשיו', 'איזה שעה עכשיו', 'שעה מקומית', 'מה השעה בבית', 'שעון בטלפון', 'השעה בטלפון', 'השעון נכון', 'שעה נכונה', 'שעון בספינה', 'מהטלפון', 'what time', 'time now', 'ship time', 'clock',
    ],
    weak: ['שעה', 'שעון', 'בארץ', 'בישראל'],
  },
  clockChanges: {
    strong: [
      'מזיזים', 'להזיז', 'הזזת', 'מזיזים את השעון', 'שינוי שעון', 'משנים את השעון', 'משנים שעון', 'מחליפים שעה', 'לשנות השעון', 'לשנות שעון', 'משנים השעון', 'מחזירים', 'עוברים לשעון', 'השעון אחורה', 'שעון אחורה',
      'שעון קדימה', 'מקדמים', 'הפרש שעות',
      'הבדל שעות', 'הפרש', 'אזור זמן', 'אזורי זמן', 'ג׳טלג', 'jetlag', 'jet lag', 'time zone', 'timezone', 'שעה קדימה',
      'שעה אחורה', 'מקדימים את השעון',
    ],
  },
  weather: {
    strong: [
      'מזג', 'מזג אוויר', 'מזג האוויר', 'גשם', 'יורד גשם', 'טמפרטורה', 'מעלות', 'חם', 'קר', 'קריר', 'רוח', 'רוחות',
      'שקיעה', 'שמש', 'מעיל', 'סוודר', 'ז׳קט', 'מטריה', 'לחות', 'גלים', 'ים סוער', 'כמה חם', 'כמה קר', 'מה ללבוש', 'ללבוש',
      'בגדים', 'מעונן', 'עננים', 'תחזית', 'weather', 'rain', 'temperature', 'hot', 'cold', 'forecast', 'sunset',
    ],
    weak: ['חום'],
  },
  holidays: {
    strong: ['חגים', 'חג לאומי', 'יום חג', 'ימי חג', 'יש חג', 'holiday', 'holidays', 'ferragosto', 'פרגוסטו'],
  },
  boardBy: {
    strong: [
      'לחזור', 'חוזרים', 'מתי חוזרים', 'חוזרים לספינה', 'עולים לספינה', 'לעלות לספינה', 'all aboard', 'אול אבורד',
      'אולאבורד', 'מפליגים', 'מתי מפליגים', 'הפלגה', 'יוצאת הספינה', 'הספינה יוצאת', 'הספינה עוזבת', 'שעת חזרה',
      'צ׳ק אין', 'check in', 'back on board', 'back to the ship', 'boarding', 'עד איזו שעה', 'עד איזה שעה', 'כמה זמן בחוף',
      'כמה זמן בנמל', 'כמה זמן יש לנו', 'עד מתי', 'דדליין', 'מהחוף', 'לחזור מהחוף', 'לחזור מהעיר', 'board', 'להיות על הספינה', 'להיות בספינה', 'כמה מאוחר', 'הכי מאוחר',
      'ship leaves', 'leaves', 'depart', 'departure', 'sail', 'sails', 'be back', 'get back',
    ],
    weak: ['ספינה', 'אוניה', 'שיפ', 'ship', 'חזרה'],
    not: ['בלעדינו', 'הביתה', 'לארצ', 'לישראל', 'home', 'שעונ'],
  },
  meeting: {
    strong: [
      'נקודת מפגש', 'מפגש', 'נפגשים', 'להיפגש', 'איפה נפגשים', 'נקודת איסוף', 'מתאספים', 'להתאסף', 'נקודת כינוס',
      'מתכנסים', 'איפה מחכים', 'meeting point', 'meet', 'meeting',
    ],
  },
  aboard: {
    strong: [
      'מי חזר', 'מי בספינה', 'מי על הספינה', 'מי עלה', 'מי כבר', 'מי חסר', 'מי עוד לא', 'חזרו', 'סימון', 'כולם בספינה',
      'כולם חזרו', 'כבר בספינה', 'מי מהמשפחה', 'כולם פה', 'כולם עלו', 'בחוץ', 'עוד בחוץ', 'מהמשפחה', 'כבר עלה', 'כבר עלתה', 'כבר עלו', 'עלתה', 'מי עוד בחוף', 'מי נשאר בחוף', 'who is back', 'everyone back',
    ],
  },
  getOff: {
    strong: [
      'איך יוצאים', 'איך יורדים', 'איך מגיעים לעיר', 'לעיר', 'למרכז', 'מהנמל', 'נמל', 'פורט', 'port', 'תחבורה', 'אוטובוס',
      'מונית', 'מוניות', 'טקסי', 'taxi', 'רכבל', 'סירות', 'סירה', 'טנדר', 'tender', 'שאטל', 'shuttle', 'הסעה', 'מעבורת',
      'רכבת', 'הולכים ברגל', 'ללכת ברגל', 'כמה רחוק', 'מרחק', 'bus', 'transport', 'איך זזים', 'איך מתניידים', 'לרדת לעיר', 'get to', 'town', 'downtown', 'city center',
    ],
    weak: ['איך מגיעים', 'how to get'],
  },
  sights: {
    strong: [
      'מה כדאי', 'מה לראות', 'מה יש לראות', 'מה רואים', 'רואים', 'אטרקציות', 'אטרקציה', 'מסלול', 'מסלולים', 'איפה לטייל', 'מקום לטייל', 'טיול בעיר', 'סיור', 'המלצות',
      'המלצה', 'ממליץ', 'אתרים', 'מקומות', 'חוף', 'חופים', 'לשחות', 'רחצה', 'שווה לראות', 'חובה לראות', 'כדאי לראות', 'שווה לעשות', 'הכי שווה', 'כדאי לעשות', 'אסור לפספס',
      'לא לפספס', 'כדאי לנסוע', 'שווה לנסוע', 'כדאי ללכת', 'שווה ללכת', 'מה מומלץ', 'מומלץ', 'נוף',
      'תצפית', 'מוזיאון', 'עתיקות', 'שופינג', 'קניות', 'things to do', 'what to see', 'sightseeing', 'beach', 'tour', 'must see',
    ],
    general: ['מה עושים', 'מה לעשות', 'what to do', 'should we do', 'what should we'],
    weak: ['כדאי', 'שווה', 'לטייל'],
    not: ['אמ', 'חירומ', 'מקרה', 'if'],
  },
  money: {
    strong: [
      'מטבע', 'מטבעות', 'כסף', 'אירו', 'יורו', 'לירה', 'לירות', 'מזומן', 'מזומנים', 'כספומט', 'אשראי', 'כרטיס אשראי', 'דולר',
      'דולרים', 'שקלים', 'להחליף כסף', 'המרה', 'עמלה', 'טיפ', 'טיפים', 'תשר', 'יקר', 'זול', 'euro', 'cash',
      'money', 'atm', 'currency', 'tip', 'tips',
    ],
    weak: ['לשלם', 'תשלום', 'משלמים', 'כרטיס', 'כמה עולה', 'מחיר'],
  },
  phrases: {
    strong: [
      'איך אומרים', 'איך מבקשים', 'שפה', 'שפות', 'מילים', 'משפטים', 'לדבר', 'מדברים', 'אנגלית', 'לתרגם',
      'תרגום', 'ביטויים', 'language', 'phrases', 'translate', 'how to say', 'how do you say', 'speak',
    ],
    weak: ['יוונית', 'איטלקית', 'טורקית', 'greek', 'italian', 'turkish', 'מה זה'],
  },
  nextEvent: {
    strong: [
      'מה הבא', 'אירוע הבא', 'האירוע הבא', 'הבא בלו״ז', 'מה אחר כך', 'אחר כך', 'אח״כ', 'מה עכשיו', 'מתי האירוע', 'מה בהמשך',
      'מה הלאה', 'מה הדבר הבא', 'מה עוד היום', 'מה מתחיל', 'מתחיל עכשיו', 'הקרוב', 'הכי קרוב', 'האירוע הקרוב', 'ארוחה', 'ארוחת', 'ארוחת ערב',
      'ארוחת בוקר', 'ארוחת צהריים', 'dinner', 'lunch', 'breakfast', 'next event', 'whats next', 'what is next', 'up next',
    ],
    weak: ['הבא', 'הבאה', 'בקרוב', 'next'],
  },
  myDay: {
    strong: [
      'לו״ז', 'לוח זמנים', 'אירועים', 'אירוע', 'יומן', 'מה יש לי', 'מה בלו״ז', 'לוזים', 'מה ביומן', 'שיבוצים', 'יש לי משהו', 'רשום לי', 'מה רשום', 'רשומ',
      'schedule', 'agenda', 'calendar', 'events', 'סקדול',
    ],
  },
  plan: {
    strong: [
      'תוכנית', 'תכנון', 'מתוכנן', 'מה התוכנית', 'מה מתוכנן', 'תוכנית הטיול', 'תוכנית יומית', 'מה תכננו', 'מה תיכננו',
      'תכננו', 'plan', 'planning', 'the plan',
    ],
  },
  tasks: {
    strong: [
      'משימות', 'משימה', 'מטלות', 'מטלה', 'מה עליי', 'מה צריך לעשות', 'צריך לעשות', 'להספיק', 'תזכורת', 'תזכורות',
      'מה נשאר לעשות', 'מה פתוח', 'מה עלי', 'דברים לעשות', 'to do', 'todo', 'tasks', 'לסגור', 'לא סגרנו', 'סגרנו',
    ],
    not: ['חדר', 'החדר', 'בחדר', 'room'],
  },
  packing: {
    strong: [
      'צ׳ק ליסט', 'צ׳קליסט', 'רשימה', 'רשימת ציוד', 'לארוז', 'אריזה', 'אורזים', 'מזוודה', 'מזוודות', 'ציוד', 'מה חסר',
      'שכחתי משהו', 'שכחתי לארוז', 'מה לארוז', 'לא לשכוח', 'להכניס', 'לדחוס', 'ארזנו', 'ארזתי', 'ארוז',
      'checklist', 'packing', 'pack', 'luggage', 'suitcase',
    ],
    weak: ['חסר', 'שכחתי'],
  },
  cabinTasks: {
    strong: [
      'ליסט', 'ליסט החדר', 'צ׳קליסט החדר', 'צ׳ק ליסט חדר', 'צ׳ק ליסט החדר', 'משימות החדר', 'משימות בחדר', 'רשימת החדר',
      'משימות הקבינה', 'מה פתוח בחדר', 'לעשות בחדר', 'רשימה החדר', 'פתוח בחדר', 'לסדר', 'לסדר בחדר', 'נשאר בחדר', 'cabin tasks', 'room checklist',
    ],
  },
  flight: {
    strong: [
      'טיסה', 'טיסות', 'טסים', 'לטוס', 'המראה', 'ממריאים', 'נחיתה', 'נוחתים', 'מטוס', 'אל על', 'שדה תעופה',
      'נמל תעופה', 'שדה', 'טרמינל', 'נתב״ג', 'פיומיצ׳ינו', 'פלייט', 'flight', 'plane', 'airport', 'fly', 'הביתה', 'חוזרים הביתה', 'חוזרים לארץ', 'חזרה לארץ',
      'חוזרים לישראל', 'home', 'fly home',
    ],
  },
  cabin: {
    strong: [
      'חדר', 'החדר שלי', 'מספר חדר', 'איפה החדר', 'קבינה', 'קאבין', 'תא', 'סיפון', 'cabin', 'room', 'deck', 'stateroom',
      'איפה ישנים', 'עם מי בחדר', 'איזה חדר',
    ],
    not: ['צק', 'ליסט', 'משימות', 'משימה', 'פתוח', 'לסדר'],
  },
  familyPhones: {
    strong: [
      'טלפונים', 'מספרי טלפון', 'אנשי קשר', 'איש קשר', 'פלאפונים', 'ניידים', 'טלפון המשפחה', 'טלפונים המשפחה',
      'מספרים המשפחה', 'phone numbers', 'contacts', 'contact list',
    ],
    weak: ['נייד', 'פלאפון'],
    not: ['חירומ', 'משטרה', 'משטרת', 'שגרירות', 'קונסוליה', 'אמבולנס', 'ספינה', 'אוניה', 'ביטוח', 'נגנב', 'ship', 'emergency', 'police', 'embassy'],
  },
  sos: {
    strong: [
      'חירום', 'מקרה חירום', 'מספרי חירום', 'מספר חירום', 'משטרה', 'שוטר', 'אמבולנס', '112', 'הצילו', 'כיבוי אש', 'מכבי אש',
      'שריפה', 'sos', 'שגרירות', 'קונסוליה', 'נציגות', 'משרד החוץ', 'סכנה', 'מסוכן', 'פיגוע', 'רעידת אדמה', 'תקיפה',
      'emergency', 'police', 'embassy', 'ambulance', 'help me', 'למי מתקשרים', 'למי להתקשר',
    ],
    weak: ['עזרה', 'טלפון', 'מספר', 'help', 'בעיה'],
  },
  muster: {
    strong: [
      'תחנת התכנסות', 'תחנת ההתכנסות', 'תחנת כינוס', 'תחנת הכינוס', 'מאסטר', 'muster', 'muster station', 'assembly station',
      'תרגיל בטיחות', 'תרגיל הבטיחות', 'אסמבלי', 'חגורת הצלה', 'חגורות הצלה', 'אפוד הצלה', 'life jacket', 'lifejacket',
      'שבע צפירות', 'צפירות',
    ],
    weak: ['התכנסות', 'תרגיל'],
  },
  missedShip: {
    strong: [
      'פספסנו', 'פספס', 'פספוס', 'מאחרים', 'מאחר', 'מאחרת', 'איחור', 'איחרנו', 'נאחר', 'לא נספיק', 'נספיק', 'לא מספיקים',
      'הספינה הפליגה', 'הספינה עזבה', 'בלעדינו', 'בלי אותנו', 'יוצאת בלעדינו', 'נשארנו', 'סוכן הנמל', 'מתעכבים', 'נתקע', 'נתקענו', 'תקועים', 'תקוע', 'תקועה', 'לא נגיע', 'נגיע בזמן',
      'פקק', 'late', 'missed the ship', 'miss the ship', 'missed',
    ],
    not: ['אסור', 'שווה', 'כדאי'],
  },
  lost: {
    strong: [
      'לאיבוד', 'הלך לאיבוד', 'הלכה לאיבוד', 'איבוד', 'נעלם', 'נעלמה', 'נעלמו', 'לא עונה', 'לא עונים', 'לא מוצא', 'לא מוצאת',
      'לא מוצאים', 'התפצלנו', 'נפרדנו', 'התפזרנו', 'אבוד', 'אבודה', 'אין קשר', 'לא משיג', 'לא משיגים',
      'lost', 'missing', 'cant find', 'לא חזר', 'לא חזרה', 'לא חזרו', 'לא פה', 'לא כאן',
    ],
    not: ['מי', 'passport', 'דרכונ', 'ארנק', 'wallet', 'phone'],
    weak: ['ילד', 'ילדה', 'ילדים', 'סבא', 'סבתא', 'איבדנו', 'איבדתי'],
  },
  passport: {
    strong: [
      'דרכון', 'דרכונים', 'passport', 'נגנב', 'נגנבה', 'גנבו', 'גניבה', 'כייס', 'כייסים', 'ארנק', 'תעודה',
      'תעודת זהות', 'מסמכים', 'כייסו', 'stolen', 'wallet', 'pickpocket',
    ],
  },
  medical: {
    strong: [
      'רופא', 'רופאה', 'רפואי', 'רפואה', 'חולה', 'חולים', 'כאב', 'כואב', 'כואבת', 'תרופה', 'תרופות', 'בית חולים', 'מרפאה',
      'פציעה', 'נפצע', 'נפצעה', 'נפל', 'נפלה', 'ביטוח', 'ביטוח נסיעות', 'מחלה', 'חום גבוה', 'יש חום', 'עם חום', 'לי חום', 'צמרמורת', 'החליק', 'החליקה', 'נפגע', 'נפגעה', 'נחבל',
      'פלסטר', 'תחבושת', 'עזרה ראשונה', 'אקמול', 'נורופן', 'הקאות', 'מקיא', 'בחילה',
      'מחלת ים', 'אלרגיה', 'עקיצה', 'נעקץ', 'נעקצה', 'דבורה', 'יתוש', 'מדוזה', 'כוויה', 'מכת שמש', 'שלשול', 'פצע', 'דימום', 'בית מרקחת', 'doctor', 'sick',
      'hospital', 'medicine', 'pharmacy', 'injured', 'seasick', 'nurse',
    ],
  },
  callShip: {
    strong: [
      'להתקשר לספינה', 'טלפון לספינה', 'מהבית', 'מהארץ', 'מישראל', 'להשיג אותנו', 'וויפי', 'וייפיי', 'וויפיי', 'ווייפיי',
      'wifi', 'wi fi', 'אינטרנט', 'קליטה', 'רומינג', 'סלולר', 'חבילת גלישה', 'גלישה', 'esim', 'internet', 'roaming',
      'לדבר עם הבית', 'call the ship', 'יתקשר', 'יתקשרו', 'להתקשר אלינו',
    ],
    weak: ['להתקשר', 'call'],
  },
  beforeAshore: {
    strong: [
      'לפני שיורדים', 'מה לקחת', 'מה להביא', 'לקחת לחוף', 'יורדים לחוף', 'לרדת מהספינה', 'ירידה', 'ירידה לחוף', 'seapass',
      'sea pass', 'סי פס', 'סיפס', 'יורדים', 'מה לקחת איתנו', 'מה צריך לקחת', 'מה לשים בתיק', 'going ashore',
      'what to bring', 'what to take', 'לחוף', 'כרטיס הספינה', 'הכרטיס הספינה',
    ],
    weak: ['לקחת', 'להביא', 'תיק'],
  },
};

// ===== טקסט =====

const FINALS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const PREFIXES = 'ובהלמשכ';

// טקסט אחיד להשוואה: אותיות קטנות, בלי ניקוד, בלי גרשיים ופיסוק, בלי אותיות סופיות
export const normalize = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')
    .replace(/['"`׳״’‘“”]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// כתיב חסר: בלי ו ו-י באמצע מילה, כך ש"תוכנית" ו"תכנית" נראות אותו דבר
const skeleton = (word) => (word.length > 2 ? word[0] + word.slice(1).replace(/[וי]/g, '') : word);

// המילה, ובלי אותיות שימוש בהתחלה ("בצ׳ק" → "צק", "והדרכון" → "דרכונ")
const variants = (word) => {
  const out = [word];
  let w = word;
  for (let i = 0; i < 2 && w.length > 2 && PREFIXES.includes(w[0]); i += 1) {
    w = w.slice(1);
    out.push(w);
  }
  return out;
};

const distance = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
};

// כל מילות המפתח. מילה שהיא בעצמה מילת מפתח ("שפה") היא לא שגיאת הקלדה של אחרת ("שעה")
let known = null;
const KNOWN = () => {
  known ??= new Set(Object.values(KEYWORDS).flatMap((k) => [...(k.strong || []), ...(k.weak || []), ...(k.general || [])])
    .concat(Object.values(TALK).flat(), POLITE, HELLO)
    .flatMap((p) => normalize(p).split(' ')));
  return known;
};

// מילים נפוצות שאינן שגיאת הקלדה של מילת מפתח ("איזו" היא לא "אירו")
const COMMON = new Set(['מה', 'יש', 'אמ', 'לא', 'זה', 'מי', 'לי', 'כל', 'גמ', 'רק', 'איזו', 'איזה', 'אילו', 'איפה', 'מתי', 'כמה', 'אנחנו', 'אתמ', 'שלי', 'שלנו', 'שלכמ', 'עוד', 'כבר',
  'אפשר', 'צריכ', 'צריכה', 'צריכימ', 'רוצה', 'רוצימ', 'יודע', 'יודעת', 'היא', 'הוא', 'המ', 'אני', 'אותי', 'אותנו', 'לנו', 'לכמ',
  'זאת', 'הזה', 'הזאת', 'איכ', 'למה', 'מישהו', 'משהו', 'עכשיו', 'יהיה', 'תהיה', 'היה', 'קצת', 'הרבה', 'מאוד', 'what', 'when',
  'where', 'which', 'with', 'have', 'there', 'this', 'that']);

// כמה טוב מילה מהטקסט מתאימה למילת מפתח: 1 מלא, 0.6 שגיאת הקלדה, 0 לא
const wordScore = (word, key) => {
  if (word === '_') return 0;
  let best = 0;
  const common = variants(word).some((v) => COMMON.has(v));
  const known = variants(word).some((v) => KNOWN().has(v));
  for (const v of variants(word)) {
    if (v === key || (v.length > 3 && key.length > 3 && skeleton(v) === skeleton(key))) return 1;
    if (common) continue;
    if (key.length >= 3 && v.startsWith(key) && v.length - key.length <= 3) return 1;
    if (key.length >= 4 && v.length >= 4 && !known && distance(v, key) <= 1) best = 0.6;
  }
  return best;
};
// התאמה מדויקת בלבד (עם אותיות שימוש), למילים קצרות כמו "מחר"
const sameWord = (word, key) => variants(word).includes(key);

// ביטוי מתאים כשכל המילים שלו מופיעות ברצף בטקסט. מחזיר את הציון של הרצף הכי טוב:
// כל מילה שווה weight, ומילה נפוצה ("מה", "איפה", "יש") שווה רק נקודה, כדי ש"איפה אנחנו נפגשים"
// יילך לפי "נפגשים" ולא לפי "איפה אנחנו"
const phraseScore = (words, phrase, weight = 1) => {
  const keys = normalize(phrase).split(' ');
  let best = 0;
  for (let start = 0; start + keys.length <= words.length; start += 1) {
    let total = 0;
    for (let k = 0; k < keys.length; k += 1) {
      const s = wordScore(words[start + k], keys[k]);
      if (!s) {
        total = 0;
        break;
      }
      total += s * (COMMON.has(keys[k]) ? 1 : weight);
    }
    best = Math.max(best, total);
  }
  return best;
};

const scoreOf = (words, { strong = [], weak = [], general = [], not = [] }, relative, bonus = 0) => {
  if (not.some((w) => words.some((x) => sameWord(x, normalize(w))))) return 0;
  return bonus + strong.reduce((sum, p) => sum + phraseScore(words, p, 3), 0)
    + (relative ? 0 : general.reduce((sum, p) => sum + phraseScore(words, p, 3), 0))
    + weak.reduce((sum, p) => sum + phraseScore(words, p), 0);
};

const has = (words, phrase) => phraseScore(words, phrase) >= normalize(phrase).split(' ').length;

// "מה עושים אם…", "מה קורה אם…": שאלה על מקרה, אז שאלות החירום מקבלות עדיפות
const WHAT_IF = ['מה עושים אם', 'מה קורה אם', 'מה אם', 'what if', 'what happens if'];
const EMERGENCY = new Set(['sos', 'missedShip', 'lost', 'passport', 'medical']);
const isWhatIf = (words) => WHAT_IF.some((p) => has(words, p));
// מילים שלא משנות את השאלה, ומורידים אותן לפני ההתאמה: "הצ׳ק ליסט של החדר" → "הצ׳ק ליסט החדר"
const FILLER = new Set(['של', 'את', 'אחי', 'נו', 'בדיוק', 'בעצמ', 'רגע']);

// ===== על איזה יום שואלים =====

const RELATIVE = [
  { offset: 0, words: ['היום', 'הערב', 'הבוקר', 'הלילה', 'בערב', 'בבוקר', 'בצהריים', 'today', 'tonight'] },
  { offset: 1, words: ['מחר', 'tomorrow'] },
  { offset: 2, words: ['מחרתיים'] },
].map((r) => ({ ...r, words: r.words.map(normalize) }));
const WEEKDAYS = {
  ראשון: 'sunday', שני: 'monday', שלישי: 'tuesday', רביעי: 'wednesday', חמישי: 'thursday', שישי: 'friday', שבת: 'saturday',
};
const WEEKDAY_KEYS = Object.keys(WEEKDAYS).map((he) => ({ he, key: normalize(he), en: WEEKDAYS[he] }));
// מקומות בטיול, וכל יום שהם מתאימים לו
const PLACES = [
  { keys: ['סנטוריני', 'פירה', 'אויה', 'תירה', 'santorini', 'fira', 'oia'], fits: (d) => d.id === 'santorini' },
  { keys: ['קושאדסי', 'קושדסי', 'קושאדאסי', 'קושדאסי', 'אפסוס', 'אפזוס', 'טורקיה', 'טורקית', 'kusadasi', 'ephesus', 'turkey'], fits: (d) => d.id === 'kusadasi' },
  { keys: ['מיקונוס', 'מיקנוס', 'mykonos'], fits: (d) => d.id === 'mykonos' },
  { keys: ['נאפולי', 'נפולי', 'קאפרי', 'קפרי', 'פומפיי', 'סורנטו', 'אמלפי', 'naples', 'napoli', 'capri', 'pompeii'], fits: (d) => d.id === 'naples' },
  { keys: ['ציוויטווקיה', 'ציויטוקיה', 'civitavecchia'], fits: (d) => d.id === 'embark' || d.id === 'disembark' },
  { keys: ['רומא', 'ותיקן', 'וותיקן', 'קולוסיאום', 'rome', 'roma', 'vatican'], fits: (d) => d.id.startsWith('rome-') },
  { keys: ['יוון', 'יוונית', 'greece'], fits: (d) => d.country === 'gr' },
  { keys: ['איטליה', 'איטלקית', 'italy'], fits: (d) => d.country === 'it' && !d.id.startsWith('rome-') },
].map((p) => ({ ...p, keys: p.keys.map(normalize) }));
// מילות שאלה של מילה אחת ("טורקית"), כדי שלא ייחשבו בטעות לשם של מקום ("טורקיה")
const QUESTION_WORDS = Object.values(KEYWORDS).flatMap((k) => k.strong).map(normalize).filter((k) => !k.includes(' '));
const isQuestionWord = (w) => QUESTION_WORDS.some((k) => k.length >= 4 && wordScore(w, k) === 1);
const SEA_DAY = ['יום בים', 'יום ים', 'ימי ים', 'יום הים', 'sea day', 'at sea'];
const NEXT_PORT = ['הנמל הבא', 'היעד הבא', 'העצירה הבאה', 'next port', 'next stop'];

// התאריך שממנו סופרים: היום בטיול, או לפני הטיול מההתחלה
const refDate = (now) => {
  const trip = tripPhase(now);
  return trip.phase === 'during' ? trip.day.date : '';
};
// היום הראשון שמתאים, מהיום והלאה (ואם כבר עבר, הראשון בטיול). strict: רק אחרי היום
const nextFitting = (now, fits, strict = false) => {
  const from = refDate(now);
  const list = tripDays.filter(fits);
  return list.find((d) => (strict ? d.date > from : d.date >= from)) || (strict ? null : list[0]) || null;
};
const relativeDay = (now, offset) => {
  const trip = tripPhase(now);
  if (trip.phase !== 'during') return null;
  return tripDays[tripDays.findIndex((d) => d.id === trip.day.id) + offset] || null;
};

// התאמה של ביטוי (כמה מילים) ברצף מהמקום i
const phraseAt = (words, i, keys) =>
  i + keys.length <= words.length && keys.every((k, j) => sameWord(words[i + j], k) || (k.length > 3 && wordScore(words[i + j], k) >= 1));

// על איזה יום שואלים: { offset, dayId } ליום יחסי ("מחר"), או { dayId } ליום בטיול.
// מחזיר גם את המילים בלי אלה שנלקחו לזיהוי היום, כדי שלא ייספרו כמילות שאלה
const findDay = (raw, words, now) => {
  const used = new Set();
  const take = (i, n = 1) => {
    for (let k = i; k < i + n; k += 1) used.add(k);
  };
  let found = null;
  const setDay = (day) => {
    if (!found && day) found = { dayId: day.id };
  };

  // תאריך: "17.8", "17/08", "17 באוגוסט"
  const date = raw.match(/(\d{1,2})\s*[./]\s*(\d{1,2})/) || raw.match(/(\d{1,2})\s*ב?\s*(אוגוסט|august|aug)/i);
  if (date && (!/^\d+$/.test(date[2]) || Number(date[2]) === 8)) {
    setDay(tripDays.find((d) => Number(d.date.slice(8)) === Number(date[1])));
  }

  for (const [list, fits, strict] of [[SEA_DAY, (d) => d.sea, false], [NEXT_PORT, (d) => d.boardBy, true]]) {
    for (const phrase of list) {
      const keys = normalize(phrase).split(' ');
      for (let i = 0; i < words.length; i += 1) {
        if (phraseAt(words, i, keys)) {
          take(i, keys.length);
          const d = nextFitting(now, fits, strict);
          if (!found && d) found = { dayId: d.id, sea: Boolean(d.sea) };
        }
      }
    }
  }

  words.forEach((w, i) => {
    if (used.has(i)) return;
    const rel = RELATIVE.find((r) => r.words.some((k) => sameWord(w, k)));
    if (rel && !(i > 0 && words[i - 1] === 'ארוחת')) {
      take(i);
      if (!found) found = { offset: rel.offset, dayId: rel.offset ? relativeDay(now, rel.offset)?.id : undefined };
      return;
    }
    // יום בשבוע: "ביום שלישי", "בשלישי", "שבת", "tuesday" (אבל לא "שני" לבד, שיכול להיות "שני ילדים")
    const weekday = WEEKDAY_KEYS.find(({ key, en }) => w === en || variants(w).includes(key));
    if (weekday) {
      const afterDayWord = i > 0 && sameWord(words[i - 1], 'יומ');
      if (w === weekday.en || afterDayWord || weekday.he === 'שבת' || w !== weekday.key) {
        take(i);
        if (afterDayWord) take(i - 1);
        setDay(nextFitting(now, (d) => d.weekday === weekday.he));
        return;
      }
    }
    const place = PLACES.find((p) => p.keys.some((k) => wordScore(w, k) >= (k.length >= 5 ? 0.6 : 1)));
    if (place) {
      if (!isQuestionWord(w)) take(i);
      setDay(nextFitting(now, place.fits));
    }
  });

  return { day: found, words: words.map((w, i) => (used.has(i) ? '_' : w)) };
};

// ===== שיחת חולין =====

const HELLO = ['שלום', 'היי', 'הי', 'הלו', 'אהלן', 'הוי', 'בוקר טוב', 'ערב טוב', 'צהריים טובים', 'שלום לך', 'hi', 'hello', 'hey', 'shalom'];
const POLITE = ['בבקשה', 'תודה', 'תודה רבה', 'please', 'pls', 'thanks', 'רגע', 'שאלה', 'יש לי שאלה', 'סליחה', 'אפשר לשאול', 'תגיד', 'תגיד לי'];
const TALK = {
  thanks: [
    'תודה', 'תודה רבה', 'תודה לך', 'תודה רבה לך', 'תנקס', 'thanks', 'thank you', 'thx', 'סבבה', 'אחלה', 'מעולה', 'יופי',
    'מגניב', 'אלוף', 'אלופה', 'כל הכבוד', 'מושלם', 'נהדר', 'וואו', 'great', 'cool', 'nice', 'perfect', 'אוקיי', 'אוקי', 'ok',
    'okay', 'הבנתי', 'קיבלתי', 'בסדר', 'טוב', 'אחלה תודה', 'סבבה תודה', 'מעולה תודה', 'תותח', 'גאון', 'אוהב אותך', 'love you',
  ],
  howAreYou: ['מה נשמע', 'מה שלומך', 'מה המצב', 'מה קורה', 'מה העניינים', 'מה איתך', 'מה קורה איתך', 'מה שלומכ היום', 'how are you', 'whats up', 'sup', 'מה נשמע איתך'],
  who: [
    'מי אתה', 'מי את', 'מה אתה', 'מה את', 'מי זה', 'מה זה', 'איך קוראים לך', 'מה השם שלך', 'who are you', 'what are you',
    'מי מדבר', 'עם מי אני מדבר', 'מה זה הצאט הזה', 'מי בנה אותך', 'מי יצר אותך', 'מי עשה אותך',
  ],
  help: [
    'עזרה', 'help', 'מה אתה יודע', 'מה את יודעת', 'מה אפשר לשאול', 'מה אתה יכול', 'מה אתה יודע לעשות', 'מה אפשר לעשות פה',
    'על מה אפשר לשאול', 'איך זה עובד', 'איך משתמשים', 'תפריט', 'menu', 'אפשרויות', 'נושאים', 'מה יש פה', 'מה אפשר',
    'what can you do', 'במה אתה יכול לעזור', 'מה אתה יכול לעשות',
  ],
  bye: ['ביי', 'להתראות', 'יאללה ביי', 'לילה טוב', 'שיהיה ערב טוב', 'שיהיה יום טוב', 'שיהיה לילה טוב', 'יום טוב',
    'המשך יום טוב', 'ערב נעים', 'המשך ערב נעים', 'bye', 'good night', 'goodbye', 'נתראה', 'ביינתיים', 'ciao'],
};
const AI_WORDS = ['תוכנה', 'מחשב', 'אלגוריתמ', 'מכונה', 'ai', 'בוט', 'רובוט', 'בינה מלאכותית', 'gpt', 'chatgpt', 'צטגפט', 'צט גיפיטי', 'צאט גיפיטי', 'bot', 'robot', 'אמיתי', 'בן אדם', 'בנאדם', 'human', 'real'];

// מילים שלא משנות שיחת חולין: "מה אתה בעצם" = "מה אתה"
const TALK_FILLER = new Set(['בעצמ', 'נו', 'אחי', 'רגע', 'בדיוק', 'יא', 'גבר']);
const sameAs = (text, list) => {
  const short = text.split(' ').filter((w) => !TALK_FILLER.has(w)).join(' ');
  return list.some((x) => normalize(x) === text || normalize(x) === short);
};
// מוריד ברכה בהתחלה ו"בבקשה"/"תודה" בסוף: "היי, מתי חוזרים לספינה?" → "מתי חוזרים לספינה"
const stripPolite = (text) => {
  let rest = text;
  let greeted = false;
  let thanked = false;
  const starts = [...HELLO, ...POLITE].map(normalize);
  const ends = [...POLITE, ...TALK.thanks, 'אחי', 'אחותי', 'גבר', 'יא גבר', 'חביבי', 'ענק', 'מלך'].map(normalize);
  let changed = true;
  while (changed) {
    changed = false;
    for (const h of starts) {
      if (rest === h || rest.startsWith(`${h} `)) {
        rest = rest.slice(h.length).trim();
        if (HELLO.map(normalize).includes(h)) greeted = true;
        else thanked = true;
        changed = true;
      }
    }
    for (const p of ends) {
      if (rest.endsWith(` ${p}`)) {
        rest = rest.slice(0, -p.length).trim();
        thanked = true;
        changed = true;
      }
    }
  }
  return { rest, greeted, thanked };
};

const smallTalk = (text) => {
  for (const [kind, list] of Object.entries(TALK)) if (sameAs(text, list)) return kind;
  const words = text.split(' ');
  const asksAboutMe = words.length <= 6 && words.some((w) => ['אתה', 'את', 'זה', 'are', 'you'].includes(w));
  if (asksAboutMe && AI_WORDS.some((a) => has(words, a))) return 'ai';
  if (/^(חח+|ההה+|lol|haha+)$/.test(text)) return 'laugh';
  return null;
};

// ===== ההתאמה =====

// מילים שמסמנות שאלת המשך: "ומחר?", "מה עם יום שלישי?", "ובמיקונוס?"
const followsUp = (words) =>
  words.length <= 3 || words[0].startsWith('ו') || has(words, 'מה עמ') || has(words, 'what about') || words[0] === 'and';

// תשובה על יום, כשלא שאלו משהו מסוים
const dayAnswer = (day) => {
  if (!day || day.offset === 0) return { kind: 'answer', id: 'today' };
  if (day.offset === 1) return { kind: 'answer', id: 'tomorrow' };
  return day.dayId ? { kind: 'answer', id: 'today', dayId: day.dayId } : { kind: 'answer', id: 'today' };
};
const DAY_QUESTIONS = ['today', 'tomorrow'];
// שאלות שהתשובה עליהן לא תלויה ביום
const DAYLESS = ['countdown', 'shipClock', 'clockChanges', 'nextEvent', 'tasks', 'packing', 'cabinTasks', 'flight', 'cabin', 'lost', 'callShip'];

// מה לענות על הודעה שכתבו. options: { now, last }, ו-last היא התשובה הקודמת: { id, dayId }
// { kind: 'answer', id, dayId? } · { kind: 'choose', ids, dayId? } כשכמה שאלות קרובות · { kind: 'none', ids } הצעות קרובות
// { kind: 'thanks' | 'hello' | 'howAreYou' | 'who' | 'ai' | 'help' | 'bye' | 'laugh' } · { kind: 'empty' }
// רמזים לבקשת עזרה כללית: "מה אני יכול לשאול אותך", "במה אתה עוזר"
const BYE_CUES = ['לילה טוב', 'ביי', 'להתראות', 'הולכ לישונ', 'הולכת לישונ', 'נתראה', 'good night', 'bye'];
const HELP_CUES = ['לשאול אותכ', 'אפשר לשאול', 'יכול לשאול', 'יכולה לשאול', 'אתה עוזר', 'אתה יודע', 'אתה יכול', 'לעזור לי'];

export const matchMessage = (text, { now = Date.now(), last = null } = {}) => {
  // מילה שחוזרת ברצף נספרת פעם אחת: "ביי ביי", "תודה תודה"
  const clean = normalize(text).split(' ').filter((w, i, all) => w !== all[i - 1]).join(' ');
  if (!clean) return { kind: 'empty' };
  const talk = smallTalk(clean);
  if (talk) return { kind: talk };
  const { rest, greeted, thanked } = stripPolite(clean);
  if (!rest.split(' ').some((w) => w && !FILLER.has(w))) return { kind: greeted ? 'hello' : thanked ? 'thanks' : 'empty' };
  const restTalk = smallTalk(rest);
  if (restTalk) return { kind: restTalk };

  const original = rest.split(' ').filter((w) => !FILLER.has(w));
  if (!original.length) return { kind: 'none', ids: [] };
  const { day, words } = findDay(String(text || ''), original, now);
  // ביום יחסי ("היום", "מחר") או ביום בים, "מה עושים" הוא שאלה על היום כולו
  const relative = Boolean(day && ('offset' in day || day.sea || tripDays.find((d) => d.id === day.dayId)?.sea));
  const whatIf = isWhatIf(words);
  const ranked = QUESTIONS
    .filter((q) => !day || q.id !== 'tomorrow')
    .map((q) => ({ id: q.id, score: scoreOf(words, KEYWORDS[q.id] || {}, relative, whatIf && EMERGENCY.has(q.id) ? 1 : 0) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const [top, second] = ranked;

  // אותו יום כמו בשאלה הקודמת: "ואיך מגיעים לעיר?" אחרי "מה עושים בסנטוריני"
  const inherit = !day && last?.dayId && (original[0].startsWith('ו') || original.some((w) => sameWord(w, 'שמ') || w === 'there'));
  const dayId = day ? day.dayId : inherit ? last.dayId : undefined;
  const withDay = (r) => (dayId && !(r.id && DAYLESS.includes(r.id)) ? { ...r, dayId } : r);

  if (top && top.score >= 1.5) {
    if (second && second.score >= top.score - 0.5) {
      return withDay({ kind: 'choose', ids: ranked.filter((r) => r.score >= top.score - 0.5).slice(0, 3).map((r) => r.id) });
    }
    if (DAY_QUESTIONS.includes(top.id)) return day ? dayAnswer(day) : { kind: 'answer', id: top.id };
    return withDay({ kind: 'answer', id: top.id });
  }

  // ברכה או תודה, ואחריה משהו שאינו שאלה: "תודה, עזרת לי", "היי, איך הולך"
  if (!day && (thanked || greeted) && original.length <= 4) return { kind: thanked ? 'thanks' : 'hello' };
  if (!day && original.length <= 7 && HELP_CUES.some((p) => has(original, p))) return { kind: 'help' };
  if (original.length <= 7 && BYE_CUES.some((p) => has(original, p))) return { kind: 'bye' };

  if (day) {
    // שאלת המשך: אותה שאלה, על היום החדש
    if (last && followsUp(original) && !DAY_QUESTIONS.includes(last.id) && !DAYLESS.includes(last.id)) {
      return day.dayId ? { kind: 'answer', id: last.id, dayId: day.dayId } : { kind: 'answer', id: last.id };
    }
    return dayAnswer(day);
  }

  return { kind: 'none', ids: ranked.slice(0, 3).map((r) => r.id) };
};

// ===== תשובות לשיחת חולין: כמה ניסוחים לכל אחת, כדי שלא יחזרו על עצמם =====
const CRUISE_REPLIES = {
  hello: [
    'היי! אפשר לשאול אותי למשל מתי חוזרים לספינה, מה יש מחר, או מה עושים בסנטוריני.',
    'שלום! על מה רצית לשאול? אפשר לכתוב במילים שלך או לבחור נושא.',
    'אהלן! אני כאן בשביל הטיול: לו״ז, ימי נמל, שעון, חירום ועוד.',
  ],
  howAreYou: [
    'הכול מצוין, תודה ששאלת! במה אפשר לעזור?',
    'מעולה, ומוכן לטיול! מה רצית לדעת?',
    'הכול טוב כאן. על מה נדבר?',
  ],
  thanks: [
    'בשמחה! אם צריך עוד משהו, אני פה.',
    'בכיף! תהנו מהטיול.',
    'אין על מה! אפשר לשאול עוד משהו מתי שרוצים.',
    'שמח לעזור 🙂',
  ],
  who: [
    'אני העוזר של הטיול באתר. אני עונה מהלו״ז, ממסלול ההפלגה ומהמידע שלך באתר.',
    'אני הצ׳אט של שאלות מהירות: שואלים על הטיול, ואני מחפש את התשובה במידע שבאתר.',
  ],
  ai: [
    'לא, אני לא בינה מלאכותית. אני מזהה מילים בשאלה ומחבר אותן לתשובות מהמידע שבאתר, בלי לשלוח כלום החוצה.',
    'בלי AI: אני מתאים את המילים שכתבת לשאלות שאני מכיר, ועונה מהלו״ז ומהמידע באתר.',
  ],
  help: [
    'אפשר לשאול על היום ומחר, על כל נמל (למשל "מה עושים בסנטוריני"), מתי חוזרים לספינה, מזג אוויר, כסף, הלו״ז והמשימות שלך, וגם מה עושים בחירום. בחירום אמיתי מתקשרים קודם ל-112.',
    'כמה דוגמאות: "מה יש מחר?", "איך מגיעים לעיר במיקונוס?", "מה השעה בספינה?", "מה חסר לי לארוז?", "איבדתי את הדרכון". אפשר גם לבחור נושא:',
  ],
  bye: ['להתראות! אני פה כשצריך.', 'ביי, ותהנו!', 'לילה טוב! 🌙'],
  laugh: ['😄 משהו נוסף?', 'שמח שחייכת! על מה עוד נדבר?'],
  choose: ['לא בטוח למה התכוונת. אחת מאלה?', 'כמה דברים מתאימים. למה התכוונת?', 'רק לוודא, על מה שאלת?'],
  none: [
    'לא מצאתי תשובה לזה. אולי אחת מאלה? אפשר גם לנסח במילים אחרות או לבחור נושא.',
    'את זה עוד לא הבנתי. אפשר לנסות מילים אחרות, או לבחור מכאן:',
    'לא בטוח שהבנתי. אולי התכוונת לאחד מאלה?',
  ],
};
// בטיול שאינו ההפלגה שלנו: בלי סנטוריני, בלי ספינה ובלי 112 כשהטיול בארץ
const OTHER_TRIP_REPLIES = {
  hello: [
    'היי! אפשר לשאול אותי למשל מה יש היום, מה מחר, או מה הבא בלו״ז שלי.',
    'שלום! על מה רצית לשאול? אפשר לכתוב במילים שלך או לבחור נושא.',
    'אהלן! אני כאן בשביל הטיול: לו״ז, משימות, צ׳ק ליסט וחירום.',
  ],
  who: [
    'אני העוזר של הטיול באתר. אני עונה מהלו״ז, מתוכנית הטיול ומהמידע שלך באתר.',
    'אני הצ׳אט של שאלות מהירות: שואלים על הטיול, ואני מחפש את התשובה במידע שבאתר.',
  ],
  help: [
    'אפשר לשאול על היום ומחר, על הלו״ז והמשימות שלך, מה חסר בצ׳ק ליסט, וגם מה עושים בחירום. בחירום אמיתי מתקשרים קודם למספר החירום.',
    'כמה דוגמאות: "מה יש מחר?", "מה הבא בלו״ז?", "מה חסר לי לארוז?", "מספרי חירום". אפשר גם לבחור נושא:',
  ],
};
export const REPLIES = features.main ? CRUISE_REPLIES : { ...CRUISE_REPLIES, ...OTHER_TRIP_REPLIES };
export const replyText = (kind, n) => {
  const list = REPLIES[kind] || REPLIES.none;
  return list[Math.abs(n) % list.length];
};
