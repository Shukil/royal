import { useState } from 'react';
import { searchPlaces } from './geocode';

// בחירת המקום לתחזית מזג האוויר ולשעת השקיעה של יום בטיול (בדף "טיולים", AdminTrips.jsx).
// מחפשים עיר ב-Open-Meteo (חינם), בוחרים תוצאה, ונשמרים השם, קו הרוחב והאורך והמדינה (לחגים הלאומיים)
const WeatherPlacePicker = ({ id, day, onChange }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [state, setState] = useState('idle');

  const search = async () => {
    const name = (query || day.place || '').trim();
    if (name.length < 2) return;
    setState('loading');
    try {
      setResults(await searchPlaces(name));
      setState('idle');
    } catch {
      setResults(null);
      setState('error');
    }
  };

  const pick = (r) => {
    onChange({ lat: r.lat, lon: r.lon, weatherPlace: r.label, ...(r.country ? { country: r.country } : {}) });
    setResults(null);
    setQuery('');
  };

  const chosen = Number.isFinite(day.lat) && Number.isFinite(day.lon);

  return (
    <div className="field weather-picker">
      <label className="field__label" htmlFor={id}>מקום לתחזית מזג האוויר</label>
      {chosen && (
        <p className="field__hint">
          🌤️ {day.weatherPlace || `${day.lat}, ${day.lon}`}{' '}
          <button type="button" className="link-button" onClick={() => onChange({ lat: null, lon: null, weatherPlace: '' })}>להסיר</button>
        </p>
      )}
      <div className="weather-picker__row">
        <input
          id={id}
          className="input input--compact"
          placeholder={day.place ? `למשל: ${day.place}` : 'עיר, למשל: צפת'}
          value={query}
          maxLength={60}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              search();
            }
          }}
        />
        <button type="button" className="btn btn--ghost" onClick={search} disabled={state === 'loading'}>
          {state === 'loading' ? 'מחפש…' : chosen ? 'להחליף' : 'לחפש'}
        </button>
      </div>
      {state === 'error' && <p className="field__hint">החיפוש לא עבד. צריך חיבור לאינטרנט.</p>}
      {results && results.length === 0 && <p className="field__hint">לא נמצא מקום בשם הזה. אפשר לנסות באנגלית.</p>}
      {results?.length > 0 && (
        <ul className="weather-picker__results">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" className="link-button" onClick={() => pick(r)}>{r.label}</button>
            </li>
          ))}
        </ul>
      )}
      <span className="field__hint">התחזית מופיעה במסך &quot;היום&quot; ובצ׳אט כשנשארים 16 יום, וגם שעת השקיעה. לפי המדינה של העיר מופיעים גם החגים הלאומיים.</span>
    </div>
  );
};

export default WeatherPlacePicker;
