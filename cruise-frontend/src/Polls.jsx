import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from './api';
import { getToken, useUser } from './session';
import { filledOptions, leaders, myChoices, percentOf, votesText } from './pollsView';

const EMPTY_FORM = { question: '', options: ['', ''], audience: 'all', multi: false };
const MAX_OPTIONS = 6;

const PollForm = ({ hasFamily, onCreated, onCancel }) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setOption = (i, value) => setForm((f) => ({ ...f, options: f.options.map((o, j) => (j === i ? value : o)) }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/polls', { ...form, options: filledOptions(form.options) });
      setForm(EMPTY_FORM);
      onCreated(data.poll);
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו לפתוח את הסקר. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="plan-form poll-form" onSubmit={submit}>
      <label className="field plan-form__wide">
        <span className="field__label">השאלה</span>
        <input
          className="input"
          value={form.question}
          onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
          maxLength={140}
          required
          placeholder="למשל: באיזו מסעדה אוכלים הערב?"
        />
      </label>
      <fieldset className="poll-form__options plan-form__wide">
        <legend className="field__label">תשובות</legend>
        {form.options.map((o, i) => (
          <input
            key={i}
            className="input"
            value={o}
            onChange={(e) => setOption(i, e.target.value)}
            maxLength={60}
            aria-label={`תשובה ${i + 1}`}
            placeholder={`תשובה ${i + 1}`}
          />
        ))}
        {form.options.length < MAX_OPTIONS && (
          <button type="button" className="link-btn" onClick={() => setForm((f) => ({ ...f, options: [...f.options, ''] }))}>
            ＋ עוד תשובה
          </button>
        )}
      </fieldset>
      <label className="poll-form__multi plan-form__wide">
        <input type="checkbox" checked={form.multi} onChange={(e) => setForm((f) => ({ ...f, multi: e.target.checked }))} />
        <span>אפשר לבחור כמה תשובות</span>
      </label>
      {hasFamily && (
        <label className="field">
          <span className="field__label">מי עונה</span>
          <select className="input" value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))}>
            <option value="all">כל המשתתפים</option>
            <option value="family">רק המשפחה שלי</option>
          </select>
        </label>
      )}
      {error && <p className="alert alert--error plan-form__wide" role="alert">{error}</p>}
      <div className="plan-form__actions">
        <button type="submit" className="btn btn--gold btn--sm" disabled={busy}>פתיחת הסקר</button>
        <button type="button" className="btn btn--outline btn--sm" onClick={onCancel} disabled={busy}>ביטול</button>
      </div>
    </form>
  );
};

const PollCard = ({ poll, onChange, onRemove }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const closed = Boolean(poll.closedAt);
  const top = leaders(poll.options);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, 'הפעולה נכשלה. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  const chosen = myChoices(poll);
  const vote = (option) => run(async () => {
    const picked = chosen.includes(option);
    let res;
    if (poll.multi) res = await api.put(`/polls/${poll.id}/vote`, { option, on: !picked });
    else res = picked ? await api.delete(`/polls/${poll.id}/vote`) : await api.put(`/polls/${poll.id}/vote`, { option });
    onChange(res.data.poll);
  });
  // הוספת תשובה לסקר פתוח
  const [newOption, setNewOption] = useState(null);
  const addOption = (e) => {
    e.preventDefault();
    const text = (newOption || '').trim();
    if (!text) return;
    run(async () => {
      onChange((await api.post(`/polls/${poll.id}/options`, { text })).data.poll);
      setNewOption(null);
    });
  };
  const close = () => window.confirm('לסגור את הסקר ולשלוח את התוצאה?')
    && run(async () => onChange((await api.post(`/polls/${poll.id}/close`)).data.poll));
  const remove = () => window.confirm(`למחוק את הסקר "${poll.question}"?`)
    && run(async () => {
      await api.delete(`/polls/${poll.id}`);
      onRemove(poll.id);
    });

  return (
    <li className={`poll${closed ? ' poll--closed' : ''}`}>
      <p className="poll__question">{poll.question}</p>
      <p className="poll__meta">
        <span>{poll.by}</span>
        <span>{poll.audience === 'family' ? 'למשפחה' : 'לכולם'}</span>
        {poll.multi && <span>אפשר לבחור כמה</span>}
        <span>{votesText(poll.total)}</span>
        {closed && <span className="poll__closed">הסקר נסגר</span>}
      </p>
      <ul className="poll__options">
        {poll.options.map((o, i) => {
          const pct = percentOf(o.count, poll.total);
          const mine = chosen.includes(i);
          const lead = closed && top.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                className={`poll__option${mine ? ' poll__option--mine' : ''}${lead ? ' poll__option--lead' : ''}`}
                onClick={() => vote(i)}
                disabled={busy || closed}
                aria-pressed={mine}
                style={{ '--pct': `${pct}%` }}
              >
                <span className="poll__option-text">{mine ? '✓ ' : ''}{lead ? '🏆 ' : ''}{o.text}</span>
                <span className="poll__option-count">{o.count} · {pct}%</span>
              </button>
              {o.voters.length > 0 && <p className="poll__voters">{o.voters.join(', ')}</p>}
            </li>
          );
        })}
      </ul>
      {!closed && poll.canAdd && (newOption === null ? (
        <button type="button" className="link-btn" onClick={() => setNewOption('')} disabled={busy}>＋ להוסיף תשובה</button>
      ) : (
        <form className="poll__add" onSubmit={addOption}>
          <input
            className="input"
            value={newOption}
            onChange={(e) => setNewOption(e.target.value)}
            maxLength={60}
            aria-label="תשובה חדשה"
            placeholder="תשובה חדשה"
            autoFocus
          />
          <button type="submit" className="btn btn--gold btn--sm" disabled={busy || !newOption.trim()}>הוספה</button>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setNewOption(null)} disabled={busy}>ביטול</button>
        </form>
      ))}
      {!closed && (
        <p className="field__hint">
          {poll.multi
            ? 'אפשר לבחור כמה תשובות, ולחיצה נוספת על תשובה מבטלת אותה.'
            : 'אפשר להחליף בחירה, ולחיצה נוספת על אותה תשובה מבטלת אותה.'}
        </p>
      )}
      {poll.canManage && (
        <div className="item-actions">
          {!closed && <button type="button" className="btn btn--gold btn--sm" onClick={close} disabled={busy}>סגירה ושליחת התוצאה</button>}
          <button type="button" className="btn btn--outline btn--sm" onClick={remove} disabled={busy}>מחיקה</button>
        </div>
      )}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </li>
  );
};

// סקרים מהירים: שאלה עם כמה תשובות, לכל המשתתפים או רק למשפחה
const Polls = () => {
  const user = useUser();
  const [polls, setPolls] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!getToken()) return undefined;
    let alive = true;
    api.get('/polls')
      .then(({ data }) => alive && setPolls(data.polls))
      .catch((err) => alive && setError(errorMessage(err, 'לא הצלחנו לטעון את הסקרים. צריך חיבור לאינטרנט.')));
    return () => {
      alive = false;
    };
  }, []);

  if (!getToken()) {
    return (
      <div className="page">
        <article className="card">
          <div className="card__body"><p className="empty"><Link to="/login">התחבר</Link> כדי לראות את הסקרים.</p></div>
        </article>
      </div>
    );
  }

  const replace = (poll) => setPolls((list) => list.map((p) => (p.id === poll.id ? poll : p)));
  const open = (polls || []).filter((p) => !p.closedAt);
  const closed = (polls || []).filter((p) => p.closedAt);

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">סקרים</h1>
          <p className="card__lead">שאלה מהירה לכולם או למשפחה, כמו איפה אוכלים הערב או מתי נפגשים. מי שהפעיל התראות מקבל את הסקר ואת התוצאה לטלפון.</p>
        </header>
        <div className="card__body polls">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {!polls && !error && <p className="empty">טוען…</p>}
          {polls && (
            <>
              {adding ? (
                <PollForm
                  hasFamily={Boolean(user?.family)}
                  onCancel={() => setAdding(false)}
                  onCreated={(poll) => {
                    setPolls((list) => [poll, ...list]);
                    setAdding(false);
                  }}
                />
              ) : (
                <div className="tasks__toolbar">
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => setAdding(true)}>＋ סקר חדש</button>
                </div>
              )}
              {open.length === 0 && !adding && <p className="empty">אין סקרים פתוחים כרגע.</p>}
              {open.length > 0 && (
                <ul className="poll-list">
                  {open.map((p) => <PollCard key={p.id} poll={p} onChange={replace} onRemove={(id) => setPolls((l) => l.filter((x) => x.id !== id))} />)}
                </ul>
              )}
              {closed.length > 0 && (
                <section className="tasks__group" aria-label="סקרים שנסגרו">
                  <h2 className="tasks__title">נסגרו בשבוע האחרון</h2>
                  <ul className="poll-list">
                    {closed.map((p) => <PollCard key={p.id} poll={p} onChange={replace} onRemove={(id) => setPolls((l) => l.filter((x) => x.id !== id))} />)}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </article>
    </div>
  );
};

export default Polls;
