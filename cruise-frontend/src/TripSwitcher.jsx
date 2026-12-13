import { useState } from 'react';
import { errorMessage } from './api';
import { shownTrip } from './tripSelection';
import { switchTrip } from './tripSwitch';
import { useUser } from './session';

// מעבר בין הטיולים של המשתמש, בתפריט (Sidebar.jsx). מוצג רק למי שחבר ביותר מטיול אחד.
// המעבר שומר את הבחירה במכשיר ופותח את האתר מחדש בדף הבית של הטיול (tripSwitch.js)
const TripSwitcher = ({ className = '' }) => {
  const user = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trips = Array.isArray(user?.trips) ? user.trips : [];
  if (trips.length < 2) return null;
  const current = shownTrip(user);

  const onChange = async (e) => {
    const target = trips.find((t) => t.id === e.target.value);
    if (!target || target.id === current?.id) return;
    setBusy(true);
    setError('');
    try {
      await switchTrip(target);
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err, 'בלי אינטרנט אפשר לעבור רק לטיול שכבר נפתח במכשיר הזה'));
    }
  };

  return (
    <div className={`trip-switcher ${className}`.trim()}>
      <label>
        <span className="trip-switcher__label">הטיול שמוצג</span>
        <select value={current?.id || ''} onChange={onChange} disabled={busy}>
          {!current && <option value="">בחירת טיול</option>}
          {trips.map((t) => (
            <option key={t.id} value={t.id}>{t.archived ? `${t.name} (הסתיים)` : t.name}</option>
          ))}
        </select>
      </label>
      {error && <p className="trip-switcher__error" role="alert">{error}</p>}
    </div>
  );
};

export default TripSwitcher;
