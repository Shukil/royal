import { useEffect, useRef, useState } from 'react';
import { formatDistance, formatMinutes, pierOf, shipDistance } from './shipDistance';

// "כמה רחוק אני מהספינה": לפי ה-GPS בטלפון, גם בלי אינטרנט. המיקום נשאר בטלפון ולא נשלח לשרת
const STATUS = {
  here: { tone: 'ok', text: 'אתם ליד הנמל.' },
  ok: { tone: 'ok', text: 'יש זמן.' },
  tight: { tone: 'warn', text: 'כדאי להתחיל לחזור עכשיו.' },
  late: { tone: 'late', text: 'ברגל כבר לא מספיקים. כדאי לקחת מונית.' },
};

const ERRORS = {
  1: 'הטלפון לא נתן לאתר את המיקום. אפשר לאשר מיקום לאתר בהגדרות הדפדפן.',
  2: 'הטלפון לא מצא את המיקום כרגע. כדאי לנסות שוב בשטח פתוח.',
  3: 'מציאת המיקום לקחה יותר מדי זמן. כדאי לנסות שוב.',
};

const ShipDistance = ({ day, now }) => {
  const pier = pierOf(day);
  const [position, setPosition] = useState(null);
  const [watching, setWatching] = useState(false);
  const [error, setError] = useState('');
  const watchId = useRef(null);

  const stop = () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setWatching(false);
  };

  // מפסיקים את ה-GPS כשיוצאים מהדף, כדי לא לבזבז סוללה
  useEffect(() => {
    const ref = watchId;
    return () => {
      if (ref.current !== null) navigator.geolocation.clearWatch(ref.current);
    };
  }, []);

  if (!pier || !day.boardBy) return null;

  const start = () => {
    setError('');
    if (!('geolocation' in navigator)) {
      setError('הדפדפן הזה לא יודע למצוא מיקום.');
      return;
    }
    setWatching(true);
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => setPosition({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => {
        setError(ERRORS[err.code] || ERRORS[2]);
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 30 * 1000, timeout: 30 * 1000 },
    );
  };

  const info = position && shipDistance({ day, position, now });
  const status = info && STATUS[info.status];
  const walkUrl = `https://www.google.com/maps/dir/?api=1&destination=${pier.lat},${pier.lon}&travelmode=walking`;

  return (
    <div className="ship-distance">
      <h3 className="ship-distance__title">🧭 כמה רחוק אני מהספינה?</h3>
      {!watching && !info && (
        <>
          <p className="ship-distance__hint">
            לפי המיקום בטלפון, גם בלי אינטרנט. המיקום נשאר בטלפון ולא נשלח לאף אחד.
          </p>
          <button type="button" className="btn btn--sm btn--gold" onClick={start}>לבדוק את המרחק ל{pier.name}</button>
        </>
      )}
      {watching && !info && <p className="ship-distance__hint" role="status">מחפשים את המיקום שלך…</p>}
      {info && (
        <>
          <p className="ship-distance__main" role="status">
            <strong>{formatDistance(info.km)}</strong> ל{info.pier.name}, לכיוון {info.direction}
            {info.status !== 'here' && <> · בערך {formatMinutes(info.walk)} הליכה</>}
          </p>
          <p className="ship-distance__left">
            {info.left > 0 ? <>נשארו {formatMinutes(info.left)} עד {day.boardBy}. </> : <>שעת החזרה ({day.boardBy}) עברה. </>}
            <span className={`ship-distance__status ship-distance__status--${status.tone}`}>{status.text}</span>
          </p>
          <p className="ship-distance__hint">
            המרחק בקו ישר, וזמן ההליכה הוא הערכה.
            {day.planMargin ? ` היום כדאי להגיע לפחות ${day.planMargin} דקות לפני, בגלל ${day.planMarginWhy}.` : ''}
            {info.status !== 'here' && position.accuracy > 200 ? ' המיקום עוד לא מדויק, והוא יתעדכן לבד.' : ''}
          </p>
          <p className="ship-distance__actions">
            <a href={walkUrl} target="_blank" rel="noreferrer">מסלול הליכה ב-Google Maps (צריך אינטרנט)</a>
            {watching && <> · <button type="button" className="link-btn" onClick={stop}>להפסיק לעקוב</button></>}
            {!watching && <> · <button type="button" className="link-btn" onClick={start}>לבדוק שוב</button></>}
          </p>
        </>
      )}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </div>
  );
};

export default ShipDistance;
