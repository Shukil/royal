import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { tripDays } from './tripDays';
import { features, trip } from './tripSchedule';
import { missingDays, routeStops, stopDates } from './routeMap';
import { useUser } from './session';
import PageTabs from './PageTabs';

// מפת המסלול של הטיול שמוצג: העצירות לפי הסדר, עם קו ביניהן. מפות OpenStreetMap, בלי מפתח.
// הדף נטען רק כשפותחים אותו (React.lazy), כדי ש-Leaflet לא יכביד על שאר האתר
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const RouteMap = () => {
  const user = useUser();
  const el = useRef(null);
  const opts = { main: features.main };
  const stops = routeStops(tripDays, opts);
  const missing = missingDays(tripDays, opts);

  useEffect(() => {
    const points = routeStops(tripDays, { main: features.main });
    if (!el.current || !points.length) return undefined;
    const map = L.map(el.current, { scrollWheelZoom: false, tap: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true, // נשמר לשימוש בלי אינטרנט (vite.config.js)
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const line = L.polyline(points.map((p) => [p.lat, p.lon]), { color: '#17508f', weight: 3, dashArray: '6 8' }).addTo(map);
    points.forEach((p) => {
      const icon = L.divIcon({
        className: '',
        html: `<span class="map-pin">${p.num}</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });
      L.marker([p.lat, p.lon], { icon, title: p.place })
        .bindPopup(`<div dir="rtl" class="map-popup"><strong>${escapeHtml(`${p.emoji} ${p.place}`.trim())}</strong><span>${escapeHtml(stopDates(p))}</span></div>`)
        .addTo(map);
    });
    if (points.length === 1) map.setView([points[0].lat, points[0].lon], 11);
    else map.fitBounds(line.getBounds(), { padding: [30, 30] });
    return () => map.remove();
  }, []);

  return (
    <div className="page">
      <PageTabs group="route" />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">מפת המסלול</h1>
          <p className="card__lead">{trip.name}: העצירות לפי סדר הימים.</p>
        </header>
        <div className="card__body">
          {stops.length === 0 ? (
            <p className="empty">
              עוד אין מקומות במפה. מנהל הטיול בוחר עיר לכל יום בדף "טיולים", והיא מופיעה כאן.
              {user?.isAdmin && <> <Link to="/admin/trips">לדף הטיולים ←</Link></>}
            </p>
          ) : (
            <div className="guide-map">
              <div ref={el} className="guide-map__canvas" dir="ltr" role="region" aria-label="מפת המסלול" />
              <ol className="guide-map__legend">
                {stops.map((p) => (
                  <li key={`${p.num}-${p.place}`}>
                    <span className="map-pin map-pin--small" aria-hidden="true">{p.num}</span>
                    {p.emoji} {p.place} · <span dir="ltr">{stopDates(p)}</span>
                  </li>
                ))}
              </ol>
              {missing > 0 && (
                <p className="field__hint">
                  {missing === 1 ? 'יום אחד בטיול עוד בלי מקום במפה' : `${missing} ימים בטיול עוד בלי מקום במפה`}. מנהל הטיול יכול לבחור להם עיר בדף "טיולים".
                </p>
              )}
            </div>
          )}
        </div>
      </article>
    </div>
  );
};

export default RouteMap;
