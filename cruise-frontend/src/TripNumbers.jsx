import { tripDays } from './tripDays';
import { features } from './tripSchedule';
import { busiestDay, numberRows, tripNumbers } from './tripNumbers';
import { bookSummary } from './memoryBook';
import { dayLabel } from './planChecks';

// "הטיול במספרים" (tripNumbers.js). journalDays: הימים מספר הזיכרונות, כשהם נטענו
const TripNumbers = ({ journalDays = null, title = 'הטיול במספרים' }) => {
  const numbers = tripNumbers(tripDays, features);
  const journal = journalDays ? bookSummary(journalDays) : null;
  const rows = numberRows(numbers, { cruise: features.cruise, journal });
  const top = journalDays ? busiestDay(journalDays) : null;
  const topDay = top && tripDays.find((d) => d.date === top.date);
  return (
    <section className="trip-numbers" aria-label={title}>
      <h2 className="trip-numbers__title">{title}</h2>
      <dl className="trip-numbers__grid">
        {rows.map((r) => (
          <div key={r.label} className="trip-numbers__item">
            <dt className="trip-numbers__label">{r.label}</dt>
            <dd className="trip-numbers__value">{r.value}</dd>
            {r.note && <dd className="trip-numbers__note">{r.note}</dd>}
          </div>
        ))}
      </dl>
      {topDay && (
        <p className="trip-numbers__note">
          📸 היום עם הכי הרבה תמונות: {topDay.emoji} {topDay.place} ({dayLabel(topDay)}), {top.photos} תמונות.
        </p>
      )}
    </section>
  );
};

export default TripNumbers;
