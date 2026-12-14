import { countryCard } from './countryInfo';

// חשמל, טיפים, צד הנסיעה וחירום במדינה של היעד (countryInfo.js). מדינה בלי מידע: לא מוצג כלום
const CountryCard = ({ country }) => {
  const card = countryCard(country);
  if (!card) return null;
  return (
    <div className="country-card">
      <dl className="facts">
        {card.facts.map((f) => (
          <div key={f.label} className="fact">
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <ul className="prose country-card__notes">
        <li><strong>🔌 מתאם:</strong> {card.adapter}</li>
        <li><strong>💶 טיפ:</strong> {card.tipping}</li>
      </ul>
    </div>
  );
};

export default CountryCard;
