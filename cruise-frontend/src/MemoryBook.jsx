import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { API_BASE, errorMessage } from './api';
import { useUser } from './session';
import { tripDays } from './tripDays';
import { dayLabel } from './planChecks';
import { fullDate, firstDay, lastDay } from './tripSchedule';
import { SHIP_NAME } from './emergencyData';
import { bestFirst, bookSummary, photoOfDay } from './memoryBook';
import TripNumbers from './TripNumbers';

// ספר זיכרונות להדפסה: כל התמונות והשורות מיומן הזיכרונות, יום אחרי יום, בדף שמדפיסים או שומרים כ-PDF.
// התמונות נטענות מ-Google Drive דרך השרת, אז הדף צריך אינטרנט. כפתור ההדפסה נפתח כשכל התמונות נטענו
const src = (path) => `${API_BASE}${path}`;
const dayOf = (date) => tripDays.find((d) => d.date === date);

const MemoryBook = () => {
  const user = useUser();
  const [days, setDays] = useState(null);
  const [error, setError] = useState('');
  const [sharp, setSharp] = useState(false);
  const [settled, setSettled] = useState(() => new Set());

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    api.get('/journal/book')
      .then(({ data }) => alive && setDays(data.days))
      .catch((err) => alive && setError(errorMessage(err, 'לא הצלחנו לטעון את היומן. צריך חיבור לאינטרנט.')));
    return () => {
      alive = false;
    };
  }, [user]);

  const summary = useMemo(() => bookSummary(days || []), [days]);
  const size = sharp ? 'full' : 'thumb';
  const keyOf = (photo) => `${photo.id}:${size}`;
  const done = (photo) => setSettled((prev) => new Set(prev).add(keyOf(photo)));
  const waiting = days ? days.flatMap((d) => d.photos).filter((p) => !settled.has(keyOf(p))).length : 0;
  const ready = days !== null && waiting === 0;

  if (!user) {
    return (
      <div className="page">
        <article className="card">
          <div className="card__body"><p className="empty"><Link to="/login">התחבר</Link> כדי לראות את ספר הזיכרונות.</p></div>
        </article>
      </div>
    );
  }

  return (
    <div className="page">
      <article className="card memory-book">
        <header className="card__header memory-book__screen-only">
          <h1 className="card__title">ספר זיכרונות להדפסה</h1>
          <p className="card__lead">
            כל התמונות והשורות מיומן הזיכרונות, יום אחרי יום. אפשר להדפיס, או לשמור כ-PDF (בחלון ההדפסה בוחרים "שמירה כ-PDF").
          </p>
        </header>

        <div className="card__body">
          <div className="memory-book__actions memory-book__screen-only">
            <button type="button" className="btn btn--primary" onClick={() => window.print()} disabled={!ready || summary.days === 0}>
              {ready ? 'להדפיס או לשמור כ-PDF' : `טוען תמונות… (נשארו ${waiting})`}
            </button>
            <label className="memory-book__sharp">
              <input type="checkbox" checked={sharp} onChange={(e) => setSharp(e.target.checked)} />
              {' '}תמונות באיכות גבוהה להדפסה על נייר (לוקח יותר זמן ויותר אינטרנט)
            </label>
            <Link to="/journal">חזרה ליומן</Link>
          </div>

          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {days === null && !error && <p className="empty" role="status">טוען…</p>}
          {days !== null && summary.days === 0 && (
            <p className="empty">עוד אין תמונות או שורות ביומן. אחרי שיעלו, הן יופיעו כאן.</p>
          )}

          {summary.days > 0 && (
            <>
              <section className="memory-book__cover" aria-label="שער">
                <p className="memory-book__kicker">{SHIP_NAME}</p>
                <h2 className="memory-book__title">יומן ההפלגה שלנו</h2>
                <p>{fullDate(firstDay.date)}–{fullDate(lastDay.date)}</p>
                <p className="memory-book__small">
                  {summary.days} ימים · {summary.photos} תמונות · {summary.notes} שורות
                </p>
                {summary.people.length > 0 && (
                  <p className="memory-book__small">משתתפים: {summary.people.join(', ')}</p>
                )}
              </section>

              <TripNumbers journalDays={days} />

              {days.map((d) => {
                const day = dayOf(d.date);
                return (
                  <section key={d.date} className="memory-book__day" aria-label={day ? dayLabel(day) : d.date}>
                    <h2 className="memory-book__day-title">
                      {day ? <>{day.emoji} {day.place} · {dayLabel(day)}</> : d.date}
                    </h2>
                    {d.notes.length > 0 && (
                      <ul className="memory-book__notes">
                        {d.notes.map((n) => (
                          <li key={n.user}><strong>{n.name}:</strong> {n.text}</li>
                        ))}
                      </ul>
                    )}
                    {d.photos.length > 0 && (
                      <div className="memory-book__photos">
                        {bestFirst(d.photos).map((p, i) => (
                          <figure key={p.id} className={`memory-book__photo${i === 0 && p === photoOfDay(d.photos) ? ' memory-book__photo--best' : ''}`}>
                            {i === 0 && p === photoOfDay(d.photos) && <span className="memory-book__best">⭐ תמונת היום</span>}
                            <img
                              src={src(p[size])}
                              alt={p.caption || `תמונה של ${p.by.name}`}
                              onLoad={() => done(p)}
                              onError={() => done(p)}
                            />
                            {(p.caption || p.tags.length > 0) && (
                              <figcaption>
                                {p.caption && <span>{p.caption}</span>}
                                {p.tags.length > 0 && (
                                  <span className="memory-book__small">בתמונה: {p.tags.map((t) => t.name).join(', ')}</span>
                                )}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </>
          )}
        </div>
      </article>
    </div>
  );
};

export default MemoryBook;
