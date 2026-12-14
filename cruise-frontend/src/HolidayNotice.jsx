import { countryName, holidayLabel, useTripHolidays } from './holidays';

// חג לאומי היום או מחר, במדינה שבה נהיה (holidays.js). מוצג במסך "היום" ובתוכנית הטיול
const names = (list) => list.map(holidayLabel).join(' · ');

export const HolidayLine = ({ list, when }) => {
  if (!list?.length) return null;
  const where = countryName(list[0].country);
  return (
    <p className="today__note holiday-note">
      🎌 {when} חג לאומי ב{where}: {names(list)}.{' '}
      {when === 'היום'
        ? 'חנויות, מסעדות, מוזיאונים ואתרים עלולים להיות סגורים או לפתוח בשעות מקוצרות, והתחבורה הציבורית לפי לוח זמנים של חג.'
        : 'כדאי לבדוק מראש שעות פתיחה של מה שמתכננים.'}
    </p>
  );
};

const HolidayNotice = ({ day, next }) => {
  const map = useTripHolidays();
  const today = map[day?.date];
  const tomorrow = next ? map[next.date] : null;
  if (!today && !tomorrow) return null;
  return (
    <>
      <HolidayLine list={today} when="היום" />
      <HolidayLine list={tomorrow} when="מחר" />
    </>
  );
};

export default HolidayNotice;
