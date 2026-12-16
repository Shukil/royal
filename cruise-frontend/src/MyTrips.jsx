import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from './api';
import { saveUser, useUser } from './session';
import { dateRangeLabel } from './tripSchedule';
import { shownTrip } from './tripSelection';
import InviteShare from './InviteShare';
import { switchTrip } from './tripSwitch';
import { waitingParts } from './tripWaiting';

// "הטיולים שלי": כל הטיולים שהמשתמש חבר בהם (routes/trips.js בשרת), מעבר ביניהם, הצטרפות לטיול
// נוסף עם קוד הזמנה, פתיחה של טיול חדש (כל אחד יכול, ונעשה מנהל הטיול), עריכה וקוד ההזמנה של כל טיול שהוא מנהל. טיול שהסתיים עובר לארכיון, ומשם אפשר
// לפתוח את יומן הזיכרונות ואת ספר הזיכרונות שלו
const TripRow = ({ trip, current, busy, siteAdmin, onSwitch, onNewCode }) => {
  const dates = trip.start && trip.end ? dateRangeLabel(trip.start, trip.end) : '';

  return (
    <li className="my-trip">
      <div className="my-trip__head">
        <strong className="my-trip__name">{trip.name}</strong>
        {current && <span className="plan-badge plan-badge--ok">מוצג עכשיו</span>}
        {trip.admin && <span className="plan-badge">מנהל/ת</span>}
      </div>
      {dates && <span className="my-trip__dates" dir="ltr">{dates}</span>}
      {/* מה מחכה לי בטיול: ימים עד הטיול, סקרים בלי הצבעה שלי ומשימות עליי (tripWaiting.js) */}
      {waitingParts(trip).length > 0 && <p className="my-trip__waiting">{waitingParts(trip).join(' · ')}</p>}

      <div className="my-trip__actions">
        {trip.archived ? (
          <>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => onSwitch(trip, '/journal')} disabled={busy}>יומן הזיכרונות</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => onSwitch(trip, '/journal/book')} disabled={busy}>ספר הזיכרונות</button>
          </>
        ) : (
          !current && <button type="button" className="btn btn--primary btn--sm" onClick={() => onSwitch(trip, '/')} disabled={busy}>לעבור לטיול הזה</button>
        )}
        {/* מנהל הטיול עורך את הימים, הערים ומספרי החירום. את ההפלגה עורכים רק מנהלי האתר */}
        {trip.admin && !trip.archived && (!trip.primary || siteAdmin) && (
          <Link className="btn btn--outline btn--sm" to={`/admin/trips?edit=${trip.id}`}>עריכת הטיול</Link>
        )}
      </div>

      {trip.inviteCode && !trip.archived && (
        <div className="my-trip__invite">
          <span>קוד הזמנה: <span className="fact__ltr" dir="ltr">{trip.inviteCode}</span></span>
          <InviteShare code={trip.inviteCode} name={trip.name} start={trip.start} end={trip.end} />
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNewCode(trip)} disabled={busy}>קוד חדש</button>
        </div>
      )}
    </li>
  );
};

const MyTrips = () => {
  const user = useUser();
  const [trips, setTrips] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const current = shownTrip(user);

  const load = useCallback(() => api.get('/trips')
    .then((res) => setTrips(res.data.trips))
    .catch((err) => setError(errorMessage(err, 'לא הצלחנו לטעון את הטיולים. צריך חיבור לאינטרנט.'))), []);

  useEffect(() => {
    load();
  }, [load]);

  const onSwitch = async (trip, to) => {
    setBusy(true);
    setError('');
    try {
      await switchTrip(trip, { to });
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err, 'בלי אינטרנט אפשר לעבור רק לטיול שכבר נפתח במכשיר הזה.'));
    }
  };

  const onNewCode = async (trip) => {
    if (!window.confirm(`ליצור קוד הזמנה חדש ל"${trip.name}"? הקוד והקישור הקודמים יפסיקו לעבוד, ומי שכבר הצטרף נשאר בטיול.`)) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/trips/invite', null, { params: { trip: trip.id } });
      setTrips((list) => list.map((t) => (t.id === trip.id ? { ...t, inviteCode: data.inviteCode } : t)));
      setNotice(`יש קוד הזמנה חדש ל"${trip.name}".`);
      if (trip.id === current?.id) {
        const me = await api.get('/auth/me').catch(() => null);
        if (me) saveUser(me.data.user);
      }
    } catch (err) {
      setError(errorMessage(err, 'החלפת הקוד נכשלה. נסה שוב.'));
    } finally {
      setBusy(false);
    }
  };

  const join = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post('/trips/join', { code: code.trim() });
      setNotice(data.added ? `הצטרפת ל"${data.trip.name}". אפשר לעבור אליו מהרשימה.` : `כבר היית חבר/ה ב"${data.trip.name}".`);
      setCode('');
      await load();
      const me = await api.get('/auth/me').catch(() => null);
      if (me) saveUser(me.data.user);
    } catch (err) {
      setError(errorMessage(err, 'ההצטרפות נכשלה. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  const active = (trips || []).filter((t) => !t.archived);
  const archived = (trips || []).filter((t) => t.archived);
  const row = (t) => (
    <TripRow key={t.id} trip={t} current={t.id === current?.id} busy={busy} siteAdmin={Boolean(user?.isSiteAdmin)} onSwitch={onSwitch} onNewCode={onNewCode} />
  );

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">הטיולים שלי</h1>
          <p className="card__lead">כל טיול עם הלו״ז, המשימות, הצ׳ק ליסטים והיומן שלו. אותו חשבון לכולם.</p>
        </header>
        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {notice && <p className="alert alert--success" role="status">{notice}</p>}

          <section className="section">
            <h2 className="section__title">טיולים פעילים</h2>
            {trips === null && !error && <p className="field__hint">טוען…</p>}
            {trips !== null && active.length === 0 && <p className="field__hint">אין כרגע טיול פעיל.</p>}
            {active.length > 0 && <ul className="my-trips">{active.map(row)}</ul>}
          </section>

          <section className="section">
            <h2 className="section__title">פתיחת טיול חדש</h2>
            <p className="field__hint">מארגנים טיול משלכם? פותחים אותו כאן, ממלאים את הימים ושולחים למשתתפים את קוד ההזמנה.</p>
            <Link className="btn btn--outline" to="/admin/trips?new=1">＋ פתיחת טיול חדש</Link>
          </section>

          <section className="section">
            <h2 className="section__title">הצטרפות לטיול נוסף</h2>
            <form className="my-trips__join" onSubmit={join}>
              <div className="field">
                <label className="field__label" htmlFor="join-code">קוד הזמנה</label>
                <input
                  id="join-code"
                  className="input"
                  dir="ltr"
                  autoComplete="off"
                  maxLength={40}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <span className="field__hint">את הקוד מקבלים ממי שמארגן את הטיול.</span>
              </div>
              <button type="submit" className="btn btn--gold" disabled={busy || !code.trim()}>להצטרף</button>
            </form>
          </section>

          {archived.length > 0 && (
            <section className="section">
              <h2 className="section__title">טיולים שהסתיימו</h2>
              <p className="field__hint">היומן וספר הזיכרונות של כל טיול נשמרים גם אחרי שהוא נגמר.</p>
              <ul className="my-trips">{archived.map(row)}</ul>
            </section>
          )}

          <p className="field__hint">
            הפרטים שלך בכל טיול (חדר ומשפחה) מופיעים ב<Link to="/profile">פרופיל</Link> כשהטיול מוצג.
          </p>
        </div>
      </article>
    </div>
  );
};

export default MyTrips;
