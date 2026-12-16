import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from './api';
import { features } from './tripSchedule';
import { pathAllowed } from './tripFeatures';
import { inDays, travelLine, travelNow } from './travel';
import { israelToday } from './tripWaiting';

// בדף הבית: הטיסות של המשפחה היום, איפה ישנים הלילה, ואם אין כלום היום - הטיסה או הלינה הבאה.
// מהדף "טיסות ולינה" (Travel.jsx). בלי טיסות ולינה, או כשהחלק כבוי בטיול, לא מוצג כלום
const TravelNow = () => {
  const [items, setItems] = useState(null);
  const on = pathAllowed('/travel', features);

  useEffect(() => {
    if (!on) return undefined;
    let alive = true;
    api.get('/travel')
      .then((res) => {
        if (alive) setItems(res.data.items);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [on]);

  if (!on || !items) return null;
  const today = israelToday();
  const { flights, tonight, next } = travelNow(items, today);
  const lines = [
    ...flights.map((f) => ({ key: f.id, icon: '✈️', text: `היום: ${travelLine(f)}` })),
    ...(tonight ? [{ key: tonight.id, icon: '🏨', text: `הלילה ישנים ב${tonight.title}${tonight.address ? `, ${tonight.address}` : ''}` }] : []),
  ];
  if (!lines.length && next) {
    lines.push({ key: next.id, icon: next.kind === 'flight' ? '✈️' : '🏨', text: `${inDays(next.date, today)}: ${travelLine(next)}` });
  }
  if (!lines.length) return null;

  return (
    <section className="travel-now" aria-label="טיסות ולינה">
      <ul>
        {lines.map((l) => (
          <li key={l.key}><span aria-hidden="true">{l.icon}</span> {l.text}</li>
        ))}
      </ul>
      <Link to="/travel" className="travel-now__more">כל הטיסות והלינה ←</Link>
    </section>
  );
};

export default TravelNow;
