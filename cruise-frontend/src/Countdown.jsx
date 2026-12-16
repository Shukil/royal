import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { findCabin } from './cabins';
import api from './api';
import { firstNameOf, getToken, useUser } from './session';
import { localDate } from './tasksApi';
import { photos } from './photos';
import { thumb } from './thumb';
import { embarkDay, firstDay, fullDate } from './tripSchedule';
import QuickLinks from './QuickLinks';
import TravelNow from './TravelNow';
import { countdownFlight } from './travel';

// שעת ההפלגה מלוח הטיול, באזור הזמן של יום העלייה (רומא), כך שהספירה נכונה מכל מקום
const cruise = {
  target: new Date(`${embarkDay.date}T${embarkDay.depart}:00${embarkDay.tz}`).getTime(),
  dateLabel: fullDate(embarkDay.date),
};

// הטיסה של המשפחה היא אירוע קבוע בלו"ז, שנשמר רק בשרת (המאגר ציבורי). השעות בשעון המקומי:
// המראה בשעון ישראל, נחיתה בשעון רומא (אזור הזמן של היום הראשון בלוח הטיול)
const ROME_OFFSET = firstDay.tz;
const partOfDay = (time) => {
  const hour = Number(String(time).slice(0, 2));
  if (hour < 12) return 'טיסת הבוקר';
  if (hour < 17) return 'טיסת הצהריים';
  return 'טיסת הערב';
};
// הטיסה מ"טיסות ולינה" (Travel.jsx), מה שהמשפחה הזינה בעצמה. הנחיתה בשעון רומא, כמו בטיסה מהלו"ז
const fromTravel = (t) => ({
  id: t.id,
  family: t.familyLabel || 'המשפחה שלך',
  flight: t.title,
  label: partOfDay(t.time),
  departs: t.time,
  lands: t.endTime,
  dateLabel: t.date.split('-').reverse().join('.'),
  target: new Date(`${t.endDate || t.date}T${t.endTime || t.time || '00:00'}:00${ROME_OFFSET}`).getTime(),
  fromTravel: true,
});

const toFlight = (e) => ({
  id: e.id,
  family: e.familyLabel || 'המשפחה שלך',
  // מהכותרת: מה שאחרי הנקודה האמצעית, למשל "אל על LY001"
  flight: e.title.split('·').pop().trim(),
  label: partOfDay(e.time),
  departs: e.time,
  lands: e.endTime,
  dateLabel: e.date.split('-').reverse().join('.'),
  target: new Date(`${e.date}T${e.endTime || e.time || '00:00'}:00${ROME_OFFSET}`).getTime(),
});

const DAY = 1000 * 60 * 60 * 24;

const split = (target, now) => {
  const distance = Math.max(target - now, 0);
  return {
    done: distance === 0,
    days: Math.floor(distance / DAY),
    hours: Math.floor((distance % DAY) / (1000 * 60 * 60)),
    minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
    seconds: Math.floor((distance % (1000 * 60)) / 1000),
  };
};

const pad = (n) => String(n).padStart(2, '0');

const units = (t) => [
  { value: t.days, label: 'ימים' },
  { value: pad(t.hours), label: 'שעות' },
  { value: pad(t.minutes), label: 'דקות' },
  { value: pad(t.seconds), label: 'שניות' },
];

// מה עוד נשאר לי לפני ההפלגה: אירועים שמחכים לתשובה ומשימות פתוחות שלי.
// אם אין מה לעשות, אומרים את זה
const MyTodo = ({ user, events }) => {
  const [todo, setTodo] = useState(null);

  useEffect(() => {
    if (!getToken() || !events) return undefined;
    let alive = true;
    api.get('/tasks')
      .then((tk) => {
        if (!alive) return;
        const today = localDate();
        const waiting = events.filter((e) => !e.isSystem && !e.myRsvp && e.date >= today).length;
        const mine = tk.data.tasks
          .filter((t) => !t.done && t.assignee === tk.data.me)
          .sort((a, b) => a.due.localeCompare(b.due));
        setTodo({ waiting, tasks: mine.length, nextTask: mine[0] || null });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [events]);

  if (!todo) return null;
  const name = firstNameOf(user);
  const nothing = !todo.waiting && !todo.tasks;

  return (
    <section className="todo" aria-labelledby="todo-title">
      <h2 id="todo-title" className="todo__title">{name ? `${name}, מה נשאר לך לפני ההפלגה` : 'מה נשאר לך לפני ההפלגה'}</h2>
      {nothing ? (
        <p className="todo__done">הכול מסודר: אין לך משימות פתוחות, ואין אירועים שמחכים לתשובה.</p>
      ) : (
        <ul className="todo__list">
          {todo.waiting > 0 && (
            <li>
              <Link to="/schedule" className="todo__link">
                <span>{todo.waiting === 1 ? 'אירוע אחד מחכה לאישור הגעה שלך' : `${todo.waiting} אירועים מחכים לאישור הגעה שלך`}</span>
                <span className="todo__count" aria-hidden="true">{todo.waiting}</span>
              </Link>
            </li>
          )}
          {todo.tasks > 0 && (
            <li>
              <Link to="/tasks" className="todo__link">
                <span>{todo.tasks === 1 ? 'משימה פתוחה אחת' : `${todo.tasks} משימות פתוחות`} · הקרובה: {todo.nextTask.title}</span>
                <span className="todo__count" aria-hidden="true">{todo.tasks}</span>
              </Link>
            </li>
          )}
        </ul>
      )}
    </section>
  );
};

const Countdown = () => {
  // שעון אחד משותף לכל הטיימרים. חישוב מיידי כדי שלא יוצגו אפסים בשנייה הראשונה
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const interval = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cruise.target) clearInterval(interval);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const user = useUser();
  const cabin = findCabin(user);
  // הלו"ז של המשתמש: ממנו הטיסה של המשפחה (השרת מחזיר רק את הטיסה של המשפחה שלו) ומה שמחכה לתשובה
  const [events, setEvents] = useState(null);
  const loggedIn = Boolean(user);
  useEffect(() => {
    if (!loggedIn || !getToken()) return undefined;
    let alive = true;
    api.get('/events')
      .then((res) => alive && setEvents(res.data.events))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [loggedIn]);
  // הטיסות שהמשפחה הזינה ב"טיסות ולינה". כשאין שם טיסה להפלגה, הטיימר נשאר על הטיסה מהלו"ז
  const [travel, setTravel] = useState(null);
  useEffect(() => {
    if (!loggedIn || !getToken()) return undefined;
    let alive = true;
    api.get('/travel')
      .then((res) => {
        if (alive) setTravel(res.data.items);
      })
      .catch(() => {
        if (alive) setTravel([]);
      });
    return () => {
      alive = false;
    };
  }, [loggedIn]);
  const travelFlight = countdownFlight(travel, embarkDay.date);
  const flightEvent = events?.find((e) => e.isFlight && (!user?.family || e.family === user.family));
  const myFlight = travelFlight ? fromTravel(travelFlight) : flightEvent ? toFlight(flightEvent) : null;
  const loaded = events && travel;
  const cruiseLeft = split(cruise.target, now);

  return (
    <div>
      <article className="pass" aria-labelledby="pass-title">
        {/* ברקע: האונייה עצמה (אותה תמונה מופיעה עם קרדיט מלא בהמשך הדף, ב"על האודיסי") */}
        <div className="pass__main" style={{ '--pass-photo': `url("${thumb(photos.ship.hero.src, 500)}")` }}>
          <div className="pass__route">
            <span>רומא</span>
            <span className="pass__route-line" aria-hidden="true" />
            <span>הים התיכון</span>
          </div>

          <h1 id="pass-title" className="pass__title">Odyssey of the Seas</h1>
          <p className="pass__subtitle">
            {cruiseLeft.done ? 'אנחנו בים! הפלגה נעימה 🌊' : 'הספירה לאחור להפלגה שלנו כבר התחילה'}
          </p>

          {/* המספרים מתעדכנים כל שנייה - מוסתרים מקוראי מסך, עם סיכום קבוע במקומם */}
          <ul className="timer" aria-hidden="true">
            {units(cruiseLeft).map((u) => (
              <li key={u.label} className="timer__unit">
                <span className="timer__value">{u.value}</span>
                <span className="timer__label">{u.label}</span>
              </li>
            ))}
          </ul>
          <p className="visually-hidden">
            נותרו {cruiseLeft.days} ימים ו-{cruiseLeft.hours} שעות עד ההפלגה.
          </p>
        </div>

        <aside className="pass__stub" aria-label="פרטי ההפלגה">
          <dl>
            <div className="pass__field">
              <dt>תאריך הפלגה</dt>
              <dd>{cruise.dateLabel}</dd>
            </div>
            <div className="pass__field">
              <dt>נמל</dt>
              <dd>Civitavecchia</dd>
            </div>
            <div className="pass__field">
              <dt>אונייה</dt>
              <dd>Odyssey of the Seas</dd>
            </div>
            <div className="pass__field">
              <dt>החדר שלך</dt>
              <dd>{cabin ? [cabin.number, cabin.type].filter(Boolean).join(' · ') : 'ייקבע בהמשך'}</dd>
            </div>
          </dl>
        </aside>
      </article>

      <section className="flights" aria-labelledby="flights-title">
        <h2 id="flights-title" className="flights__title">הטיסה שלך לרומא{myFlight ? ` · ${myFlight.dateLabel}` : ''}</h2>
        {!myFlight && (!user || loaded) && (
          <p className="flights__note">
            {user ? (
              <>לא מצאנו טיסה של המשפחה שלך. <Link to="/travel">אפשר להוסיף אותה ב״טיסות ולינה״</Link></>
            ) : 'התחבר כדי לראות את הטיימר לטיסה שלך.'}
          </p>
        )}
        <div className="flights__grid">
          {[myFlight].filter(Boolean).map((f) => {
            const left = split(f.target, now);
            return (
              <article key={f.id} className="flight flight--mine">
                <header className="flight__head">
                  <div>
                    <h3 className="flight__family">{f.family}</h3>
                    <p className="flight__meta">
                      <span dir="auto">{f.flight}</span> · {f.label}
                    </p>
                  </div>
                </header>

                <p className="flight__times">
                  <span>המראה <strong dir="ltr">{f.departs}</strong></span>
                  <span className="flight__line" aria-hidden="true" />
                  <span>נחיתה <strong dir="ltr">{f.lands}</strong></span>
                </p>

                {left.done ? (
                  <p className="flight__done">נחתו ברומא! 🎉</p>
                ) : (
                  <>
                    <ul className="timer timer--small" aria-hidden="true">
                      {units(left).map((u) => (
                        <li key={u.label} className="timer__unit">
                          <span className="timer__value">{u.value}</span>
                          <span className="timer__label">{u.label}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="visually-hidden">
                      נותרו {left.days} ימים ו-{left.hours} שעות עד הנחיתה של {f.family}.
                    </p>
                  </>
                )}
              </article>
            );
          })}
        </div>
        {myFlight && (
          <p className="flights__note">
            {myFlight.fromTravel ? (
              <>מתוך <Link to="/travel">״טיסות ולינה״</Link>, בשעון המקומי. שינוי שם מעדכן גם את הטיימר.</>
            ) : 'שעות לפי לוח הטיסות הנוכחי, בשעון המקומי. כדאי לוודא מול כרטיס הטיסה.'}
          </p>
        )}
      </section>

      {user && <MyTodo user={user} events={events} />}

      <TravelNow />
      <QuickLinks />
    </div>
  );
};

export default Countdown;
