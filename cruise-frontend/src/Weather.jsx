import { useEffect, useState } from 'react';
import { describeWeather, weather } from './weatherData';
import { tripDays } from './tripDays';
import { sunsetForDay } from './sunset';
import { FORECAST_DAYS, fetchForecast, hasPoint, inForecastRange } from './tripForecast';

const rainText = (pct) => {
  if (pct <= 5) return 'כמעט אף פעם';
  if (pct <= 25) return 'מדי פעם, בעיקר סופות קצרות';
  return 'אפשרי';
};

const shortDate = (iso) => iso.split('-').reverse().slice(0, 2).join('.');

// התאריכים של היעד שכבר נכנסו לטווח התחזית
const forecastDates = (dates, now) => dates.filter((d) => inForecastRange(d, now));

const useForecast = (w, dates) => {
  const [state, setState] = useState(null);
  const key = dates.join(',');

  useEffect(() => {
    if (!key) return undefined;
    const list = key.split(',');
    let alive = true;
    fetchForecast({ lat: w.lat, lon: w.lon }, list)
      .then((days) => alive && setState(days))
      .catch(() => alive && setState(null));
    return () => {
      alive = false;
    };
  }, [w.lat, w.lon, key]);

  return state;
};

// השקיעה בימים של היעד: שעה אחת, או טווח כשיש כמה ימים, ואיפה כדאי לראות אותה
const sunsetOfDates = (dates) => {
  const list = tripDays.filter((d) => dates.includes(d.date)).map(sunsetForDay).filter(Boolean);
  if (list.length === 0) return null;
  const times = [...new Set(list.map((s) => s.time))].sort();
  return {
    time: times.length > 1 ? `${times[0]}–${times.at(-1)}` : times[0],
    tip: list.find((s) => !s.approx && s.tip)?.tip || list.find((s) => s.tip)?.tip || null,
  };
};

// שורת השקיעה למסך "היום": השעה ביום הזה, ואיפה כדאי לראות אותה
const SunsetLine = ({ sun }) => (
  <p className="weather-line">
    🌅 שקיעה {sun.approx ? 'בערך ' : ''}ב-<span dir="ltr">{sun.time}</span>{sun.tip && <> · {sun.tip}</>}
  </p>
);

// מזג האוויר ביעד: תחזית אמיתית כשהתאריך קרוב, ולפני כן הממוצע לתאריכים האלה.
// השקיעה מחושבת בטלפון לכל יום (sunset.js), אז היא מופיעה גם בלי אינטרנט ובימים בים.
// compact: שורה אחת למסך "היום", ו-day הוא היום של הטיול, בשביל שעת השקיעה.
// ביום בלי מדריך (כל טיול אחר) התחזית לפי המקום שמנהלי האתר בחרו לו בדף "טיולים" (day.lat, day.lon)
const Weather = ({ id, date, day, compact = false }) => {
  const w = weather[id];
  const point = w ?? (compact && hasPoint(day) ? { lat: day.lat, lon: day.lon } : null);
  const [now] = useState(Date.now);
  const dates = forecastDates(date ? [date] : w?.dates ?? [], now);
  const forecast = useForecast(point ?? {}, point ? dates : []);
  const sun = day ? sunsetForDay(day) : null;

  if (compact) {
    const f = forecast?.[0];
    if (!w) {
      if (!f) return sun ? <SunsetLine sun={sun} /> : null;
      return (
        <>
          <p className="weather-line">
            {describeWeather(f.code).icon} {describeWeather(f.code).text} · <span dir="ltr">{f.min}°–{f.max}°</span> · גשם {f.rain}% · רוח {f.wind} קמ״ש
          </p>
          {sun && <SunsetLine sun={sun} />}
        </>
      );
    }
    const c = w.climate;
    return (
      <>
        <p className="weather-line">
          {f ? (
            <>{describeWeather(f.code).icon} {describeWeather(f.code).text} · <span dir="ltr">{f.min}°–{f.max}°</span> · גשם {f.rain}% · רוח {f.wind} קמ״ש</>
          ) : (
            <>🌡️ בדרך כלל <span dir="ltr">{Math.round(c.min)}°–{Math.round(c.max)}°</span>{c.sea && <> · מים {Math.round(c.sea)}°</>}{!sun && <> · שקיעה {c.sunset}</>}</>
          )}
        </p>
        {sun && <SunsetLine sun={sun} />}
      </>
    );
  }

  if (!w) return null;
  const c = w.climate;
  const sunset = sunsetOfDates(w.dates);

  return (
    <div className="weather">
      {forecast && (
        <div className="weather__forecast">
          <h3 className="weather__subtitle">התחזית</h3>
          <ul className="weather__days">
            {forecast.map((f) => {
              const d = describeWeather(f.code);
              return (
                <li key={f.date} className="weather__day">
                  <span className="weather__date">{shortDate(f.date)}</span>
                  <span className="weather__icon" aria-hidden="true">{d.icon}</span>
                  <span>{d.text}</span>
                  <strong dir="ltr">{f.min}°–{f.max}°</strong>
                  <span>גשם {f.rain}% · רוח {f.wind} קמ״ש · UV {f.uv}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <h3 className="weather__subtitle">
        {forecast ? 'בדרך כלל בתאריכים האלה' : `מה צפוי ב-${w.dates.length > 1 ? `${shortDate(w.dates[0])}–${shortDate(w.dates.at(-1))}` : shortDate(w.dates[0])}`}
      </h3>
      <dl className="facts weather__facts">
        <div className="fact"><dt>☀️ ביום</dt><dd dir="ltr">{Math.round(c.max)}°</dd></div>
        <div className="fact"><dt>🌙 בלילה</dt><dd dir="ltr">{Math.round(c.min)}°</dd></div>
        {c.sea && <div className="fact"><dt>🌊 המים</dt><dd dir="ltr">{Math.round(c.sea)}°</dd></div>}
        <div className="fact"><dt>🌅 שקיעה</dt><dd dir="ltr">{sunset?.time || c.sunset}</dd></div>
        <div className="fact"><dt>💨 רוח</dt><dd>עד {c.wind} קמ״ש</dd></div>
        <div className="fact"><dt>🌧️ גשם</dt><dd>{rainText(c.rainyDays)}</dd></div>
      </dl>
      <p className="weather__tip">💡 {w.tip}</p>
      {sunset?.tip && <p className="weather__tip">🌅 איפה לראות את השקיעה: {sunset.tip}</p>}
      <p className="weather__source">
        {forecast
          ? 'התחזית מ-Open-Meteo. הממוצעים לפי 12–22 באוגוסט בעשר השנים האחרונות.'
          : `ממוצע של 12–22 באוגוסט בעשר השנים האחרונות (Open-Meteo). כ-${FORECAST_DAYS} יום לפני, תופיע כאן התחזית האמיתית.`}
      </p>
    </div>
  );
};

export default Weather;
