// חיפוש מקום לתחזית מזג האוויר בדף "טיולים" (AdminTrips.jsx): Open-Meteo Geocoding, חינם ובלי מפתח.
// מחזיר עד 5 תוצאות עם שם בעברית כשיש
export const geocodeUrl = (name) => `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({
  name: String(name).trim(),
  count: '5',
  language: 'he',
  format: 'json',
})}`;

// "צפת, מחוז הצפון, ישראל" בלי חזרות
export const placeLabel = (r) => [...new Set([r.name, r.admin1, r.country].filter(Boolean))].join(', ');

export const parsePlaces = (j) => (j?.results || [])
  .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
  .map((r) => ({
    id: r.id ?? `${r.latitude},${r.longitude}`,
    label: placeLabel(r),
    lat: r.latitude,
    lon: r.longitude,
    // קוד המדינה (it, gr), בשביל החגים הלאומיים בימי הטיול (holidays.js)
    country: typeof r.country_code === 'string' && /^[a-z]{2}$/i.test(r.country_code) ? r.country_code.toLowerCase() : null,
  }));

export const searchPlaces = (name) =>
  fetch(geocodeUrl(name))
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then(parsePlaces);
