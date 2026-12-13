import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from './api';
import { markSeen, readSeen, sinceLabel, whatsNewRows } from './whatsNew';

// כרטיס בדף הבית: מה אחרים הוסיפו לטיול מאז שסימנתי "ראיתי" (whatsNew.js, ובשרת routes/whatsNew.js).
// בביקור הראשון במכשיר אין עם מה להשוות, אז רק שומרים את הזמן. בלי אינטרנט או בלי חדשות הכרטיס לא מופיע
const firstSeen = () => {
  const seen = readSeen();
  if (!seen) markSeen();
  return seen;
};

const WhatsNew = () => {
  const [since] = useState(firstSeen);
  const [data, setData] = useState(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!since) return undefined;
    let alive = true;
    api.get('/whats-new', { params: { since } })
      .then((res) => alive && setData(res.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [since]);

  const rows = whatsNewRows(data);
  if (hidden || !rows.length) return null;

  const done = () => {
    markSeen();
    setHidden(true);
  };

  return (
    <section className="whats-new" aria-labelledby="whats-new-title">
      <div className="whats-new__head">
        <h2 id="whats-new-title" className="whats-new__title">✨ מה חדש מאז הביקור הקודם</h2>
        <span className="whats-new__since">{sinceLabel(data.since)}</span>
      </div>
      <ul className="whats-new__list">
        {rows.map((r) => (
          <li key={r.kind}>
            <Link to={r.to} className="whats-new__row">
              <span aria-hidden="true">{r.icon}</span>
              <span>
                <strong>{r.text}</strong>
                {r.names.length > 0 && <span className="whats-new__names">{r.names.join(' · ')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn--outline whats-new__done" onClick={done}>ראיתי, תודה</button>
    </section>
  );
};

export default WhatsNew;
