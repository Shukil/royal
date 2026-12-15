import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { errorMessage } from './api';
import { useUser } from './session';
import AdminBack from './AdminBack';

const NO_NET = 'לא הצלחנו לטעון. צריך חיבור לאינטרנט.';

const KIND_LABELS = {
  screen: 'מסך שגיאה',
  chunk: 'דף לא נטען',
  script: 'שגיאה בקוד',
};

const whenOf = (iso) =>
  new Date(iso).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const timesText = (count) => (count === 1 ? 'פעם אחת' : `${count} פעמים`);

// תקלות שקרו באתר אצל בני המשפחה (errorReport.js שולח, routes/clientErrors.js שומר).
// בלי שם ובלי פרט על מי שזה קרה לו, ונמחקות לבד. רק למנהלים
const AdminErrors = () => {
  const user = useUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    api.get('/admin/errors')
      .then((res) => alive && setData(res.data))
      .catch(() => alive && setError(NO_NET));
    return () => {
      alive = false;
    };
  }, []);

  if (user && !user.isAdmin) return <Navigate to="/" replace />;

  const done = (message) => {
    setError('');
    setNotice(message);
  };

  const remove = async (group) => {
    try {
      await api.delete('/admin/errors', { params: { key: group.key } });
      setData((d) => ({ ...d, groups: d.groups.filter((g) => g.key !== group.key), total: d.total - group.count }));
      done('התקלה הוסרה מהרשימה.');
    } catch (err) {
      setError(errorMessage(err, 'ההסרה נכשלה.'));
    }
  };

  const clearAll = async () => {
    if (!window.confirm('למחוק את כל התקלות מהרשימה?')) return;
    try {
      await api.delete('/admin/errors', { params: { all: 1 } });
      setData((d) => ({ ...d, groups: [], total: 0 }));
      done('הרשימה נמחקה.');
    } catch (err) {
      setError(errorMessage(err, 'המחיקה נכשלה.'));
    }
  };

  return (
    <div className="page">
      <AdminBack />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">תקלות באתר</h1>
          <p className="card__lead">
            כשמסך השגיאה מופיע אצל מישהו, או שדף לא נטען, האתר שולח לכאן דיווח קצר. כך אפשר לדעת על תקלה גם אם אף אחד לא סיפר.
          </p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {notice && <p className="alert alert--success" role="status">{notice}</p>}

          {data && (
            <p className="field__hint">
              הדיווחים נשמרים בלי שם ובלי פרט על מי שזה קרה לו (רק הדף, סוג המכשיר וגרסת האתר), ונמחקים לבד אחרי {data.keepDays} ימים.
              דיווח מטלפון בלי אינטרנט מגיע כשהחיבור חוזר.
            </p>
          )}
          {!data && !error && <p className="field__hint">טוען…</p>}
          {data && data.groups.length === 0 && <p className="field__hint">אין תקלות. 🎉</p>}
          {data && data.groups.length > 0 && (
            <>
              <ul className="tasks">
                {data.groups.map((g) => (
                  <li key={g.key} className="task">
                    <div className="task__label">
                      <span className="task__text">
                        <strong>{KIND_LABELS[g.kind] || g.kind}:</strong> <span dir="ltr">{g.message}</span>
                      </span>
                      <span className="task__meta">
                        <span>{timesText(g.count)}</span>
                        <span>לאחרונה {whenOf(g.lastAt)}</span>
                        {g.pages.length > 0 && <span dir="ltr">{g.pages.join(', ')}</span>}
                        {g.devices.length > 0 && <span>{g.devices.join(', ')}</span>}
                        {g.versions.length > 0 && <span>גרסה <span dir="ltr">{g.versions.join(', ')}</span></span>}
                        {g.offline > 0 && <span>{g.offline === g.count ? 'בלי אינטרנט' : `${timesText(g.offline)} בלי אינטרנט`}</span>}
                      </span>
                    </div>
                    <button type="button" className="icon-btn icon-btn--danger" aria-label={`הסרה מהרשימה: ${g.message}`} onClick={() => remove(g)}>
                      🗑️
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn--outline btn--sm" onClick={clearAll}>
                מחיקת כל הרשימה
              </button>
            </>
          )}
        </div>
      </article>
    </div>
  );
};

export default AdminErrors;
