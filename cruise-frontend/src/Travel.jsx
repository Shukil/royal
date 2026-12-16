import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from './api';
import PageTabs from './PageTabs';
import { firstDay } from './tripSchedule';
import { travelLine } from './travel';

// טיסות ולינה: כל משפחה מוסיפה את הטיסות שלה ואת המלון או הדירה לכל לילה, וכולם בטיול רואים
// (routes/travel.js). של המשפחה שלי קודם. עורכים בני המשפחה ומנהלי הטיול.
// מה שנשמר כאן מופיע גם בדף הבית (TravelNow.jsx) ובדף לגיבוי בהדפסה
const LIMITS = { title: 80, from: 60, to: 60, address: 200, confirmation: 40, note: 300 };

const blank = (kind) => ({
  kind, title: '', from: '', to: '', address: '', date: firstDay.date, time: '', endDate: '', endTime: '', confirmation: '', note: '',
});

const TravelForm = ({ initial, onSave, onCancel }) => {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const flight = form.kind === 'flight';

  return (
    <form
      className="plan-form travel-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave(form);
        setBusy(false);
      }}
    >
      <fieldset className="travel-form__kind plan-form__wide">
        <legend className="field__label">מה מוסיפים</legend>
        <label><input type="radio" name="travel-kind" checked={flight} onChange={() => setForm((f) => ({ ...f, kind: 'flight' }))} /> ✈️ טיסה</label>
        <label><input type="radio" name="travel-kind" checked={!flight} onChange={() => setForm((f) => ({ ...f, kind: 'stay' }))} /> 🏨 לינה</label>
      </fieldset>
      <label className="field plan-form__title">
        <span className="field__label">{flight ? 'הטיסה' : 'איפה ישנים'}</span>
        <input className="input" value={form.title} onChange={set('title')} maxLength={LIMITS.title} required placeholder={flight ? 'למשל: אל על LY381' : 'שם המלון או הדירה'} />
      </label>
      {flight ? (
        <>
          <label className="field">
            <span className="field__label">מאיפה</span>
            <input className="input" value={form.from} onChange={set('from')} maxLength={LIMITS.from} placeholder="תל אביב" />
          </label>
          <label className="field">
            <span className="field__label">לאן</span>
            <input className="input" value={form.to} onChange={set('to')} maxLength={LIMITS.to} placeholder="רומא" />
          </label>
        </>
      ) : (
        <label className="field plan-form__wide">
          <span className="field__label">כתובת (לא חובה)</span>
          <input className="input" value={form.address} onChange={set('address')} maxLength={LIMITS.address} />
        </label>
      )}
      <label className="field">
        <span className="field__label">{flight ? 'תאריך הטיסה' : 'כניסה'}</span>
        <input className="input" type="date" value={form.date} onChange={set('date')} required />
      </label>
      <label className="field">
        <span className="field__label">{flight ? 'המראה (שעה מקומית)' : 'שעת כניסה (לא חובה)'}</span>
        <input className="input" type="time" value={form.time} onChange={set('time')} />
      </label>
      {flight ? (
        <label className="field">
          <span className="field__label">נחיתה (שעה מקומית)</span>
          <input className="input" type="time" value={form.endTime} onChange={set('endTime')} />
        </label>
      ) : (
        <label className="field">
          <span className="field__label">יציאה</span>
          <input className="input" type="date" value={form.endDate} min={form.date} onChange={set('endDate')} required />
        </label>
      )}
      <label className="field">
        <span className="field__label">מספר הזמנה (לא חובה)</span>
        <input className="input" dir="ltr" value={form.confirmation} onChange={set('confirmation')} maxLength={LIMITS.confirmation} />
      </label>
      <label className="field plan-form__wide">
        <span className="field__label">הערה (לא חובה)</span>
        <input className="input" value={form.note} onChange={set('note')} maxLength={LIMITS.note} placeholder={flight ? 'למשל: טרמינל 3, מזוודה אחת לכל אחד' : 'למשל: קוד לכניסה, חניה'} />
      </label>
      <div className="plan-form__actions">
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>שמירה</button>
        <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>ביטול</button>
      </div>
    </form>
  );
};

const TravelRow = ({ item, onEdit, onDelete }) => (
  <li className="travel-item">
    <span className="travel-item__icon" aria-hidden="true">{item.kind === 'flight' ? '✈️' : '🏨'}</span>
    <div className="travel-item__body">
      <span className="travel-item__line">{travelLine(item)}</span>
      {(item.confirmation || item.note) && (
        <span className="travel-item__meta">
          {item.confirmation && <>הזמנה: <span dir="ltr">{item.confirmation}</span></>}
          {item.confirmation && item.note && ' · '}
          {item.note}
        </span>
      )}
    </div>
    {item.canEdit && (
      <div className="travel-item__actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onEdit(item)}>עריכה</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onDelete(item)} aria-label={`מחיקת ${item.title}`}>מחיקה</button>
      </div>
    )}
  </li>
);

const Travel = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | { form, id }

  const load = useCallback(() => api.get('/travel')
    .then((res) => setData(res.data))
    .catch((err) => setError(errorMessage(err, 'לא הצלחנו לטעון. צריך חיבור לאינטרנט.'))), []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (form) => {
    setError('');
    try {
      const res = editing.id ? await api.put(`/travel/${editing.id}`, form) : await api.post('/travel', form);
      setData(res.data);
      setEditing(null);
    } catch (err) {
      setError(errorMessage(err, 'השמירה נכשלה. צריך חיבור לאינטרנט.'));
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`למחוק את "${item.title}"?`)) return;
    setError('');
    try {
      setData((await api.delete(`/travel/${item.id}`)).data);
    } catch (err) {
      setError(errorMessage(err, 'המחיקה נכשלה.'));
    }
  };

  const edit = (item) => setEditing({ id: item.id, form: { ...blank(item.kind), ...item } });

  const items = data?.items || [];
  const mine = items.filter((i) => i.mine);
  const others = items.filter((i) => !i.mine);
  const byFamily = others.reduce((acc, i) => {
    const key = i.familyLabel || 'בלי משפחה';
    (acc[key] ||= []).push(i);
    return acc;
  }, {});

  return (
    <div className="page">
      <PageTabs group="prep" />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">טיסות ולינה</h1>
          <p className="card__lead">הטיסות של המשפחה והמקום לישון בכל לילה. כולם בטיול רואים, והם מופיעים גם בדף הבית ובדף לגיבוי בהדפסה.</p>
        </header>
        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {data === null && !error && <p className="field__hint" role="status">טוען…</p>}

          {editing ? (
            <TravelForm key={editing.id || editing.form.kind} initial={editing.form} onSave={save} onCancel={() => setEditing(null)} />
          ) : (
            data && (
              <div className="travel-add">
                <button type="button" className="btn btn--gold btn--sm" onClick={() => setEditing({ id: null, form: blank('flight') })}>＋ טיסה</button>
                <button type="button" className="btn btn--gold btn--sm" onClick={() => setEditing({ id: null, form: blank('stay') })}>＋ לינה</button>
              </div>
            )
          )}

          {data && (
            <section className="section">
              <h2 className="section__title">{data.family ? 'שלנו' : 'שלי'}</h2>
              {mine.length === 0 ? (
                <p className="field__hint">עוד לא נוספו טיסות או לינה. מוסיפים פעם אחת, וכל המשפחה רואה.</p>
              ) : (
                <ul className="travel-list">{mine.map((i) => <TravelRow key={i.id} item={i} onEdit={edit} onDelete={remove} />)}</ul>
              )}
            </section>
          )}

          {Object.entries(byFamily).map(([label, list]) => (
            <section key={label} className="section">
              <h2 className="section__title">{label}</h2>
              <ul className="travel-list">{list.map((i) => <TravelRow key={i.id} item={i} onEdit={edit} onDelete={remove} />)}</ul>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
};

export default Travel;
