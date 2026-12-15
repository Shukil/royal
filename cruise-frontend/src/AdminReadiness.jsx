import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from './api';
import { monthText, passportMark } from './passportText';
import { useUser } from './session';
import AdminBack from './AdminBack';

const NO_NET = 'לא הצלחנו לטעון. צריך חיבור לאינטרנט.';

const dateOf = (iso) => new Date(iso).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });

const PREP_TEXT = {
  full: 'נשמר הכול',
  mostly: 'נשמר (בלי חלק מהמפות או התמונות)',
  partial: 'נשמר חלקית',
};

const Mark = ({ ok, children }) => (
  <span className={ok ? 'readiness__ok' : 'readiness__no'}>
    <span aria-hidden="true">{ok ? '✓' : '✗'}</span> {children}
  </span>
);

// "מי מוכן לטיול": לכל אחד מבני המשפחה, האם הפעיל התראות, התקין את האתר כאפליקציה, שמר הכול להפלגה
// ובחר "השאר אותי מחובר", ומי מרשימת החדרים עוד לא נרשם. השרת: routes/readiness.js. רק למנהלים
const AdminReadiness = () => {
  const user = useUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.get('/admin/readiness')
      .then((res) => alive && setData(res.data))
      .catch(() => alive && setError(NO_NET));
    return () => {
      alive = false;
    };
  }, []);

  if (user && !user.isAdmin) return <Navigate to="/" replace />;

  const t = data?.totals;
  const passportNeeded = Boolean(data?.passport?.needed);

  return (
    <div className="page">
      <AdminBack />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">מי מוכן לטיול</h1>
          <p className="card__lead">
            מי כבר הפעיל התראות, התקין את האתר כאפליקציה ושמר את הכול להפלגה, כדי להזכיר למי שעוד לא סיים לפני אוגוסט.
          </p>
        </header>

        <div className="card__body readiness">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {!data && !error && <p className="field__hint">טוען…</p>}

          {t && (
            <p className="admin-summary">
              {t.people} רשומים · {t.push} עם התראות · {t.installed} התקינו · {t.prepared} שמרו להפלגה · {t.longLogin} בחרו &quot;השאר אותי מחובר&quot;
              {passportNeeded && ` · ${t.passportOk} דרכונים בתוקף · ${t.passportRenew} צריכים לחדש`}
            </p>
          )}

          {data && (
            <p className="field__hint">
              הנתונים מתעדכנים כשכל אחד פותח את האתר עם חיבור. כדי להזכיר לכולם, אפשר לשלוח <Link to="/admin/announcements">הודעה לכולם</Link>.
              &quot;השאר אותי מחובר&quot; חשוב כדי שלא יתבקשו להתחבר שוב באמצע הטיול, כשאין אינטרנט.
              {passportNeeded && ` דרכון צריך להיות בתוקף עד ${monthText(data.passport.neededMonth)} לפחות. כל אחד ממלא רק חודש ושנה בצ'ק ליסט האישי.`}
            </p>
          )}

          {data?.notRegistered.length > 0 && (
            <section className="section">
              <h2 className="section__title">עוד לא נרשמו</h2>
              <ul className="readiness__missing">
                {data.notRegistered.map((c) => (
                  <li key={c.cabin}>
                    חדר <span dir="ltr">{c.cabin}</span>: {c.names.join(', ')}
                  </li>
                ))}
              </ul>
              <p className="field__hint">לפי רשימת החדרים. מי שנרשם בשם פרטי אחר יופיע כאן עד שישויך לחדר בדף ניהול המשפחות.</p>
            </section>
          )}

          {data?.families.map((f) => (
            <section className="section" key={f.key || 'none'}>
              <h2 className="section__title">{f.label}</h2>
              {f.people.length === 0 && <p className="field__hint">עוד אף אחד מהמשפחה לא נרשם.</p>}
              <ul className="readiness__list">
                {f.people.map((p) => (
                  <li key={p.id} className="readiness__person">
                    <strong>{p.name}</strong>
                    {p.cabin && <span className="readiness__cabin"> · חדר <span dir="ltr">{p.cabin}</span></span>}
                    <div className="readiness__marks">
                      <Mark ok={p.pushDevices > 0}>התראות{p.pushDevices > 1 ? ` (${p.pushDevices} מכשירים)` : ''}</Mark>
                      <Mark ok={p.installed}>מותקן כאפליקציה</Mark>
                      <Mark ok={p.prepResult === 'full' || p.prepResult === 'mostly'}>
                        {p.prepAt ? `${PREP_TEXT[p.prepResult] || 'נשמר'} ב-${dateOf(p.prepAt)}` : 'שמר להפלגה'}
                      </Mark>
                      <Mark ok={p.longLogin}>השאר אותי מחובר</Mark>
                      {passportNeeded && passportMark(p) && <Mark ok={passportMark(p).ok}>{passportMark(p).text}</Mark>}
                    </div>
                    <span className="field__hint">
                      {p.seenAt ? `פתח/ה את האתר לאחרונה ב-${dateOf(p.seenAt)}` : 'עוד לא פתח/ה את האתר מאז שהדף נוסף'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
};

export default AdminReadiness;
