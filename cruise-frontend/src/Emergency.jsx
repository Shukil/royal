import { Link } from 'react-router-dom';
import Flag from './Flag';
import TravelWarning, { NSC_PAGE } from './TravelWarning';
import { MFA_SITUATION_ROOM, missions, SHIP_FROM_HOME, SHIP_NAME } from './emergencyData';
import { features, trip } from './tripSchedule';
import { tripEmergency } from './tripEmergency';
import { useUser } from './session';

// המספרים עצמם ומאיפה כל אחד נבדק: emergencyData.js
const tel = (n) => `tel:${n.replace(/[^\d+]/g, '')}`;
const waLink = (n) => `https://wa.me/${n.replace(/\D/g, '')}`;

const Phone = ({ number, whatsapp = false }) => (
  <a className="phone" href={whatsapp ? waLink(number) : tel(number)} dir="ltr" target={whatsapp ? '_blank' : undefined} rel={whatsapp ? 'noreferrer' : undefined}>
    {whatsapp ? '💬' : '📞'} {number}
  </a>
);

// המספרים שמנהלי האתר הוסיפו לטיול במסך הטיולים (trip.emergency)
const TripLines = ({ info, title }) => (
  (info.lines.length > 0 || info.note) ? (
    <section className="section prose" id="trip-numbers">
      <h2 className="section__title">{title}</h2>
      {info.lines.length > 0 && (
        <ul>
          {info.lines.map((l) => (
            <li key={`${l.label}-${l.number}`}><strong>{l.label}:</strong> <Phone number={l.number} whatsapp={l.whatsapp} /></li>
          ))}
        </ul>
      )}
      {info.note && <p className="mission__note" style={{ whiteSpace: 'pre-line' }}>{info.note}</p>}
    </section>
  ) : null
);

// ההפלגה שלנו: כל המידע כתוב כאן ובדף emergencyData.js
const CruiseEmergency = () => (
  <div className="page">
    <article className="card">
      <header className="card__header">
        <h1 className="card__title">חירום ומידע חשוב</h1>
        <p className="card__lead">מספרי חירום, נציגויות ישראל, אזהרות מסע ומה עושים כשמשהו משתבש</p>
      </header>

      <div className="card__body">
        <section className="section">
          <div className="sos">
            <p className="sos__number"><a href="tel:112" dir="ltr">112</a></p>
            <p className="sos__text">
              <strong>מספר החירום בכל היעדים בטיול</strong> (איטליה, יוון וטורקיה): משטרה, אמבולנס וכיבוי אש, מכל טלפון.
            </p>
          </div>
          <ul className="prose">
            <li><strong>על הספינה:</strong> בחירום מתקשרים מהטלפון שבחדר. מספר החירום של הספינה כתוב על הטלפון עצמו. יש על הספינה מרכז רפואי, והטיפול בו בתשלום (ביטוח הנסיעות מכסה אותו בדרך כלל).</li>
            <li><strong>משטרת יוון:</strong> <a href="tel:100">100</a></li>
            <li>
              <strong>חדר המצב של משרד החוץ, 24/7:</strong> <Phone number={MFA_SITUATION_ROOM} /> לישראלים בחו״ל שנקלעו לחירום או למצוקה, כשאין מענה מהנציגות.
            </li>
          </ul>
        </section>

        <section className="section" id="warnings">
          <h2 className="section__title">אזהרות מסע</h2>
          <TravelWarning />
        </section>

        <section className="section" id="missions">
          <h2 className="section__title">נציגויות ישראל</h2>
          <div className="missions">
            {missions.map((m) => (
              <div key={m.name} className="mission">
                <h3 className="mission__name"><Flag code={m.country} /> {m.name}</h3>
                <p className="mission__where">{m.where} · <span dir="ltr">{m.address}</span></p>
                <ul className="mission__lines">
                  {m.lines.map((l) => (
                    <li key={l.number}><span>{l.label}:</span> <Phone number={l.number} whatsapp={l.whatsapp} /></li>
                  ))}
                </ul>
                {m.note && <p className="mission__note">{m.note}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="section prose" id="ship">
          <h2 className="section__title">קשר עם הספינה</h2>
          <ul>
            <li>
              <strong>מהבית לספינה:</strong> קרובים בארץ יכולים להתקשר לספינה ב-<Phone number={SHIP_FROM_HOME.number} />. העלות <span dir="ltr">{SHIP_FROM_HOME.cost}</span> לדקה, בכרטיס אשראי, ועוד עלות השיחה לחו״ל. צריך לומר את שם הספינה ({SHIP_NAME}), את שם האורח ואת מספר החדר.
            </li>
            <li><strong>בין בני המשפחה על הספינה:</strong> צ׳אט באפליקציה של Royal Caribbean דרך ה-Wi-Fi של הספינה, או מהטלפון בחדר לחדר.</li>
            <li>
              <strong>מספרי החדרים שלנו:</strong> ב<Link to="/cabin">דף פרטי החדר</Link>. כדאי לשלוח אותם גם לקרובים בארץ.
            </li>
          </ul>
        </section>

        <TripLines info={tripEmergency(trip)} title="מספרים נוספים להפלגה" />

        <section className="section prose" id="what-if">
          <h2 className="section__title">מה עושים אם…</h2>
          <h3 className="subhead">מאחרים לחזור לספינה</h3>
          <ul>
            <li>הספינה לא מחכה לנוסעים שמאחרים מטיול עצמאי. ה-All Aboard הוא חצי שעה לפני ההפלגה, ובמסך ״היום״ בדף הבית יש ספירה לאחור.</li>
            <li>אם ברור שלא תספיקו: מתקשרים לסוכן הנמל של הספינה. המספר מופיע בתוכנייה היומית (Cruise Compass), אז כדאי לצלם אותה בבוקר.</li>
            <li>מי שפספס את הספינה מגיע לנמל הבא על חשבונו, ובשביל זה צריך דרכון. לכן כדאי לצאת לחוף עם תעודה מזהה, כרטיס SeaPass וצילום של הדרכון בטלפון.</li>
          </ul>
          <h3 className="subhead">הדרכון אבד או נגנב</h3>
          <ul>
            <li>מגישים תלונה במשטרה המקומית ושומרים את האישור.</li>
            <li>פונים לנציגות ישראל במדינה (למעלה). אם זה קרה בנמל, מעדכנים גם את דלפק Guest Services בספינה.</li>
          </ul>
          <h3 className="subhead">מישהו מהקבוצה לא עונה</h3>
          <ul>
            <li>קובעים מראש נקודת מפגש בכל נמל ושעה לחזור אליה, ונותנים לילדים פתק עם שם הספינה, מספר החדר ומספר טלפון של מבוגר.</li>
            <li>על הספינה: פונים לדלפק Guest Services.</li>
          </ul>
          <h3 className="subhead">בעיה רפואית בחוף</h3>
          <ul>
            <li>בחירום: <a href="tel:112">112</a>. כשאפשר, מתקשרים גם למוקד 24 השעות של ביטוח הנסיעות, לפני שמשלמים על טיפול.</li>
            <li>שמרו בטלפון את מספר המוקד ואת מספר הפוליסה של ביטוח הנסיעות. הם לא נשמרים באתר.</li>
          </ul>
        </section>

        <section className="section prose" id="before-ashore">
          <h2 className="section__title">לפני שיורדים לחוף</h2>
          <ul className="checklist-static">
            <li>כרטיס SeaPass ותעודה מזהה (ומי שצריך, דרכון)</li>
            <li>שעת ה-All Aboard ומספר סוכן הנמל מהתוכנייה היומית</li>
            <li>טלפון טעון, ומטען נייד</li>
            <li>מזומן קטן במטבע המקומי</li>
            <li>מים, כובע וקרם הגנה</li>
          </ul>
        </section>

        <p className="tip">
          המספרים נבדקו מול האתרים הרשמיים של משרד החוץ ו-Royal Caribbean בספטמבר 2026. כדאי לבדוק אותם שוב לפני הטיסה, ולשמור את החשובים גם באנשי הקשר בטלפון.
        </p>
      </div>
    </article>
  </div>
);

// כל טיול אחר: מספרי החירום לפי סוג הטיול (בארץ או בחו״ל), והמספרים שמנהלי האתר הוסיפו לו
const TripEmergency = () => {
  const user = useUser();
  const info = tripEmergency(trip);
  const cruise = trip.kind === 'cruise';
  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">חירום ומידע חשוב</h1>
          <p className="card__lead">{info.abroad ? 'מספרי חירום, נציגויות ישראל ומה עושים כשמשהו משתבש' : 'מספרי חירום ומה עושים כשמשהו משתבש'}</p>
        </header>

        <div className="card__body">
          <section className="section">
            <div className="sos">
              <p className="sos__number"><a href={tel(info.sos)} dir="ltr">{info.sos}</a></p>
              <p className="sos__text">
                {info.abroad
                  ? <><strong>מספר החירום בכל מדינות האיחוד האירופי</strong> ובמדינות רבות נוספות: משטרה, אמבולנס וכיבוי אש, מכל טלפון. כדאי לבדוק מראש את המספר המקומי ביעד.</>
                  : <><strong>מד״א</strong>: אמבולנס ועזרה ראשונה, מכל טלפון.</>}
              </p>
            </div>
            <ul className="prose">
              {!info.abroad && info.general.filter((l) => l.number !== info.sos).map((l) => (
                <li key={l.number}><strong>{l.label}:</strong> <a href={tel(l.number)} dir="ltr">{l.number}</a></li>
              ))}
              {cruise && <li><strong>על הספינה:</strong> בחירום מתקשרים מהטלפון שבחדר. מספר החירום של הספינה כתוב על הטלפון עצמו.</li>}
              {info.mfa && (
                <li>
                  <strong>חדר המצב של משרד החוץ, 24/7:</strong> <Phone number={info.mfa} /> לישראלים בחו״ל שנקלעו לחירום או למצוקה.
                </li>
              )}
            </ul>
          </section>

          <TripLines info={info} title="מספרים חשובים לטיול" />
          {!info.lines.length && (user?.isSiteAdmin || (user?.isTripAdmin && !user.trips?.find((t) => t.id === user.tripId)?.primary)) && (
            <p className="tip">
              עוד לא נוספו מספרים לטיול הזה (משטרה מקומית, שגרירות, המדריך או המלון). אפשר להוסיף אותם ב<Link to={user.tripId ? `/admin/trips?edit=${user.tripId}` : '/admin/trips'}>עריכת הטיול</Link>.
            </p>
          )}

          {info.abroad && (
            <section className="section prose" id="warnings">
              <h2 className="section__title">אזהרות מסע</h2>
              <p>
                אזהרות המסע העדכניות לכל מדינה נמצאות <a href={NSC_PAGE} target="_blank" rel="noreferrer">באתר המטה לביטחון לאומי</a>. כדאי לבדוק אותן לפני הנסיעה.
              </p>
            </section>
          )}

          <section className="section prose" id="what-if">
            <h2 className="section__title">מה עושים אם…</h2>
            <h3 className="subhead">{info.abroad ? 'הדרכון אבד או נגנב' : 'תעודה מזהה אבדה או נגנבה'}</h3>
            <ul>
              <li>מגישים תלונה במשטרה המקומית ושומרים את האישור.</li>
              {info.abroad
                ? <li>פונים לנציגות ישראל במדינה (שגרירות או קונסוליה). כשאין מענה, מתקשרים לחדר המצב של משרד החוץ.</li>
                : <li>תעודה חדשה מוציאים ברשות האוכלוסין וההגירה.</li>}
            </ul>
            <h3 className="subhead">מישהו מהקבוצה לא עונה</h3>
            <ul>
              <li>קובעים מראש נקודת מפגש ושעה לחזור אליה, ושומרים את הטלפונים של כולם.</li>
              {cruise && <li>על הספינה: פונים לדלפק שירות האורחים.</li>}
              <li>בחירום: <a href={tel(info.sos)}>{info.sos}</a>.</li>
            </ul>
            <h3 className="subhead">בעיה רפואית</h3>
            <ul>
              <li>בחירום: <a href={tel(info.sos)}>{info.sos}</a>.{info.abroad ? ' כשאפשר, מתקשרים גם למוקד 24 השעות של ביטוח הנסיעות, לפני שמשלמים על טיפול.' : ''}</li>
              {info.abroad && <li>שמרו בטלפון את מספר המוקד ואת מספר הפוליסה של ביטוח הנסיעות. הם לא נשמרים באתר.</li>}
            </ul>
          </section>

          <p className="tip">כדאי לשמור את המספרים החשובים גם באנשי הקשר בטלפון.</p>
        </div>
      </article>
    </div>
  );
};

const Emergency = () => (features.main ? <CruiseEmergency /> : <TripEmergency />);

export default Emergency;
