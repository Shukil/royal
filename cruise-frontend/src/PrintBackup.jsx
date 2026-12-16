import { useEffect, useState } from 'react';
import api from './api';
import { useUser } from './session';
import { buildSheet } from './printSheet';
import { firstDay, lastDay, fullDate, features } from './tripSchedule';
import { pathAllowed } from './tripFeatures';
import { travelLine } from './travel';

// דף לגיבוי בהדפסה: הימים, שעות החזרה לספינה (בהפלגה), החדר שלי, הטיסות והלינה של המשפחה ומספרי הטלפון החשובים,
// לכל טיול לפי הסוג שלו (printSheet.js),
// על דף A4 אחד. מדפיסים, או שומרים כ-PDF בטלפון, למקרה שהטלפון נגמר, נגנב או בלי קליטה.
// הנתונים מהשרת (הלו״ז והפרטים לצ׳אט) נשמרים גם בלי אינטרנט, אז הדף עובד גם על הספינה
const PrintBackup = () => {
  const user = useUser();
  const [events, setEvents] = useState(null);
  const [info, setInfo] = useState(null);
  const [missing, setMissing] = useState(false);
  // הטיסות והלינה של המשפחה מהדף "טיסות ולינה" (Travel.jsx)
  const [travel, setTravel] = useState([]);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api.get('/events'), api.get('/helper/info'), api.get('/travel')]).then(([ev, inf, tr]) => {
      if (!alive) return;
      setTravel(tr.status === 'fulfilled' ? tr.value.data.items.filter((i) => i.mine) : []);
      setEvents(ev.status === 'fulfilled' ? ev.value.data.events : []);
      setInfo(inf.status === 'fulfilled' ? inf.value.data : null);
      setMissing(ev.status === 'rejected' || inf.status === 'rejected');
    });
    return () => {
      alive = false;
    };
  }, []);

  const sheet = buildSheet({ user, info, events });
  const loading = events === null;

  return (
    <div className="page">
      <article className="card print-sheet">
        <header className="card__header">
          <h1 className="card__title">
            {sheet.title} · {fullDate(firstDay.date)}–{fullDate(lastDay.date)}
          </h1>
          <p className="card__lead print-sheet__screen-only">
            כל מה שצריך על דף אחד, למקרה שהטלפון נגמר או אין קליטה. אפשר להדפיס, או לשמור כ-PDF (בחלון ההדפסה בוחרים "שמירה כ-PDF").
          </p>
        </header>

        <div className="card__body">
          <div className="print-sheet__actions print-sheet__screen-only">
            <button type="button" className="btn btn--primary" onClick={() => window.print()} disabled={loading}>
              להדפיס או לשמור כ-PDF
            </button>
            {missing && (
              <p className="field__hint" role="status">
                חלק מהפרטים לא נטענו (צריך חיבור לאינטרנט, או ללחוץ קודם על "{sheet.cruise ? 'להתכונן להפלגה' : 'להתכונן לטיול'}"). מספרי החירום מופיעים בכל מקרה.
              </p>
            )}
          </div>

          <section className="print-sheet__who" aria-label="הפרטים שלי">
            {sheet.name && <p><strong>{sheet.name}</strong></p>}
            {sheet.cabin && (
              <p>
                חדר <span dir="ltr">{sheet.cabin.number}</span>
                {sheet.cabin.guests.length > 0 && <> · {sheet.cabin.guests.join(', ')}</>}
              </p>
            )}
            {sheet.cruise && <p>תחנת התכנסות: {sheet.muster || '________'}</p>}
          </section>

          {sheet.flights.length > 0 && (
            <section>
              <h2 className="print-sheet__title">✈️ טיסות</h2>
              <ul className="print-sheet__list">
                {sheet.flights.map((f) => (
                  <li key={`${f.date}-${f.time}-${f.title}`}>
                    {f.title} · {f.date}{f.time && <> · <span dir="ltr">{f.time}</span></>}{f.note && <> · {f.note}</>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {travel.length > 0 && pathAllowed('/travel', features) && (
            <section>
              <h2 className="print-sheet__title">🧳 טיסות ולינה</h2>
              <ul className="print-sheet__list">
                {travel.map((t) => (
                  <li key={t.id}>
                    {travelLine(t)}{t.confirmation && <> · הזמנה <span dir="ltr">{t.confirmation}</span></>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="print-sheet__title">📅 ימי הטיול</h2>
            {sheet.cruise && <p className="print-sheet__note">שעות החזרה לספינה לפי שעון הספינה. כדאי לבדוק בתוכנייה היומית.</p>}
            <table className="print-sheet__table">
              <thead>
                <tr>
                  <th scope="col">יום</th>
                  <th scope="col">איפה</th>
                  <th scope="col">שעות</th>
                  {sheet.cruise && <th scope="col">לחזור עד</th>}
                  {sheet.cruise && <th scope="col">נקודת מפגש</th>}
                </tr>
              </thead>
              <tbody>
                {sheet.days.map((d) => (
                  <tr key={d.id}>
                    <td>{d.weekday} {d.date}</td>
                    <td>{d.place}</td>
                    <td dir="ltr">{d.hours}</td>
                    {sheet.cruise && <td>{d.boardBy && <><span className="print-sheet__small">{d.boardLabel} </span><strong dir="ltr">{d.boardBy}</strong></>}</td>}
                    {sheet.cruise && <td>{d.meetingLine ? <span className="print-sheet__blank" aria-label="לכתוב ביד" /> : ''}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h2 className="print-sheet__title">📞 טלפונים</h2>
            <ul className="print-sheet__list print-sheet__columns">
              {[...sheet.contacts, ...sheet.emergency].map((l) => (
                <li key={`${l.label}-${l.number}`}>
                  {l.label}: <span dir="ltr">{l.number}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </article>
    </div>
  );
};

export default PrintBackup;
