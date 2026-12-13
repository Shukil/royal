import { useEffect, useState } from 'react';
import api, { errorMessage } from './api';
import { googleSubscribeUrl, webcalUrl } from './calendarFeed';

// יומן שמתעדכן לבד, בדף הלו״ז: קישור אישי שמוסיפים פעם אחת ליומן של הטלפון, ומשם כל שינוי בלו״ז
// מגיע ליומן בלי לעשות כלום. השרת שומר רק hash של הקישור, אז הוא מוצג רק כשיוצרים אותו
const CalendarFeedCard = () => {
  const [state, setState] = useState(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/calendar-feed')
      .then((res) => alive && setState(res.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!state) return null;

  const run = async (fn) => {
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(async () => {
    const res = await api.post('/calendar-feed');
    setState(res.data);
    setUrl(res.data.url);
  });

  const revoke = () => run(async () => {
    const res = await api.delete('/calendar-feed');
    setState(res.data);
    setUrl('');
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <details className="calendar-feed">
      <summary className="calendar-feed__summary">📆 הלו״ז ביומן של הטלפון, מתעדכן לבד</summary>
      <div className="calendar-feed__body">
        <p className="field__hint">
          מוסיפים פעם אחת את הקישור האישי שלך ליומן (אייפון, Google או Outlook), וכל אירוע חדש או שינוי בלו״ז מגיע ליומן לבד.
          ביומן מופיע רק מה שאתה רואה כאן. היומן בטלפון בודק עדכונים כל כמה שעות.
        </p>

        {url ? (
          <>
            <div className="calendar-feed__actions">
              <a className="btn btn--primary" href={webcalUrl(url)}>להוסיף ליומן של אייפון</a>
              <a className="btn btn--outline" href={googleSubscribeUrl(url)} target="_blank" rel="noreferrer">להוסיף ל-Google Calendar</a>
              <button type="button" className="btn btn--ghost" onClick={copy}>{copied ? '✓ הועתק' : 'להעתיק את הקישור'}</button>
            </div>
            <p className="field__hint">
              הקישור מוצג רק עכשיו. הוא אישי, כי מי שמחזיק אותו רואה את הלו״ז שלך, אז לא כדאי לשלוח אותו לאחרים.
            </p>
          </>
        ) : state.active ? (
          <>
            <p className="field__hint">יש לך כבר קישור פעיל. אפשר ליצור קישור חדש, והקודם יפסיק לעבוד.</p>
            <div className="calendar-feed__actions">
              <button type="button" className="btn btn--primary" onClick={create} disabled={busy}>קישור חדש</button>
              <button type="button" className="btn btn--ghost" onClick={revoke} disabled={busy}>לבטל את הקישור</button>
            </div>
          </>
        ) : (
          <div className="calendar-feed__actions">
            <button type="button" className="btn btn--primary" onClick={create} disabled={busy}>ליצור קישור ליומן</button>
          </div>
        )}

        {url && (
          <button type="button" className="link-button" onClick={revoke} disabled={busy}>לבטל את הקישור</button>
        )}
        {error && <p className="alert alert--error" role="alert">{error}</p>}
      </div>
    </details>
  );
};

export default CalendarFeedCard;
