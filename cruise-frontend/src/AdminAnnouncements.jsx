import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { errorMessage } from './api';
import { useUser } from './session';
import AdminBack from './AdminBack';

const HOUR_LABELS = { 2: 'שעתיים', 6: '6 שעות', 12: '12 שעות', 24: 'יום', 48: 'יומיים', 72: '3 ימים' };
const MAX_TEXT = 300;

const whenOf = (iso) =>
  new Date(iso).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// עריכת הודעה פעילה: הטקסט, זמן הצגה חדש (לא חובה), והאם לשלוח שוב התראה לטלפון
const EditForm = ({ announcement, hours, onSaved, onCancel }) => {
  const [text, setText] = useState(announcement.text);
  const [duration, setDuration] = useState('');
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.put(`/announcements/${announcement.id}`, {
        text,
        hours: duration ? Number(duration) : null,
        notify: push,
      });
      onSaved(res.data.announcement, push);
    } catch (err) {
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="announcement-edit">
      <label className="visually-hidden" htmlFor={`ann-edit-${announcement.id}`}>עריכת ההודעה</label>
      <textarea
        id={`ann-edit-${announcement.id}`}
        className="input textarea"
        rows={3}
        maxLength={MAX_TEXT}
        value={text}
        onChange={(e) => setText(e.target.value)}
        required
        autoFocus
      />
      <span className="field__hint">{text.length}/{MAX_TEXT}</span>
      <div className="field">
        <label className="field__label" htmlFor={`ann-edit-hours-${announcement.id}`}>להציג</label>
        <select id={`ann-edit-hours-${announcement.id}`} className="input" value={duration} onChange={(e) => setDuration(e.target.value)}>
          <option value="">עד {whenOf(announcement.until)}, בלי שינוי</option>
          {hours.map((h) => <option key={h} value={h}>עוד {HOUR_LABELS[h] || `${h} שעות`} מעכשיו</option>)}
        </select>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
        <span>לשלוח שוב התראה לטלפון עם ההודעה המעודכנת</span>
      </label>
      {error && <p className="alert alert--error" role="alert">{error}</p>}
      <div className="item-actions">
        <button type="submit" className="btn btn--gold btn--sm" disabled={busy}>{busy ? 'שומר…' : 'שמירה'}</button>
        <button type="button" className="btn btn--outline btn--sm" onClick={onCancel} disabled={busy}>ביטול</button>
      </div>
    </form>
  );
};

// הודעה לכולם: מופיעה בראש האתר אצל כל המשתתפים (AnnouncementBanner.jsx),
// ונשלחת כהתראה לטלפון למי שהפעיל התראות. רק למנהלים
const AdminAnnouncements = () => {
  const user = useUser();
  const [list, setList] = useState([]);
  const [hours, setHours] = useState([]);
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(12);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get('/announcements')
      .then((res) => {
        if (!alive) return;
        setList(res.data.announcements);
        setHours(res.data.hours);
      })
      .catch(() => alive && setError('לא הצלחנו לטעון את ההודעות. צריך חיבור לאינטרנט.'));
    return () => {
      alive = false;
    };
  }, []);

  if (user && !user.isAdmin) return <Navigate to="/" replace />;

  const publish = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSending(true);
    try {
      const res = await api.post('/announcements', { text, hours: Number(duration) });
      setList((l) => [res.data.announcement, ...l]);
      setText('');
      setNotice('ההודעה פורסמה. היא מופיעה עכשיו בראש האתר אצל כולם.');
    } catch (err) {
      setError(errorMessage(err, 'הפרסום נכשל. נסה שוב.'));
    } finally {
      setSending(false);
    }
  };

  const remove = async (a) => {
    if (!window.confirm('להסיר את ההודעה? היא תיעלם אצל כולם.')) return;
    try {
      await api.delete(`/announcements/${a.id}`);
      setList((l) => l.filter((x) => x.id !== a.id));
      setNotice('ההודעה הוסרה.');
    } catch (err) {
      setError(errorMessage(err, 'ההסרה נכשלה.'));
    }
  };

  return (
    <div className="page">
      <AdminBack />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">הודעה לכולם</h1>
          <p className="card__lead">
            ההודעה מופיעה בראש האתר אצל כל המשתתפים, ונשלחת כהתראה לטלפון למי שהפעיל התראות.
          </p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {notice && <p className="alert alert--success" role="status">{notice}</p>}

          <form onSubmit={publish} className="section">
            <div className="field">
              <label className="field__label" htmlFor="ann-text">ההודעה</label>
              <textarea
                id="ann-text"
                className="input textarea"
                rows={3}
                maxLength={MAX_TEXT}
                placeholder="למשל: נפגשים בלובי בסיפון 5 ב-8:00 לפני הירידה לנמל"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
              />
              <span className="field__hint">{text.length}/{MAX_TEXT}</span>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="ann-hours">להציג במשך</label>
              <select id="ann-hours" className="input" value={duration} onChange={(e) => setDuration(e.target.value)}>
                {hours.map((h) => <option key={h} value={h}>{HOUR_LABELS[h] || `${h} שעות`}</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn--gold btn--block" disabled={sending || !hours.length}>
              {sending ? 'מפרסם…' : '📢 פרסום לכולם'}
            </button>
          </form>

          <section className="section">
            <h2 className="section__title">הודעות פעילות</h2>
            {list.length === 0 ? (
              <p className="field__hint">אין כרגע הודעות פעילות.</p>
            ) : (
              <ul className="tasks">
                {list.map((a) => (editing === a.id ? (
                  <li key={a.id} className="task task--editing">
                    <EditForm
                      announcement={a}
                      hours={hours}
                      onCancel={() => setEditing(null)}
                      onSaved={(updated, pushed) => {
                        setList((l) => l.map((x) => (x.id === updated.id ? updated : x)));
                        setEditing(null);
                        setError('');
                        setNotice(pushed ? 'ההודעה עודכנה ונשלחה שוב כהתראה.' : 'ההודעה עודכנה אצל כולם, בלי התראה חדשה.');
                      }}
                    />
                  </li>
                ) : (
                  <li key={a.id} className="task">
                    <div className="task__label">
                      <span className="task__text">{a.text}</span>
                      <span className="task__meta">
                        <span>{a.by} · {whenOf(a.createdAt)}</span>
                        {a.editedAt && <span>נערכה {whenOf(a.editedAt)}</span>}
                        <span>מוצגת עד {whenOf(a.until)}</span>
                      </span>
                    </div>
                    <div className="task__actions">
                      <button type="button" className="icon-btn" aria-label="עריכת ההודעה" onClick={() => setEditing(a.id)}>
                        ✏️
                      </button>
                      <button type="button" className="icon-btn icon-btn--danger" aria-label="הסרת ההודעה" onClick={() => remove(a)}>
                        🗑️
                      </button>
                    </div>
                  </li>
                )))}
              </ul>
            )}
          </section>
        </div>
      </article>
    </div>
  );
};

export default AdminAnnouncements;
