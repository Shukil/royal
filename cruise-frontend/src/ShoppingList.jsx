import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from './api';
import { useUser } from './session';
import { SHOP_DAYS, dayName, groupByDay, itemsForDay, newItem, useShoppingList } from './shoppingList';

// רשימת מזכרות וקניות: מה לקנות, למי ובאיזה נמל. רשימה אישית, שרק אתה רואה.
// ביום של כל נמל, מה שצריך לקנות בו מופיע גם במסך "היום" (TodayShopping)
const MAX_TEXT = 120;
const MAX_FOR = 60;

const ItemRow = ({ item, onToggle, onRemove, showDay = false }) => (
  <li className={`task${item.bought ? ' is-done' : ''}`}>
    <input id={`shop-${item.id}`} className="task__check" type="checkbox" checked={item.bought} onChange={() => onToggle(item)} />
    <label htmlFor={`shop-${item.id}`} className="task__label">
      <span className="task__text">{item.text}</span>
      {(item.forWhom || showDay) && (
        <span className="shopping__meta">
          {item.forWhom && <>🎁 ל{item.forWhom}</>}
          {item.forWhom && showDay && item.day && ' · '}
          {showDay && item.day && dayName(item.day)}
        </span>
      )}
    </label>
    {onRemove && (
      <div className="task__actions">
        <button type="button" className="icon-btn icon-btn--danger" onClick={() => onRemove(item)} aria-label={`מחיקת ${item.text}`}>
          🗑️
        </button>
      </div>
    )}
  </li>
);

const ShoppingList = () => {
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const { items, loaded, pending, save } = useShoppingList(userId);
  const [text, setText] = useState('');
  const [forWhom, setForWhom] = useState('');
  const [day, setDay] = useState('');
  const [error, setError] = useState('');

  if (!userId) {
    return (
      <div className="page">
        <article className="card">
          <div className="card__body"><p className="empty"><Link to="/login">התחבר</Link> כדי לראות את רשימת המזכרות.</p></div>
        </article>
      </div>
    );
  }

  const run = (next) => {
    setError('');
    save(next).catch((err) => {
      // בלי חיבור השינוי מחכה בטלפון. שגיאה מהשרת (למשל טקסט ארוך מדי) מוצגת
      if (err.response) setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    });
  };

  const add = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    run([...items, newItem({ text, forWhom, day })]);
    setText('');
    setForWhom('');
  };
  const toggle = (item) => run(items.map((i) => (i.id === item.id ? { ...i, bought: !i.bought } : i)));
  const remove = (item) => window.confirm(`למחוק את "${item.text}"?`) && run(items.filter((i) => i.id !== item.id));
  const left = items.filter((i) => !i.bought).length;

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">מזכרות וקניות</h1>
          <p className="card__lead">
            מה לקנות, למי ובאיזה נמל. הרשימה שלך בלבד, ונשמרת גם בטלפון כך שהיא עובדת בלי אינטרנט.
            ביום של כל נמל, מה שצריך לקנות בו מופיע גם במסך "היום".
          </p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {pending && (
            <p className="alert alert--info" role="status">🕓 השינויים נשמרו בטלפון ויישלחו לבד כשיהיה חיבור לאינטרנט.</p>
          )}

          <form onSubmit={add} className="shopping__form">
            <div className="field">
              <label className="field__label" htmlFor="shop-text">מה לקנות</label>
              <input id="shop-text" className="input" type="text" maxLength={MAX_TEXT} placeholder="למשל: מגנט עם כיפה כחולה" value={text} onChange={(e) => setText(e.target.value)} required />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="shop-for">למי (לא חובה)</label>
              <input id="shop-for" className="input" type="text" maxLength={MAX_FOR} placeholder="למשל: סבתא" value={forWhom} onChange={(e) => setForWhom(e.target.value)} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="shop-day">איפה</label>
              <select id="shop-day" className="input" value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="">בכל מקום</option>
                {SHOP_DAYS.map((d) => <option key={d.id} value={d.id}>{dayName(d.id)}</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn--gold">הוסף</button>
          </form>

          {!loaded ? (
            <p className="empty" role="status">טוען…</p>
          ) : items.length === 0 ? (
            <p className="empty">הרשימה ריקה. אפשר להתחיל עם מתנה למי שנשאר בבית.</p>
          ) : (
            <>
              <p className="shopping__count">נשארו לקנות {left} מתוך {items.length}</p>
              {groupByDay(items).map((g) => (
                <section key={g.id || 'any'} className="shopping__group" aria-label={g.title}>
                  <h2 className="shopping__title">{g.title}</h2>
                  <ul className="tasks">
                    {g.items.map((i) => <ItemRow key={i.id} item={i} onToggle={toggle} onRemove={remove} />)}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>
      </article>
    </div>
  );
};

// במסך "היום": מה שנשאר לקנות היום, ומה שמתאים לכל מקום
export const TodayShopping = ({ day, preview }) => {
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const { items, save } = useShoppingList(userId);
  if (day.sea) return null;
  const list = itemsForDay(items, day.id);
  if (!list.length) return null;
  const toggle = (item) => save(items.map((i) => (i.id === item.id ? { ...i, bought: !i.bought } : i))).catch(() => {});

  return (
    <section className="today__section" aria-labelledby="today-shopping">
      <h2 id="today-shopping" className="today__subtitle">לקנות היום</h2>
      <ul className="tasks">
        {list.map((i) => <ItemRow key={i.id} item={i} onToggle={preview ? () => {} : toggle} showDay={false} />)}
      </ul>
      <p className="today__empty"><Link to="/shopping">לכל הרשימה</Link></p>
    </section>
  );
};

export default ShoppingList;
