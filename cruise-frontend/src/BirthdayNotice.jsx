import { birthdayLine, useTripBirthdays } from './birthdays';

// מי חוגג יום הולדת היום או מחר, במסך "היום" (birthdays.js)
const BirthdayNotice = ({ day, next }) => {
  const map = useTripBirthdays();
  const today = map[day?.date];
  const tomorrow = next ? map[next.date] : null;
  if (!today?.length && !tomorrow?.length) return null;
  return (
    <>
      {today?.length > 0 && <p className="today__note birthday-note">{birthdayLine(today)}</p>}
      {tomorrow?.length > 0 && <p className="today__note birthday-note">{birthdayLine(tomorrow, 'מחר')}</p>}
    </>
  );
};

export default BirthdayNotice;
