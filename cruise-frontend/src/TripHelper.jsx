import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from './api';
import { getToken, useUser } from './session';
import { useTripClock } from './tripDays';
import { QUESTIONS, answerQuestion } from './tripHelper';

// "שאלות מהירות": כפתור לכל שאלה נפוצה, והתשובה נבנית מהנתונים שכבר יש באתר (tripHelper.js).
// הלו״ז ושעון הספינה נטענים מהשרת (ובלי אינטרנט מהעותק השמור). בלי בינה מלאכותית, שום דבר לא נשלח החוצה.
// תצוגה מקדימה כמו במסך "היום": /helper?day=2027-08-17&time=21:00
const useHelperData = () => {
  const [events, setEvents] = useState({ status: 'loading', list: null });
  const [shipDays, setShipDays] = useState(null);

  useEffect(() => {
    if (!getToken()) return undefined;
    let alive = true;
    api.get('/events')
      .then((res) => alive && setEvents({ status: 'ready', list: res.data.events }))
      .catch(() => alive && setEvents({ status: 'error', list: null }));
    api.get('/ship-clock')
      .then((res) => alive && setShipDays(res.data.days))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return { events, shipDays };
};

const TripHelper = () => {
  const user = useUser();
  const { now, preview } = useTripClock();
  const { events, shipDays } = useHelperData();
  const [asked, setAsked] = useState(null);

  const answer = asked && answerQuestion(asked, {
    now, user, shipDays, events: events.list, eventsStatus: events.status,
  });
  const question = QUESTIONS.find((q) => q.id === asked);

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">שאלות מהירות</h1>
          <p className="card__lead">בוחרים שאלה, והתשובה מגיעה מהלו״ז, משעות הספינה ומהפרטים שלך באתר.</p>
        </header>

        <div className="card__body">
          {preview && <p className="alert alert--info" role="status">👀 תצוגה מקדימה: התשובות כאילו עכשיו היום והשעה מהכתובת.</p>}

          <div className="helper__questions" role="group" aria-label="שאלות">
            {QUESTIONS.map((q) => (
              <button
                key={q.id}
                type="button"
                className={q.id === asked ? 'helper__question helper__question--active' : 'helper__question'}
                aria-pressed={q.id === asked}
                onClick={() => setAsked(q.id)}
              >
                <span aria-hidden="true">{q.emoji}</span> {q.label}
              </button>
            ))}
          </div>

          <section className="helper__answer" aria-live="polite" aria-label="התשובה">
            {answer ? (
              <>
                <p className="helper__asked">{question.label}</p>
                <h2 className="helper__title">{answer.title}</h2>
                {answer.lines.length > 0 && (
                  <ul className="helper__lines">
                    {answer.lines.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                )}
                {answer.link && <Link to={answer.link.to} className="helper__link">{answer.link.label} ←</Link>}
              </>
            ) : (
              <p className="helper__empty">בחרו שאלה למעלה.</p>
            )}
          </section>

          <p className="field__hint">
            השעות לפי לוח ההפלגות. השעות הסופיות מופיעות בתוכנייה היומית של הספינה ובאפליקציה של Royal Caribbean.
          </p>
        </div>
      </article>
    </div>
  );
};

export default TripHelper;
