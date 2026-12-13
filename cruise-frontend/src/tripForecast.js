// תחזית מזג אוויר מ-Open-Meteo (חינם, בלי מפתח) לפי קו רוחב ואורך, ולכל יום בטיול שמנהלי האתר בחרו לו מקום
// בדף "טיולים" (lat, lon). Weather.jsx מציג אותה במסך "היום", והצ׳אט עונה ממנה (tripHelper.js)
export const FORECAST_DAYS = 16; // כמה ימים קדימה Open-Meteo נותן תחזית
const DAY = 24 * 60 * 60 * 1000;

export const hasPoint = (d) => Number.isFinite(d?.lat) && Number.isFinite(d?.lon);

// האם התאריך כבר בטווח התחזית
export const inForecastRange = (date, now) => {
  const t = Date.parse(`${date}T12:00:00Z`);
  return t >= now - DAY && t <= now + (FORECAST_DAYS - 1) * DAY;
};

export const forecastUrl = ({ lat, lon }, dates) => `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
  latitude: lat,
  longitude: lon,
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max',
  timezone: 'auto',
  start_date: dates[0],
  end_date: dates.at(-1),
})}`;

export const parseForecast = (j) => j.daily.time.map((date, i) => ({
  date,
  code: j.daily.weather_code[i],
  max: Math.round(j.daily.temperature_2m_max[i]),
  min: Math.round(j.daily.temperature_2m_min[i]),
  rain: j.daily.precipitation_probability_max[i],
  wind: Math.round(j.daily.wind_speed_10m_max[i]),
  uv: Math.round(j.daily.uv_index_max[i]),
}));

export const fetchForecast = (point, dates) =>
  fetch(forecastUrl(point, dates))
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then(parseForecast);

// הימים בטיול שיש להם מקום ושכבר בטווח התחזית, מקובצים לפי מקום: בקשה אחת לכל מקום
export const forecastGroups = (days, now) => {
  const groups = new Map();
  for (const d of days) {
    if (!hasPoint(d) || !inForecastRange(d.date, now)) continue;
    const key = `${d.lat},${d.lon}`;
    if (!groups.has(key)) groups.set(key, { point: { lat: d.lat, lon: d.lon }, dates: [] });
    groups.get(key).dates.push(d.date);
  }
  return [...groups.values()].map((g) => ({ ...g, dates: g.dates.sort() }));
};

// התחזית לכל ימי הטיול שבטווח: { 'YYYY-MM-DD': { code, min, max, rain, wind, uv } }.
// בקבוצה עם ימים לא רצופים מבקשים את כל הטווח ולוקחים רק את הימים של המקום
export const loadTripForecast = async (days, now = Date.now()) => {
  const out = {};
  await Promise.all(forecastGroups(days, now).map(async (g) => {
    const list = await fetchForecast(g.point, g.dates);
    for (const f of list) if (g.dates.includes(f.date)) out[f.date] = f;
  }));
  return out;
};
