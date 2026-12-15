import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from './api';
import { useUser } from './session';
import { SHOP_DAYS, dayName, groupByDay, itemsForDay, newItem, useFamilyShopping, useShoppingList } from './shoppingList';

// רשימת מזכרות וקניות: מה לקנות, למי ובאיזה נמל. רשימה אישית, שרק אתה רואה,
// ורשימה משותפת למשפחה, שכל בני המשפחה בטיול רואים ומסמנים בה.
// ביום של כל נמל, מה שצריך לקנות בו מופיע גם במסך "היום" (TodayShopping)
const MAX_TEXT = 120;
const MAX_FOR = 60;

// מי הוסיף ומי קנה, ברשימה המשותפת
const familyNote = (item) => {
  if (item.bought && item.boughtBy) return `נקנה ע״י ${item.boughtBy}`;
  return item.addedBy ? `הוסיף/ה ${item.addedBy}` : '';
};

const ItemRow = ({ item, onToggle, onRemove, showDay = false, family = false, marker = false }) => {
  const note = family ? familyNote(item) : '';
  const parts = [item.forWhom && `🎁 ל${item.forWhom}`, showDay && item.day && dayName(item.day), note].filter(Boolean);
  return (
    <li className={`task${item.bought ? ' is-done' : ''}`}>
      <input id={`shop-${item.id}`} className="task__check" type="checkbox" checked={item.bought} onChange={() => onToggle(item)} />
      <label htmlFor={`shop-${item.id}`} className="task__label">
        <span className="task__text">{marker ? '👨‍👩‍👧 ' : ''}{item.text}</span>
        {parts.length > 0 && <span className="shopping__meta">{parts.join(' · ')}</span>}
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
};

const ShoppingList = () => {
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const { items, loaded, pending, save } = useShoppingList(userId);
  const family = useFamilyShopping(userId);
  // איזו רשימה מוצגת: האישית, או המשותפת של המשפחה
  const [tab, setTab] = useState('mine');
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

  const hasFamily = Boolean(family.family);
  const shared = hasFamily && tab === 'family';

  const run = (next) => {
    setError('');
    save(next).catch((err) => {
      // בלי חיבור השינוי מחכה בטלפון. שגיאה מהשרת (למשל טקסט ארוך מדי) מוצגת
      if (err.response) setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    });
  };
  // ברשימה המשותפת כל שינוי נשלח מיד לשרת, ובלי חיבור מוצגת שגיאה
  const runFamily = (request) => {
    setError('');
    return request.then(() => true).catch((err) => {
      setError(errorMessage(err, 'הרשימה המשותפת צריכה חיבור לאינטרנט. נסה שוב.'));
      return false;
    });
  };

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (shared) {
      if (!(await runFamily(family.add({ text, forWhom, day })))) return;
    } else {
      run([...items, newItem({ text, forWhom, day })]);
    }
    setText('');
    setForWhom('');
  };
  const toggle = (item) => (shared
    ? runFamily(family.toggle(item))
    : run(items.map((i) => (i.id === item.id ? { ...i, bought: !i.bought } : i))));
  const remove = (item) => window.confirm(`למחוק את "${item.text}"?${shared ? ' היא תימחק לכל המשפחה.' : ''}`)
    && (shared ? runFamily(family.remove(item)) : run(items.filter((i) => i.id !== item.id)));

  const list = shared ? family.items : items;
  const ready = shared ? family.loaded : loaded;
  const left = list.filter((i) => !i.bought).length;

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">מזכרות וקניות</h1>
          <p className="card__lead">
            מה לקנות, למי ובאיזה נמל. הרשימה שלי היא שלך בלבד ועובדת גם בלי אינטרנט.
            {hasFamily && ' הרשימה של המשפחה משותפת לכל בני המשפחה בטיול, וכל אחד יכול להוסיף ולסמן בה.'}
            {' '}ביום של כל נמל, מה שצריך לקנות בו מופיע גם במסך "היום".
          </p>
        </header>

        <div className="card__body">
          {hasFamily && (
            <div className="shopping__tabs" role="tablist" aria-label="איזו רשימה">
              <button type="button" role="tab" aria-selected={!shared} className={`shopping__tab${!shared ? ' is-on' : ''}`} onClick={() => setTab('mine')}>
                הרשימה שלי
              </button>
              <button type="button" role="tab" aria-selected={shared} className={`shopping__tab${shared ? ' is-on' : ''}`} onClick={() => setTab('family')}>
                👨‍👩‍👧 של המשפחה{family.items.some((i) => !i.bought) ? ` (${family.items.filter((i) => !i.bought).length})` : ''}
              </button>
            </div>
          )}

          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {!shared && pending && (
            <p className="alert alert--info" role="status">🕓 השינויים נשמרו בטלפון ויישלחו לבד כשיהיה חיבור לאינטרנט.</p>
          )}
          {shared && family.error && (
            <p className="alert alert--info" role="status">
              לא הצלחנו לטעון את הרשימה המשותפת. היא צריכה חיבור לאינטרנט.{' '}
              <button type="button" className="link-btn" onClick={family.reload}>לנסות שוב</button>
            </p>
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
            <button type="submit" className="btn btn--gold">{shared ? 'הוסף לרשימת המשפחה' : 'הוסף'}</button>
          </form>

          {!ready ? (
            <p className="empty" role="status">טוען…</p>
          ) : list.length === 0 ? (
            <p className="empty">
              {shared ? 'הרשימה של המשפחה ריקה. כל מה שתוסיפו כאן יופיע אצל כל בני המשפחה.' : 'הרשימה ריקה. אפשר להתחיל עם מתנה למי שנשאר בבית.'}
            </p>
          ) : (
            <>
              <p className="shopping__count">נשארו לקנות {left} מתוך {list.length}</p>
              {groupByDay(list).map((g) => (
                <section key={g.id || 'any'} className="shopping__group" aria-label={g.title}>
                  <h2 className="shopping__title">{g.title}</h2>
                  <ul className="tasks">
                    {g.items.map((i) => <ItemRow key={i.id} item={i} onToggle={toggle} onRemove={remove} family={shared} showDay={false} />)}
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

// במסך "היום": מה שנשאר לקנות היום, ומה שמתאים לכל מקום, מהרשימה שלי ומזו של המשפחה
export const TodayShopping = ({ day, preview }) => {
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const { items, save } = useShoppingList(userId);
  const family = useFamilyShopping(userId);
  if (day.sea) return null;
  const list = itemsForDay(items, day.id);
  const shared = itemsForDay(family.items, day.id);
  if (!list.length && !shared.length) return null;
  const toggle = (item) => save(items.map((i) => (i.id === item.id ? { ...i, bought: !i.bought } : i))).catch(() => {});
  const toggleShared = (item) => family.toggle(item).catch(() => {});

  return (
    <section className="today__section" aria-labelledby="today-shopping">
      <h2 id="today-shopping" className="today__subtitle">לקנות היום</h2>
      <ul className="tasks">
        {list.map((i) => <ItemRow key={i.id} item={i} onToggle={preview ? () => {} : toggle} showDay={false} />)}
        {shared.map((i) => <ItemRow key={i.id} item={i} onToggle={preview ? () => {} : toggleShared} family marker />)}
      </ul>
      <p className="today__empty"><Link to="/shopping">לכל הרשימה</Link></p>
    </section>
  );
};

export default ShoppingList;
