import { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import api from './api';
import { isStandalone } from './installPrompt';
import { prepSummary } from './offlinePlan';
import { PHASES, getPrepared, prepareForCruise } from './offlinePrep';
import { entriesOf, syncNow, useOutbox } from './outbox';
import { useUser } from './session';
import { embarkDay, features, fullDate } from './tripSchedule';
import { tripWord } from './tripFeatures';
import { reportReadiness } from './readiness';

// דף "להתכונן להפלגה": כפתור אחד ששומר בטלפון את כל מה שצריך בלי אינטרנט (offlinePrep.js).
// כדאי ללחוץ עליו יום-יומיים לפני העלייה לספינה, עם Wi-Fi טוב, ושוב אם משהו השתנה בלו״ז

const subscribeOnline = (onChange) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

const when = (ms) =>
  new Date(ms).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

const Line = ({ label, part }) =>
  part ? (
    <li>
      {part.ok === part.total ? '✅' : '⚠️'} {label}: {part.ok} מתוך {part.total}
    </li>
  ) : null;

const PrepareOffline = () => {
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const waiting = entriesOf(useOutbox(), userId).length;
  const [last, setLast] = useState(() => (userId ? getPrepared(userId) : null));
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  const start = async () => {
    setError('');
    setProgress({ phase: 'site', done: 0, total: 1 });
    try {
      // קודם שולחים שינויים שחיכו בטלפון, כדי שמה שנשמר יהיה עדכני
      await syncNow(userId, api).catch(() => {});
      const result = await prepareForCruise({ user, onProgress: setProgress });
      setLast(result);
      // דף "מי מוכן לטיול" של המנהלים מתעדכן מיד (readiness.js)
      reportReadiness(userId);
    } catch (err) {
      setError(err.message === 'offline'
        ? 'צריך חיבור לאינטרנט כדי להתכונן. כדאי לעשות את זה בבית או במלון, עם Wi-Fi.'
        : 'משהו השתבש בהכנה. אפשר לנסות שוב.');
    } finally {
      setProgress(null);
    }
  };

  const summary = prepSummary(last);
  const busy = Boolean(progress);
  const pct = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">להתכונן ל{tripWord(features)}</h1>
          <p className="card__lead">
            {features.cruise ? 'על הספינה האינטרנט בתשלום ולרוב לא זמין. ' : 'בטיול לא תמיד יש אינטרנט. '}
            לחיצה אחת כאן שומרת בטלפון את כל מה שצריך בלי אינטרנט
          </p>
        </header>

        <div className="card__body prepare">
          <p>
            כדאי ללחוץ יום או יומיים לפני {features.cruise ? 'העלייה לספינה' : 'היום הראשון של הטיול'} ({fullDate(embarkDay.date)}), עם Wi-Fi טוב, ושוב אם משהו השתנה
            בלו״ז. נשמרים: הלו״ז שלך וכל אירוע בו, התוכנית לכל יום, המשימות, הצ׳ק ליסט האישי והצ׳ק ליסט של החדר שלך,
            נקודות המפגש בימי הנמל, שעון הספינה, המפות במדריכים, התמונות, שערי המטבע ואזהרות המסע.
          </p>

          {!isStandalone() && (
            <p className="alert alert--info">
              📲 כדאי קודם <Link to="/install">להתקין את האתר כאפליקציה</Link>. באייפון, אתר שלא הותקן עלול לאבד את מה
              שנשמר אחרי שבוע בלי שימוש.
            </p>
          )}

          {error && <p className="alert alert--error" role="alert">{error}</p>}

          {busy ? (
            <div className="progress" aria-live="polite">
              <div className="progress__text">
                <span id="prepare-progress-label">שומר: {PHASES[progress.phase]}</span>
                <span>{progress.done} מתוך {progress.total}</span>
              </div>
              <div
                className="progress__bar"
                role="progressbar"
                aria-labelledby="prepare-progress-label"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
              >
                <div className="progress__fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn--gold btn--block" onClick={start} disabled={!online || !user}>
              {last ? '🔄 לשמור שוב את הכול' : '⬇️ לשמור הכול לשימוש בלי אינטרנט'}
            </button>
          )}
          {!online && !busy && <p className="field__hint">אין עכשיו חיבור לאינטרנט. הכפתור יעבוד כשהחיבור יחזור.</p>}
          {waiting > 0 && !busy && (
            <p className="field__hint">🕓 יש שינויים שמורים בטלפון שעוד לא נשלחו. הם יישלחו לפני השמירה.</p>
          )}

          {last && !busy && (
            <section className="prepare__result" aria-labelledby="prepare-result">
              <h2 id="prepare-result" className="section__title">
                {summary === 'full' && '✅ הטלפון מוכן להפלגה'}
                {summary === 'mostly' && '✅ הטלפון מוכן להפלגה (חסרות כמה מפות או תמונות)'}
                {summary === 'partial' && '⚠️ חלק מהנתונים לא נשמרו'}
              </h2>
              <p className="field__hint">נשמר לאחרונה: {when(last.at)}</p>
              <ul className="prepare__list">
                {last.site === false && <li>⚠️ קבצי האתר עוד לא נשמרו. כדאי לסגור ולפתוח את האתר עם חיבור, ולנסות שוב.</li>}
                <Line label="לו״ז, תוכנית, משימות וצ׳ק ליסטים" part={last.api} />
                <Line label="שערי מטבע ואזהרות מסע" part={last.extras} />
                <Line label="אזורי מפה" part={last.maps} />
                <Line label="תמונות" part={last.photos} />
                {last.usageMb ? <li>💾 האתר תופס בטלפון כ-{last.usageMb} מגה-בייט</li> : null}
              </ul>
              {summary === 'partial' && (
                <p className="field__hint">השרת אולי עדיין התעורר. כדאי לנסות שוב בעוד דקה.</p>
              )}
            </section>
          )}
        </div>
      </article>
    </div>
  );
};

export default PrepareOffline;
