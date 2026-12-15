import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { errorMessage } from './api';
import { useUser } from './session';
import { tripDays } from './tripDays';
import AdminBack from './AdminBack';

const MAX_PHONES = 12;
const NO_NET = 'לא הצלחנו לטעון. צריך חיבור לאינטרנט.';

const whenOf = (iso) =>
  new Date(iso).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const placeOf = (id) => tripDays.find((d) => d.id === id)?.place || id;
const emptyPhone = () => ({ name: '', number: '' });

// הטופס של הפרטים הכלליים, מהנתונים שהשרת החזיר
const formOf = (details) => ({
  shipEmergency: details.shipEmergency,
  portAgents: Object.fromEntries(details.ports.map((id) => [id, details.portAgents[id] || ''])),
  musterStations: Object.fromEntries(details.cabins.map((c) => [c.number, c.musterStation])),
});
const familyFormOf = (family) => ({
  insuranceLine: family?.insuranceLine || '',
  phones: family?.phones?.length ? family.phones : [emptyPhone()],
});

// שאלות שהצ׳אט לא ענה עליהן (נשמרות בלי שם ונמחקות לבד), והפרטים שהצ׳אט משתמש בהם כשהם קיימים.
// רק למנהלים. השרת: routes/helper.js
const AdminHelper = () => {
  const user = useUser();
  const [questions, setQuestions] = useState(null);
  const [details, setDetails] = useState(null);
  const [form, setForm] = useState(null);
  const [familyForm, setFamilyForm] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState('');

  const showDetails = (data) => {
    setDetails(data);
    setForm(formOf(data));
    setFamilyForm(familyFormOf(data.family));
  };

  useEffect(() => {
    let alive = true;
    Promise.all([api.get('/helper/admin/unanswered'), api.get('/helper/admin/details')])
      .then(([q, d]) => {
        if (!alive) return;
        setQuestions(q.data);
        setDetails(d.data);
        setForm(formOf(d.data));
        setFamilyForm(familyFormOf(d.data.family));
      })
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

  const removeQuestion = async (group) => {
    try {
      await api.delete('/helper/admin/unanswered', { params: { key: group.key } });
      setQuestions((q) => ({ ...q, groups: q.groups.filter((g) => g.key !== group.key), total: q.total - group.count }));
      done('השאלה הוסרה מהרשימה.');
    } catch (err) {
      setError(errorMessage(err, 'ההסרה נכשלה.'));
    }
  };

  const clearQuestions = async () => {
    if (!window.confirm('למחוק את כל השאלות מהרשימה?')) return;
    try {
      await api.delete('/helper/admin/unanswered', { params: { all: 1 } });
      setQuestions((q) => ({ ...q, groups: [], total: 0 }));
      done('הרשימה נמחקה.');
    } catch (err) {
      setError(errorMessage(err, 'המחיקה נכשלה.'));
    }
  };

  const saveDetails = async (e) => {
    e.preventDefault();
    setSaving('details');
    try {
      const res = await api.put('/helper/admin/details', form);
      showDetails(res.data);
      done('הפרטים נשמרו. הצ׳אט משתמש בהם מעכשיו.');
    } catch (err) {
      setNotice('');
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    } finally {
      setSaving('');
    }
  };

  const saveFamily = async (e) => {
    e.preventDefault();
    setSaving('family');
    try {
      const res = await api.put('/helper/admin/family', familyForm);
      showDetails(res.data);
      done('הפרטים של המשפחה נשמרו. רק בני המשפחה רואים אותם בצ׳אט.');
    } catch (err) {
      setNotice('');
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    } finally {
      setSaving('');
    }
  };

  const setAgent = (id, value) => setForm((f) => ({ ...f, portAgents: { ...f.portAgents, [id]: value } }));
  const setStation = (number, value) => setForm((f) => ({ ...f, musterStations: { ...f.musterStations, [number]: value } }));
  const setPhone = (i, field, value) =>
    setFamilyForm((f) => ({ ...f, phones: f.phones.map((p, j) => (j === i ? { ...p, [field]: value } : p)) }));
  const addPhone = () => setFamilyForm((f) => ({ ...f, phones: [...f.phones, emptyPhone()] }));
  const removePhone = (i) =>
    setFamilyForm((f) => ({ ...f, phones: f.phones.length > 1 ? f.phones.filter((_, j) => j !== i) : [emptyPhone()] }));

  return (
    <div className="page helper-admin">
      <AdminBack />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">פרטים לצ׳אט</h1>
          <p className="card__lead">
            מה שאלו בצ׳אט של "שאלות מהירות" ולא הייתה לו תשובה, ופרטים שחסרים באתר. כשממלאים פרט, הצ׳אט עונה איתו.
          </p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {notice && <p className="alert alert--success" role="status">{notice}</p>}

          <section className="section">
            <h2 className="section__title">שאלות בלי תשובה</h2>
            {questions && (
              <p className="field__hint">
                השאלות נשמרות בלי שם ובלי פרט על מי ששאל, ונמחקות לבד אחרי {questions.keepDays} ימים.
                מייל ומספר טלפון שנכתבו בשאלה לא נשמרים.
              </p>
            )}
            {!questions && !error && <p className="field__hint">טוען…</p>}
            {questions && questions.groups.length === 0 && <p className="field__hint">אין כרגע שאלות בלי תשובה.</p>}
            {questions && questions.groups.length > 0 && (
              <>
                <ul className="tasks">
                  {questions.groups.map((g) => (
                    <li key={g.key} className="task">
                      <div className="task__label">
                        <span className="task__text">{g.text}</span>
                        <span className="task__meta">
                          <span>{g.count === 1 ? 'נשאלה פעם אחת' : `נשאלה ${g.count} פעמים`}</span>
                          <span>לאחרונה {whenOf(g.lastAt)}</span>
                        </span>
                      </div>
                      <button type="button" className="icon-btn icon-btn--danger" aria-label={`הסרה מהרשימה: ${g.text}`} onClick={() => removeQuestion(g)}>
                        🗑️
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="btn btn--outline btn--sm" onClick={clearQuestions}>
                  מחיקת כל הרשימה
                </button>
              </>
            )}
          </section>

          {form && (
            <form onSubmit={saveDetails} className="section">
              <h2 className="section__title">פרטים לכל הקבוצה</h2>
              <div className="field">
                <label className="field__label" htmlFor="helper-ship">מספר החירום של הספינה</label>
                <input
                  id="helper-ship"
                  className="input"
                  type="tel"
                  dir="ltr"
                  maxLength={24}
                  placeholder="כתוב על הטלפון שבחדר"
                  value={form.shipEmergency}
                  onChange={(e) => setForm((f) => ({ ...f, shipEmergency: e.target.value }))}
                />
              </div>

              <fieldset className="field helper-admin__group">
                <legend className="field__label">סוכן הנמל (מהתוכנייה היומית, Cruise Compass)</legend>
                {details.ports.map((id) => (
                  <div className="field" key={id}>
                    <label className="field__hint" htmlFor={`helper-agent-${id}`}>{placeOf(id)}</label>
                    <input
                      id={`helper-agent-${id}`}
                      className="input"
                      type="tel"
                      dir="ltr"
                      maxLength={24}
                      value={form.portAgents[id]}
                      onChange={(e) => setAgent(id, e.target.value)}
                    />
                  </div>
                ))}
              </fieldset>

              {details.cabins.length > 0 && (
                <fieldset className="field helper-admin__group">
                  <legend className="field__label">תחנת ההתכנסות של כל חדר (כתובה על כרטיס ה-SeaPass)</legend>
                  {details.cabins.map((c) => (
                    <div className="field" key={c.number}>
                      <label className="field__hint" htmlFor={`helper-muster-${c.number}`}>חדר {c.number}</label>
                      <input
                        id={`helper-muster-${c.number}`}
                        className="input"
                        maxLength={40}
                        value={form.musterStations[c.number]}
                        onChange={(e) => setStation(c.number, e.target.value)}
                      />
                    </div>
                  ))}
                </fieldset>
              )}

              <button type="submit" className="btn btn--gold btn--block" disabled={saving === 'details'}>
                {saving === 'details' ? 'שומר…' : 'שמירה'}
              </button>
            </form>
          )}

          {details && !details.family && (
            <section className="section">
              <h2 className="section__title">פרטים של המשפחה</h2>
              <p className="field__hint">החשבון שלך לא משויך למשפחה, אז אין כאן פרטים משפחתיים למלא.</p>
            </section>
          )}

          {details?.family && familyForm && (
            <form onSubmit={saveFamily} className="section">
              <h2 className="section__title">הפרטים של {details.family.label}</h2>
              <p className="field__hint">רק בני {details.family.label} רואים את הפרטים האלה בצ׳אט. מספר הפוליסה לא נשמר כאן.</p>
              <div className="field">
                <label className="field__label" htmlFor="helper-insurance">מוקד ביטוח הנסיעות (24/7)</label>
                <input
                  id="helper-insurance"
                  className="input"
                  type="tel"
                  dir="ltr"
                  maxLength={24}
                  value={familyForm.insuranceLine}
                  onChange={(e) => setFamilyForm((f) => ({ ...f, insuranceLine: e.target.value }))}
                />
              </div>

              <fieldset className="field helper-admin__group">
                <legend className="field__label">טלפונים של בני המשפחה</legend>
                {familyForm.phones.map((p, i) => (
                  <div className="helper-admin__phone" key={i}>
                    <input
                      className="input"
                      aria-label={`שם ${i + 1}`}
                      placeholder="שם"
                      maxLength={30}
                      value={p.name}
                      onChange={(e) => setPhone(i, 'name', e.target.value)}
                    />
                    <input
                      className="input"
                      type="tel"
                      dir="ltr"
                      aria-label={`טלפון ${i + 1}`}
                      placeholder="+972 50 000 0000"
                      maxLength={24}
                      value={p.number}
                      onChange={(e) => setPhone(i, 'number', e.target.value)}
                    />
                    <button type="button" className="icon-btn icon-btn--danger" aria-label={`הסרת טלפון ${i + 1}`} onClick={() => removePhone(i)}>
                      ✕
                    </button>
                  </div>
                ))}
                {familyForm.phones.length < MAX_PHONES && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={addPhone}>+ עוד טלפון</button>
                )}
              </fieldset>

              <button type="submit" className="btn btn--gold btn--block" disabled={saving === 'family'}>
                {saving === 'family' ? 'שומר…' : 'שמירת הפרטים של המשפחה'}
              </button>
            </form>
          )}
        </div>
      </article>
    </div>
  );
};

export default AdminHelper;
