import { describe, expect, it } from 'vitest';
import { forecastGroups, hasPoint, inForecastRange, parseForecast } from './tripForecast';
import { parsePlaces, placeLabel } from './geocode';

const now = Date.parse('2028-04-08T09:00:00Z');

describe('תחזית לכל טיול', () => {
  it('רק ימים עם מקום ובטווח של 16 יום', () => {
    expect(hasPoint({ lat: 32.96, lon: 35.49 })).toBe(true);
    expect(hasPoint({ lat: null, lon: 35 })).toBe(false);
    expect(inForecastRange('2028-04-10', now)).toBe(true);
    expect(inForecastRange('2028-05-10', now)).toBe(false);
  });

  it('בקשה אחת לכל מקום', () => {
    const days = [
      { date: '2028-04-10', lat: 32.96, lon: 35.49 },
      { date: '2028-04-11', lat: 32.96, lon: 35.49 },
      { date: '2028-04-12', lat: 31.77, lon: 35.21 },
      { date: '2028-04-13' },
      { date: '2028-06-01', lat: 32.96, lon: 35.49 },
    ];
    expect(forecastGroups(days, now)).toEqual([
      { point: { lat: 32.96, lon: 35.49 }, dates: ['2028-04-10', '2028-04-11'] },
      { point: { lat: 31.77, lon: 35.21 }, dates: ['2028-04-12'] },
    ]);
  });

  it('קורא את התשובה של Open-Meteo', () => {
    const j = { daily: { time: ['2028-04-10'], weather_code: [3], temperature_2m_max: [21.6], temperature_2m_min: [11.2], precipitation_probability_max: [20], wind_speed_10m_max: [14.4], uv_index_max: [6.1] } };
    expect(parseForecast(j)).toEqual([{ date: '2028-04-10', code: 3, max: 22, min: 11, rain: 20, wind: 14, uv: 6 }]);
  });

  it('חיפוש מקום: שם קריא ומיקום', () => {
    expect(placeLabel({ name: 'צפת', admin1: 'מחוז הצפון', country: 'ישראל' })).toBe('צפת, מחוז הצפון, ישראל');
    expect(placeLabel({ name: 'Monaco', admin1: 'Monaco', country: 'Monaco' })).toBe('Monaco');
    expect(parsePlaces({ results: [{ id: 1, name: 'צפת', country: 'ישראל', latitude: 32.96, longitude: 35.49 }, { id: 2, name: 'x' }] }))
      .toEqual([{ id: 1, label: 'צפת, ישראל', lat: 32.96, lon: 35.49, country: null }]);
    expect(parsePlaces({ results: [{ id: 3, name: 'רומא', country: 'איטליה', country_code: 'IT', latitude: 41.89, longitude: 12.51 }] })[0].country)
      .toBe('it');
    expect(parsePlaces({})).toEqual([]);
  });
});
