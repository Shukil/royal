import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from './api';
import { SYNCED, entriesOf, sendOrQueue, useOutbox } from './outbox';
import PassportCheck from './PassportCheck';
import { getToken, useUser } from './session';
import PageTabs from './PageTabs';

const API = '/personal-checklist';

const newId = () => `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const plain = (list) => list.map(({ text, done }) => ({ text, done: Boolean(done) }));

const PersonalChecklist = () => {
  const token = getToken();
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState(token ? 'loading' : 'guest');
  const [error, setError] = useState('');
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const saveSeq = useRef(0);
  // הרשימה כפי שהיא בשרת (מהטעינה או מהשמירה האחרונה), כדי לדעת מה השתנה כשאין חיבור (outbox.js)
  const serverItems = useRef([]);
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  // שינויים שנשמרו בטלפון בלי חיבור ועוד לא נשלחו: הם מה שמוצג
  const pending = entriesOf(useOutbox(), userId).find((e) => e.kind === 'personal');
  const shown = pending ? pending.items : items;

  const handleAuthError = (err) => {
    if (err.response?.status === 401) {
      setStatus('guest');
      return true;
    }
    return false;
  };

  const load = useCallback(() => {
    if (!token) return;
    api.get(API)
      .then((res) => {
        serverItems.current = plain(res.data.items);
        setItems(res.data.items);
        setStatus('ready');
      })
      .catch((err) => {
        if (err.response?.status === 401) setStatus('guest');
        else {
          setError('לא הצלחנו לטעון את הרשימה. נסה לרענן.');
          setStatus('ready');
        }
      });
  }, [token]);

  useEffect(load, [load]);

  // כשהשינויים שחיכו בטלפון נשלחו, מציגים את הרשימה מהשרת
  useEffect(() => {
    const onSynced = (e) => e.detail?.kinds?.includes('personal') && load();
    window.addEventListener(SYNCED, onSynced);
    return () => window.removeEventListener(SYNCED, onSynced);
  }, [load]);

  // עדכון מיידי במסך ושמירה ברקע. בלי חיבור השינוי נשמר בטלפון ונשלח כשהחיבור חוזר.
  // אם השרת דחה את השמירה, טוענים מחדש מהשרת
  const save = async (next) => {
    setItems(next);
    setError('');
    const seq = ++saveSeq.current;
    try {
      const result = await sendOrQueue({
        area: 'personal',
        entry: { kind: 'personal', userId, base: serverItems.current, items: next.map(({ id, text, done }) => ({ id, text, done })) },
        send: (opts) => api.put(API, { items: plain(next) }, opts),
      });
      if (result.response) serverItems.current = plain(result.response.data.items);
    } catch (err) {
      if (handleAuthError(err) || seq !== saveSeq.current) return;
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
      load();
    }
  };

  const toggle = (id) => save(shown.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));

  const addItem = (e) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    save([...shown, { id: newId(), text, done: false }]);
    setNewText('');
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditText(item.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const commitEdit = (e) => {
    e.preventDefault();
    const text = editText.trim();
    if (!text) return;
    save(shown.map((i) => (i.id === editingId ? { ...i, text } : i)));
    cancelEdit();
  };

  const removeItem = (item) => {
    if (!window.confirm(`למחוק את "${item.text}"?`)) return;
    save(shown.filter((i) => i.id !== item.id));
  };

  const resetList = async () => {
    // איפוס מוחק את הרשימה בשרת, ולכן רק עם חיבור ואחרי שהשינויים מהטלפון נשלחו
    if (pending || !navigator.onLine) {
      setError('אפשר לחזור לרשימה המקורית רק עם חיבור לאינטרנט, אחרי שהשינויים מהטלפון נשלחו.');
      return;
    }
    if (!window.confirm('לחזור לרשימה המקורית? כל השינויים והסימונים שלך יימחקו.')) return;
    try {
      const res = await api.delete(API);
      serverItems.current = plain(res.data.items);
      setItems(res.data.items);
      cancelEdit();
    } catch (err) {
      if (!handleAuthError(err)) setError('האיפוס נכשל. נסה שוב.');
    }
  };

  if (status === 'guest') {
    return (
      <div className="page">
        <div className="empty">
          <p>כדי לראות ולערוך את הצ'ק ליסט האישי שלך צריך להתחבר.</p>
          <Link to="/login" className="btn btn--primary">להתחברות</Link>
        </div>
      </div>
    );
  }

  const doneCount = shown.filter((i) => i.done).length;

  return (
    <div className="page">
      <PageTabs group="prep" />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">צ'ק ליסט אישי</h1>
          <p className="card__lead">הרשימה שלך בלבד. אפשר להוסיף, לערוך ולמחוק פריטים, והיא נשמרת בחשבון שלך.</p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {pending && (
            <p className="alert alert--info" role="status">
              🕓 השינויים נשמרו בטלפון ויישלחו לבד כשיהיה חיבור לאינטרנט.
            </p>
          )}

          <PassportCheck />

          <form onSubmit={addItem} className="task-form task-form--single">
            <div className="field">
              <label className="field__label" htmlFor="personal-new">פריט חדש</label>
              <input
                id="personal-new"
                className="input"
                type="text"
                placeholder="מה עוד צריך לארוז?"
                maxLength={200}
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn--gold">הוסף</button>
          </form>

          {status === 'loading' ? (
            <p className="empty" role="status">טוען…</p>
          ) : shown.length === 0 ? (
            <p className="empty">הרשימה ריקה. הוסף פריט ראשון למעלה.</p>
          ) : (
            <>
              <div className="progress">
                <div className="progress__text">
                  <span id="personal-progress-label">מוכנות לאריזה</span>
                  <span>{doneCount} מתוך {shown.length}</span>
                </div>
                <div
                  className="progress__bar"
                  role="progressbar"
                  aria-labelledby="personal-progress-label"
                  aria-valuemin={0}
                  aria-valuemax={shown.length}
                  aria-valuenow={doneCount}
                >
                  <div className="progress__fill" style={{ width: `${(doneCount / shown.length) * 100}%` }} />
                </div>
              </div>

              <ul className="tasks">
                {shown.map((item) =>
                  editingId === item.id ? (
                    <li key={item.id} className="task">
                      <form className="task__edit" onSubmit={commitEdit}>
                        <label className="visually-hidden" htmlFor={`edit-${item.id}`}>עריכת פריט</label>
                        <input
                          id={`edit-${item.id}`}
                          className="input"
                          type="text"
                          maxLength={200}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          onKeyDown={(e) => e.key === 'Escape' && cancelEdit()}
                          autoFocus
                          required
                        />
                        <button type="submit" className="btn btn--primary">שמור</button>
                        <button type="button" className="btn btn--ghost" onClick={cancelEdit}>ביטול</button>
                      </form>
                    </li>
                  ) : (
                    <li key={item.id} className={`task${item.done ? ' is-done' : ''}`}>
                      <input
                        id={`personal-${item.id}`}
                        className="task__check"
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggle(item.id)}
                      />
                      <label htmlFor={`personal-${item.id}`} className="task__label">
                        <span className="task__text">{item.text}</span>
                      </label>
                      <div className="task__actions">
                        <button type="button" className="icon-btn" onClick={() => startEdit(item)} aria-label={`עריכת ${item.text}`}>
                          ✏️
                        </button>
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeItem(item)} aria-label={`מחיקת ${item.text}`}>
                          🗑️
                        </button>
                      </div>
                    </li>
                  ),
                )}
              </ul>
            </>
          )}

          {status === 'ready' && (
            <button type="button" className="link-button checklist-reset" onClick={resetList}>
              חזרה לרשימה המקורית
            </button>
          )}
        </div>
      </article>
    </div>
  );
};

export default PersonalChecklist;
