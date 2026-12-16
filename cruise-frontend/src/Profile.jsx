import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from './api';
import { clearSession, saveToken, useUser } from './session';
import { shownTrip } from './tripSelection';
import InviteShare from './InviteShare';
import { readTextSize, setTextSize, TEXT_SIZES } from './textSize';
import BirthdaySetting from './BirthdaySetting';

// הפרטים שלי והחלפת סיסמה. את השם לא משנים כאן, כי השם הפרטי קובע את החדר ושם המשפחה את המשפחה
const Profile = () => {
  const user = useUser();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [loading, setLoading] = useState(false);
  const [textSize, setTextSizeState] = useState(readTextSize);
  const [verify, setVerify] = useState({ sending: false, message: '', error: false });

  // שליחה חוזרת של מייל האימות (מי שנרשם ועוד לא לחץ על הקישור)
  const resendVerification = async () => {
    setVerify({ sending: true, message: '', error: false });
    try {
      const res = await api.post('/auth/resend-verification');
      setVerify({ sending: false, message: res.data.message, error: false });
    } catch (err) {
      setVerify({ sending: false, message: errorMessage(err, 'השליחה נכשלה. צריך חיבור לאינטרנט.'), error: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDone('');
    if (password !== confirm) {
      setError('הסיסמאות החדשות אינן תואמות');
      return;
    }
    setLoading(true);
    try {
      const res = await api.put('/auth/password', { currentPassword: current, newPassword: password });
      // הטוקן הישן כבר לא תקף, אז המכשיר הזה ממשיך עם הטוקן החדש
      saveToken(res.data.token);
      setDone(res.data.message);
      setCurrent('');
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(errorMessage(err, 'החלפת הסיסמה נכשלה. נסה שוב.'));
    } finally {
      setLoading(false);
    }
  };

  // התנתקות מכל המכשירים (למשל אחרי שטלפון אבד), כולל המכשיר הזה
  const logoutEverywhere = async () => {
    if (!window.confirm('להתנתק מכל המכשירים, כולל המכשיר הזה? בכל מכשיר יהיה צריך להתחבר מחדש.')) return;
    try {
      await api.post('/auth/logout-all');
      clearSession();
    } catch (err) {
      setError(errorMessage(err, 'ההתנתקות נכשלה. צריך חיבור לאינטרנט.'));
    }
  };

  if (!user) {
    return (
      <div className="page">
        <div className="empty">
          <p>כדי לראות את הפרופיל צריך להתחבר.</p>
          <Link to="/login" className="btn btn--primary">להתחברות</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">הפרופיל שלי</h1>
          <p className="card__lead">הפרטים שלך באתר, גודל הטקסט והחלפת סיסמה.</p>
        </header>

        <div className="card__body">
          <p className="alert alert--info">
            ⬇️ לפני העלייה לספינה: <Link to="/prepare">להתכונן להפלגה</Link> שומר בטלפון את כל מה שצריך בלי אינטרנט.
          </p>

          <section className="section">
            <h2 className="section__title">הפרטים שלי</h2>
            <dl className="facts">
              <div className="fact">
                <dt>שם</dt>
                <dd>{user.name}</dd>
              </div>
              <div className="fact fact--wide">
                <dt>אימייל</dt>
                <dd className="fact__ltr" dir="ltr">{user.email}</dd>
              </div>
              {user.emailVerified === false && (
                <div className="fact fact--wide">
                  <dt>אימות המייל</dt>
                  <dd>
                    <p className="field__hint">עוד לא אישרת את הקישור ששלחנו למייל בהרשמה. האימות מוודא שהמייל שלך, כדי ששחזור סיסמה יגיע אליך.</p>
                    <button type="button" className="btn btn--outline" onClick={resendVerification} disabled={verify.sending}>
                      {verify.sending ? 'שולחים…' : 'לשלוח שוב את מייל האימות'}
                    </button>
                    {verify.message && (
                      <p className={verify.error ? 'alert alert--error' : 'alert alert--success'} role={verify.error ? 'alert' : 'status'}>{verify.message}</p>
                    )}
                  </dd>
                </div>
              )}
              <div className="fact">
                <dt>חדר</dt>
                <dd>{user.cabinNumber || 'לא שויך'}</dd>
              </div>
              <div className="fact">
                <dt>משפחה</dt>
                <dd>{user.familyLabel || 'לא משויך למשפחה'}</dd>
              </div>
              {user.inviteCode && (
                <div className="fact fact--wide">
                  <dt>{shownTrip(user) ? `קוד הזמנה ל${shownTrip(user).name}` : 'קוד הרשמה לבני משפחה'}</dt>
                  <dd className="fact__row">
                    <span className="fact__ltr" dir="ltr">{user.inviteCode}</span>
                    {/* קישור הזמנה לטיול שמוצג: מי שעוד לא רשום עובר להרשמה עם הקוד, ומי שכבר רשום מצטרף (Join.jsx) */}
                    <InviteShare code={user.inviteCode} name={shownTrip(user)?.name} start={shownTrip(user)?.start} end={shownTrip(user)?.end} />
                  </dd>
                </div>
              )}
            </dl>
            <p className="field__hint">
              החדר נקבע לפי השם הפרטי והמשפחה לפי שם המשפחה. אם משהו כאן לא נכון, כדאי לפנות למארגני הטיול.
            </p>
          </section>

          <BirthdaySetting />

          <section className="section">
            <h2 className="section__title">גודל הטקסט</h2>
            <div className="text-size" role="group" aria-label="גודל הטקסט באתר">
              {TEXT_SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`btn btn--sm ${textSize === s.id ? 'btn--primary' : 'btn--outline'} text-size__${s.id}`}
                  aria-pressed={textSize === s.id}
                  onClick={() => setTextSizeState(setTextSize(s.id))}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="field__hint">כל האתר גדל, גם התפריט והצ׳אט. נשמר בטלפון הזה בלבד, אז בכל מכשיר אפשר לבחור אחרת.</p>
          </section>

          {user.hasPassword === false ? (
            <section className="section">
              <h2 className="section__title">סיסמה</h2>
              {error && <p className="alert alert--error" role="alert">{error}</p>}
              {/* נרשמו עם גוגל: אין סיסמה להחליף. "שכחתי סיסמה" שולח קישור למייל, וכך יוצרים סיסמה ראשונה */}
              <p className="field__hint">
                נרשמת עם חשבון גוגל, ומתחברים בכפתור של גוגל. אם תרצה להתחבר גם עם מייל וסיסמה, אפשר ליצור סיסמה בדף{' '}
                <Link to="/forgot-password">שכחתי סיסמה</Link>: נשלח קישור אל {user.email}.
              </p>
            </section>
          ) : (
            <section className="section">
              <h2 className="section__title">החלפת סיסמה</h2>
              <form onSubmit={handleSubmit}>
                {error && <p className="alert alert--error" role="alert">{error}</p>}
                {done && <p className="alert alert--success" role="status">{done}</p>}

                <div className="field">
                  <label className="field__label" htmlFor="profile-current">הסיסמה הנוכחית</label>
                  <input
                    id="profile-current"
                    className="input"
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field__label" htmlFor="profile-password">סיסמה חדשה</label>
                  <input
                    id="profile-password"
                    className="input"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    aria-describedby="profile-password-hint"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength="8"
                  />
                  <span id="profile-password-hint" className="field__hint">
                    לפחות 8 תווים. אחרי ההחלפה כל שאר המכשירים שלך יתנתקו.
                  </span>
                </div>

                <div className="field">
                  <label className="field__label" htmlFor="profile-confirm">אימות הסיסמה החדשה</label>
                  <input
                    id="profile-confirm"
                    className="input"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength="8"
                  />
                </div>

                <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
                  {loading ? 'שומר…' : 'החלפת הסיסמה'}
                </button>
              </form>
            </section>
          )}

          <section className="section">
            <h2 className="section__title">התנתקות מכל המכשירים</h2>
            <p className="field__hint">
              אם טלפון אבד, או שהתחברת במכשיר של מישהו אחר: מנתק את כל המכשירים שמחוברים לחשבון, כולל אלה עם "השאר אותי מחובר".
            </p>
            <button type="button" className="btn btn--outline btn--block" onClick={logoutEverywhere}>
              🚪 התנתקות מכל המכשירים
            </button>
          </section>
        </div>
      </article>
    </div>
  );
};

export default Profile;
