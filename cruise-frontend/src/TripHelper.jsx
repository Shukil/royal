import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from './api';
import { getToken, useUser } from './session';
import { useTripClock } from './tripDays';
import { GROUPS, QUESTIONS, answerQuestion, portDayDate } from './tripHelper';

// "שאלות מהירות": כפתור לכל שאלה נפוצה, בארבע קבוצות, והתשובה נבנית מהנתונים שכבר יש באתר (tripHelper.js).
// מה שצריך מהשרת נטען רק כשלוחצים על שאלה שצריכה אותו (ובלי אינטרנט מהעותק השמור, אם יש).
// בלי בינה מלאכותית, שום דבר לא נשלח החוצה. תצוגה מקדימה כמו במסך "היום": /helper?day=2027-08-17&time=21:00

// מאיפה כל מקור נטען. השרת מחזיר רק את מה שמותר למשתמש המחובר לראות (הלו״ז שלו, החדר שלו)
const SOURCES = {
  events: () => api.get('/events').then((res) => res.data.events),
  shipClock: () => api.get('/ship-clock').then((res) => res.data.days),
  plan: () => api.get('/plan').then((res) => res.data),
  tasks: () => api.get('/tasks').then((res) => res.data),
  checklist: () => api.get('/personal-checklist').then((res) => res.data),
  cabinTasks: ({ user }) => api.get(`/cabin-tasks/${user.cabinNumber}`).then((res) => res.data),
  portDay: ({ now }) => api.get(`/port-day/${portDayDate(now)}`).then((res) => res.data),
};

// מתי אין מה לטעון (התשובה מטפלת בזה בעצמה)
const skip = {
  cabinTasks: ({ user }) => !user?.cabinNumber,
  portDay: ({ now }) => !portDayDate(now),
};

const useHelperData = (user, now) => {
  const [data, setData] = useState({});
  const asked = useRef(new Set());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // portDay תלוי בתאריך, אז נטען שוב כשהיום מתחלף
  const portDate = portDayDate(now);

  const load = useCallback((keys) => {
    if (!getToken()) return;
    keys.forEach((key) => {
      const ctx = { user, now };
      const id = key === 'portDay' ? `portDay:${portDate}` : key;
      if (skip[key]?.(ctx) || asked.current.has(id)) return;
      asked.current.add(id);
      setData((d) => ({ ...d, [key]: { status: 'loading', value: null } }));
      SOURCES[key](ctx)
        .then((value) => alive.current && setData((d) => ({ ...d, [key]: { status: 'ready', value } })))
        .catch(() => {
          asked.current.delete(id);
          if (alive.current) setData((d) => ({ ...d, [key]: { status: 'error', value: null } }));
        });
    });
  }, [user, now, portDate]);

  return { data, load };
};

const Answer = ({ question, answer }) => (
  <section className="helper__answer" aria-live="polite" aria-label="התשובה">
    <p className="helper__asked">{question.label}</p>
    <h3 className="helper__title">{answer.title}</h3>
    {answer.lines.length > 0 && (
      <ul className="helper__lines">
        {answer.lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    )}
    {answer.link && <Link to={answer.link.to} className="helper__link">{answer.link.label} ←</Link>}
  </section>
);

const TripHelper = () => {
  const user = useUser();
  const { now, preview } = useTripClock();
  const { data, load } = useHelperData(user, now);
  const [asked, setAsked] = useState(null);

  const question = QUESTIONS.find((q) => q.id === asked);
  const answer = question && answerQuestion(asked, { now, user, data });

  const ask = (q) => {
    setAsked(q.id);
    load(q.needs);
  };

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">שאלות מהירות</h1>
          <p className="card__lead">בוחרים שאלה, והתשובה מגיעה מהלו״ז, משעות הספינה, מהמדריכים ומהפרטים שלך באתר.</p>
        </header>

        <div className="card__body">
          {preview && <p className="alert alert--info" role="status">👀 תצוגה מקדימה: התשובות כאילו עכשיו היום והשעה מהכתובת.</p>}

          {GROUPS.map((group) => (
            <section key={group.id} className={`helper__group helper__group--${group.id}`} aria-labelledby={`helper-${group.id}`}>
              <h2 className="helper__group-title" id={`helper-${group.id}`}>{group.title}</h2>
              <div className="helper__questions" role="group" aria-labelledby={`helper-${group.id}`}>
                {group.questions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={q.id === asked ? 'helper__question helper__question--active' : 'helper__question'}
                    aria-pressed={q.id === asked}
                    onClick={() => ask(q)}
                  >
                    <span aria-hidden="true">{q.emoji}</span> {q.label}
                  </button>
                ))}
              </div>
              {answer && group.questions.includes(question) && <Answer question={question} answer={answer} />}
            </section>
          ))}

          <p className="field__hint">
            השעות לפי לוח ההפלגות. השעות הסופיות מופיעות בתוכנייה היומית של הספינה ובאפליקציה של Royal Caribbean.
            בחירום אמיתי מתקשרים קודם ל-112.
          </p>
        </div>
      </article>
    </div>
  );
};

export default TripHelper;
