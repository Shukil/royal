import { Link } from 'react-router-dom';
import { destinations } from './destinations';
import Flag from './Flag';
import { downloadIcsFile, icsCalendar } from './calendar';
import { allAboardEvents } from './tripDays';
import { cruiseDayNumber, dateRangeLabel, embarkDay, fullDate, lastDay, portHours, scheduleDay } from './tripSchedule';
import PageTabs from './PageTabs';

// מסלול "7 Night Greek Isles" של Odyssey of the Seas.
// התאריכים והשעות מלוח הטיול (tripSchedule.js), לפי לוחות ההפלגות (CruiseTimetables, CruiseWeb), ועשויים להשתנות.
// כאן רק התוכן של כל יום, לפי dayId בלוח
const itineraryDays = [
  {
    id: 'rome',
    dayId: 'embark',
    port: 'רומא (צ׳יוויטווקיה)',
    portEn: 'Civitavecchia, Italy',
    country: 'it',
    intro: 'יום העלייה לספינה. אחרי שלושה ימים ברומא יוצאים לנמל, מתמקמים בחדר ומפליגים אחר הצהריים.',
    port_info: [
      'הנמל נמצא בעיירה צ׳יוויטווקיה, כ-80 ק״מ צפונית-מערבית לרומא. זה הנמל של רומא לאוניות תענוגות.',
      'יש כמה מסופים, וה-Odyssey עוגנת באחד מהם. שם המסוף מופיע באישור ההזמנה ובאפליקציה.',
      'בתוך הנמל אסור ללכת ברגל בין הרציפים. שאטל חינמי של הנמל מסיע בין שער הכניסה (Largo della Pace) למסופים.',
    ],
    getting_there: [
      'רכבת אזורית מ-Roma Termini, Roma San Pietro או Roma Ostiense לתחנת Civitavecchia. הנסיעה אורכת כשעה עד שעה ועשרים.',
      'מהתחנה הולכים כ-10 דקות לשער הנמל, ומשם עולים לשאטל.',
      'עם מזוודות, בקבוצה של 4 ומעלה, העברה פרטית או מונית ספיישל מהמלון יוצאת נוחה יותר.',
    ],
    todo: [],
    tip: 'כדאי להגיע בצהריים, לא ברגע האחרון. מזוודות גדולות מוסרים לסבלים במסוף והן מגיעות לחדר עד הערב, אז תיק יד עם בגד ים ותרופות.',
    link: { to: '/rome-guide', label: 'למדריך המלא לרומא' },
  },
  {
    id: 'sea1',
    dayId: 'sea-1',
    port: 'יום בים',
    country: null,
    intro: 'יום מושלם להכיר את הספינה: FlowRider, צניחה ב-RipCord, בריכות, ספא ומופע בערב.',
    sea: true,
  },
  {
    id: 'santorini',
    dayId: 'santorini',
    port: 'סנטוריני',
    portEn: 'Santorini, Greece',
    country: 'gr',
    intro: 'אי געשי עם בתים לבנים וכיפות כחולות על צוקי הלוע. יום ארוך עד 23:00, כך שאפשר לראות את השקיעה המפורסמת.',
    port_info: [
      'נמל עגינה בים (Tender): הספינה עוגנת בתוך הלוע, וסירות קטנות מעבירות את הנוסעים לנמל הישן של פירה (Skala Fira).',
      'מהנמל הישן עולים לפירה ברכבל (תור ארוך בשעות העומס), ב-588 מדרגות ברגל, או על חמורים (לא מומלץ).',
      'בסירות צריך כרטיס תור (Tender ticket) שמחלקים בספינה בבוקר. אורחי טיולים מאורגנים יורדים ראשונים.',
    ],
    getting_there: [
      'מפירה, אוטובוסים ציבוריים (KTEL) נוסעים לאויה, לחופים ולכפרים.',
      'אפשר גם ללכת ברגל מפירה לאויה במסלול לאורך הצוק, כ-10 ק״מ ו-3–4 שעות, מומלץ רק בבוקר.',
    ],
    todo: [
      'אויה: הכפר המצולם ביותר ביוון, והשקיעה ממצודת אויה.',
      'פירה ואימרוביגלי: סמטאות ונקודות תצפית על הלוע.',
      'החוף האדום והחוף השחור (פריסה/קמארי).',
      'יקבי סנטוריני: טעימות יין אסירטיקו.',
      'אקרוטירי: עיר מתקופת הברונזה שנקברה באפר, "הפומפיי של יוון".',
    ],
    tip: 'בערב התור לרכבל למטה ארוך מאוד. אחרי השקיעה באויה כדאי לחזור לפירה בזמן ולא לחכות לסירה האחרונה.',
  },
  {
    id: 'kusadasi',
    dayId: 'kusadasi',
    port: 'קושאדסי (אפסוס)',
    portEn: 'Kusadasi, Turkey',
    country: 'tr',
    intro: 'עיר נופש טורקית בחוף הים האגאי, השער לאפסוס, אחת הערים הרומיות השמורות בעולם.',
    port_info: [
      'הספינה קושרת לרציף בנמל השייט של קושאדסי (Ege Port), צמוד למרכז העיר.',
      'יוצאים מהספינה ברגל ישר לעיר, דרך מתחם חנויות הנמל.',
      'המטבע הוא לירה טורקית, אבל ברוב המקומות התיירותיים מקבלים גם אירו ודולר.',
    ],
    getting_there: [
      'אפסוס נמצאת כ-20 ק״מ מהנמל, כ-25 דקות נסיעה.',
      'אפשר להגיע במונית, בדולמוש (מיניבוס מקומי) לסלצ׳וק, או בטיול מאורגן של הספינה.',
    ],
    todo: [
      'אפסוס העתיקה: ספריית קלסוס, התיאטרון הגדול (24,000 מקומות) ורחוב השיש.',
      'בתי המדרון (Terrace Houses): בתי עשירים עם פסיפסים וציורי קיר. כרטיס נפרד, שווה.',
      'בית מרים הבתולה ושרידי מקדש ארטמיס, אחד משבעת פלאי תבל העתיקים.',
      'הכפר שירינג׳ה: כפר הררי עם יינות פירות.',
      'בזאר קושאדסי ו"אי היונים" עם המבצר, ליד הנמל.',
    ],
    tip: 'באפסוס חם מאוד באוגוסט ואין הרבה צל. כדאי לצאת מוקדם עם כובע ומים. לפני הנסיעה בדקו את אזהרות המסע של המל״ל לטורקיה.',
  },
  {
    id: 'mykonos',
    dayId: 'mykonos',
    port: 'מיקונוס',
    portEn: 'Mykonos, Greece',
    country: 'gr',
    intro: 'אי המסיבות של הקיקלדים: סמטאות לבנות, טחנות רוח, חופים וחיי לילה.',
    port_info: [
      'הספינה קושרת בדרך כלל בנמל החדש בטורלוס (Tourlos), כ-2–3 ק״מ צפונית לעיר (חורה).',
      'לפעמים, בימים עמוסים, מעבירים נוסעים בסירות לנמל הישן שבלב העיר.',
    ],
    getting_there: [
      'Sea Bus: מעבורת קטנה בין הנמל החדש לנמל הישן, כל חצי שעה בערך, כ-10 דקות.',
      'יש גם אוטובוסים ומוניות מהנמל לעיר ולחופים (יש מעט מוניות, ובעומס יש תורים).',
      'ברגל: כ-30 דקות לאורך הכביש.',
    ],
    todo: [
      'חורה: הסמטאות הלבנות, כנסיית פאראפורטיאני והנמל הישן.',
      'ונציה הקטנה: בתים על המים. מקום לקפה או לקוקטייל.',
      'טחנות הרוח (קאטו מילי): תצפית מעל העיר.',
      'חופים: אורנוס וסן יואניס (שקטים יותר), פרדייס ופאראנגה (מסיבות), פסארו.',
      'פטרוס, השקנאי המפורסם של האי, מסתובב בנמל הישן.',
    ],
    tip: 'הספינה יוצאת כבר ב-17:00. רוחות המלטמי חזקות באוגוסט, אז כובע שלא עף וזמן ביטחון לחזרה.',
  },
  {
    id: 'sea2',
    dayId: 'sea-2',
    port: 'יום בים',
    country: null,
    intro: 'יום מנוחה לפני נאפולי: North Star, SeaPlex, מסעדה מיוחדת וערב שישי חגיגי על הסיפון.',
    sea: true,
  },
  {
    id: 'naples',
    dayId: 'naples',
    port: 'נאפולי / קאפרי',
    portEn: 'Naples, Italy',
    country: 'it',
    intro: 'עיר הפיצה, בצל הר הגעש וזוב, ונקודת יציאה לפומפיי, לקאפרי ולחוף אמאלפי.',
    port_info: [
      'הספינה קושרת ב-Stazione Marittima, הנמל הימי שבלב העיר, מול טירת קסטל נואובו.',
      'יוצאים ברגל ישר למרכז, כ-10 דקות הליכה לפיאצה דל פלבישיטו.',
      'מעבורות לקאפרי ולסורנטו יוצאות ממזח Molo Beverello, צמוד לנמל הספינות.',
    ],
    getting_there: [
      'פומפיי: רכבת Circumvesuviana מתחנת Garibaldi לתחנת Pompei Scavi, כ-35–40 דקות.',
      'קאפרי: מעבורת מהירה מ-Molo Beverello, כ-50 דקות.',
      'סורנטו ואמאלפי: מעבורת לסורנטו ומשם אוטובוס, או טיול מאורגן. כדאי רק עם הרבה ביטחון בזמן.',
    ],
    todo: [
      'פומפיי: העיר הרומית שנקברה באפר הוזוב בשנת 79 לספירה.',
      'קאפרי: המערה הכחולה, אנאקאפרי והרכבל לסולארו.',
      'המרכז ההיסטורי (אתר מורשת עולמית): ספקנאפולי ורחוב סן גרגוריו ארמנו.',
      'פיצה נאפוליטנית: L’Antica Pizzeria da Michele או Sorbillo.',
      'גלריה אומברטו הראשון ופיאצה דל פלבישיטו, ליד הנמל.',
    ],
    tip: 'בקאפרי ובפומפיי יש תורים ארוכים באוגוסט. אם יוצאים לבד, כדאי לתפוס את המעבורת או הרכבת הראשונה. יום שבת, אז חלק מהחנויות סוגרות מוקדם.',
  },
  {
    id: 'home',
    dayId: 'disembark',
    port: 'רומא (צ׳יוויטווקיה)',
    portEn: 'Civitavecchia, Italy',
    country: 'it',
    intro: 'חוזרים לנמל עם שחר. יורדים מהספינה בבוקר לפי קבוצות, ונוסעים לשדה התעופה או לעוד יום ברומא.',
    port_info: [
      'המזוודות מונחות מחוץ לחדר בלילה שלפני, עם תגיות צבעוניות שמחלקים בספינה. אפשר גם לרדת עצמאית עם המזוודות.',
      'לשדה התעופה פיומיצ׳ינו כ-60–75 דקות נסיעה. אין רכבת ישירה, אז העברה מוזמנת מראש או מונית.',
    ],
    getting_there: [],
    todo: [],
    tip: 'לא להזמין טיסה לפני הצהריים, כי הירידה מהספינה והנסיעה לשדה לוקחות כמה שעות.',
  },
];

const timesOf = (d) => {
  if (d.sea) return 'כל היום בהפלגה';
  if (d.embark) return `הפלגה ${d.depart}`;
  if (!d.depart) return `הגעה ${d.arrive}`;
  return portHours(d);
};

const days = itineraryDays.map((d) => {
  const s = scheduleDay(d.dayId);
  return { ...d, day: cruiseDayNumber(d.dayId), date: fullDate(s.date), weekday: s.weekday, times: timesOf(s) };
});

const List = ({ title, items }) =>
  items?.length ? (
    <div className="port__block">
      <h4 className="port__label">{title}</h4>
      <ul>
        {items.map((i) => <li key={i}>{i}</li>)}
      </ul>
    </div>
  ) : null;

const Itinerary = () => (
  <div className="page">
    <PageTabs group="route" />
    <article className="card">
      <header className="card__header">
        <h1 className="card__title">המסלול שלנו</h1>
        <p className="card__lead">איי יוון ואיטליה · {days.length - 1} לילות · {dateRangeLabel(embarkDay.date, lastDay.date)}.{lastDay.date.slice(0, 4)}</p>
      </header>

      <div className="card__body">
        <ol className="itin" aria-label="ימי ההפלגה">
          {days.map((d) => (
            <li key={d.id}>
              <a href={`#${d.id}`} className={d.sea ? 'itin__stop itin__stop--sea' : 'itin__stop'}>
                <span className="itin__day">יום {d.day}</span>
                <span className="itin__port">{d.country ? <Flag code={d.country} /> : <span aria-hidden="true">🌊</span>} {d.port}</span>
                <span className="itin__meta">{d.weekday} {d.date.slice(0, 5)} · {d.times}</span>
              </a>
            </li>
          ))}
        </ol>

        <div className="reminders">
          <p className="reminders__text">
            <strong>⏰ תזכורות לחזרה לספינה</strong>
            <span>
              מוסיפים ליומן בטלפון את שעת ה-All Aboard של כל נמל, עם התראה שעתיים ושעה לפני.
              ההתראות עובדות גם בלי אינטרנט וגם כשהאתר סגור.
            </span>
          </p>
          <button
            type="button"
            className="btn btn--gold btn--sm"
            onClick={() => downloadIcsFile('תזכורות All Aboard', icsCalendar(allAboardEvents))}
          >
            📅 הוספה ליומן
          </button>
        </div>

        <div className="ports">
          {days.map((d) => (
            <section key={d.id} id={d.id} className={d.sea ? 'port port--sea' : 'port'}>
              <header className="port__head">
                <p className="port__day">יום {d.day} · {d.weekday} {d.date}</p>
                <h2 className="port__title">
                  {d.country ? <Flag code={d.country} /> : <span aria-hidden="true">🌊</span>} {d.port}
                  {d.portEn && <span className="port__en" dir="ltr">{d.portEn}</span>}
                </h2>
                <p className="port__times">{d.times}</p>
              </header>

              <p className="port__intro">{d.intro}</p>

              {!d.sea && (
                <div className="prose">
                  <List title="⚓ הנמל" items={d.port_info} />
                  <List title="🚌 איך מגיעים" items={d.getting_there} />
                  <List title="📸 מה עושים" items={d.todo} />
                </div>
              )}

              {d.tip && <p className="tip"><strong>טיפ:</strong> {d.tip}</p>}
              {d.link && <Link to={d.link.to} className="port__link">{d.link.label} ←</Link>}
              {destinations[d.id] && (
                <Link to={`/guide/${d.id}`} className="port__link">למדריך המלא ל{destinations[d.id].name} ←</Link>
              )}
            </section>
          ))}
        </div>

        <p className="tip">
          המסלול והשעות לפי לוחות ההפלגות של Royal Caribbean לשנת 2027. הם עשויים להשתנות, ובנמלים עם סירות עגינה (כמו סנטוריני) מזג האוויר יכול לשנות את התוכנית. המידע המעודכן יופיע באפליקציה.
        </p>
      </div>
    </article>
  </div>
);

export default Itinerary;
