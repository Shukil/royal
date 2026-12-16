import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import AuthShell from './AuthShell';
import api, { errorMessage } from './api';
import { saveUser, useToken, useUser } from './session';
import { switchTrip } from './tripSwitch';

// קישור הזמנה לטיול: /join?code=... (הקישור שמנהל הטיול מעתיק, Profile.jsx ו-MyTrips.jsx).
// מי שכבר רשום לאתר מצטרף לטיול בלחיצה, וממשיך עם אותו חשבון בכל הטיולים שלו.
// מי שעוד לא נרשם בוחר בין הרשמה עם הקוד לבין התחברות (ואז חוזר לכאן)
const Join = () => {
  const location = useLocation();
  const user = useUser();
  const token = useToken();
  const code = new URLSearchParams(location.search).get('code') || '';
  const [joined, setJoined] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || !token) {
    const back = `${location.pathname}${location.search}`;
    return (
      <AuthShell>
        <div className="card__body">
          <h1 className="auth__title">הוזמנת לטיול</h1>
          <p>כדי להצטרף צריך חשבון באתר. מי שכבר נרשם לטיול אחר מתחבר עם אותו חשבון.</p>
          <div className="join__actions">
            <Link to={`/register?code=${encodeURIComponent(code)}`} className="btn btn--primary btn--block">הרשמה עם קוד ההזמנה</Link>
            <Link to="/login" state={{ from: back }} className="btn btn--outline btn--block">כבר יש לי חשבון: התחברות</Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  const join = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/trips/join', { code });
      setJoined(data);
      const me = await api.get('/auth/me').catch(() => null);
      if (me) saveUser(me.data.user);
    } catch (err) {
      setError(errorMessage(err, 'ההצטרפות נכשלה. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  const goToTrip = async () => {
    setBusy(true);
    try {
      await switchTrip(joined.trip);
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err, 'המעבר לטיול נכשל. צריך חיבור לאינטרנט.'));
    }
  };

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">הצטרפות לטיול</h1>
          <p className="card__lead">אותו חשבון לכל הטיולים שלך. כל טיול עם הלו״ז, המשימות והיומן שלו.</p>
        </header>
        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {!code && (
            <p>
              בקישור אין קוד הזמנה. אפשר להקליד את הקוד בדף <Link to="/trips">הטיולים שלי</Link>.
            </p>
          )}
          {code && !joined && (
            <>
              <p>
                קוד ההזמנה: <span className="fact__ltr" dir="ltr">{code}</span>
              </p>
              <button type="button" className="btn btn--gold btn--block" onClick={join} disabled={busy}>
                {busy ? 'מצטרפים…' : 'להצטרף לטיול'}
              </button>
            </>
          )}
          {joined && (
            <>
              <p className="alert alert--success" role="status">
                {joined.added ? `הצטרפת ל"${joined.trip.name}"` : `כבר היית חבר/ה ב"${joined.trip.name}"`}
                {/* קישור של משפחה מכניס ישר אליה */}
                {joined.family ? `, ב${joined.family}.` : '.'}
              </p>
              <button type="button" className="btn btn--primary btn--block" onClick={goToTrip} disabled={busy}>
                לעבור ל"{joined.trip.name}"
              </button>
              <p className="field__hint">אפשר לעבור בין הטיולים בכל רגע מהתפריט או מ<Link to="/trips">הטיולים שלי</Link>.</p>
            </>
          )}
        </div>
      </article>
    </div>
  );
};

export default Join;
