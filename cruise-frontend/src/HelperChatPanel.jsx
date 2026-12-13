import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, SendHorizontal } from 'lucide-react';
import api from './api';
import { firstNameOf, getToken, useUser } from './session';
import { useTripClock } from './tripDays';
import { GROUPS, QUESTIONS, answerQuestion } from './tripHelper';
import { matchMessage, replyText } from './helperMatch';
import useHelperData from './useHelperData';

// חלון הצ׳אט של "שאלות מהירות". כותבים שאלה בחופשיות או בוחרים הצעה, והתשובה מגיעה בבועה.
// ההתאמה לפי מילות מפתח (helperMatch.js) והתשובות מהמידע שבאתר (tripHelper.js). בלי בינה מלאכותית.
// מה שכותבים נשאר בטלפון, חוץ משאלה שלא נמצאה לה תשובה: היא נשלחת לשרת בלי שם ובלי פרט על מי ששאל
// (routes/helper.js), נמחקת לבד אחרי 60 יום, ומנהלים רואים אותה בדף "פרטים לצ׳אט" כדי לשפר את הצ׳אט.
// השיחה עצמה נשמרת רק עד שסוגרים את הלשונית.
// הצ׳אט זוכר את התשובה האחרונה, כדי ש"ומחר?" או "ובמיקונוס?" ימשיכו אותה.
const MAX_LENGTH = 200;
const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
const groupOf = Object.fromEntries(GROUPS.flatMap((g) => g.questions.map((q) => [q.id, g])));
// כשלא מצאנו תשובה ואין משהו קרוב: השאלות הנפוצות
// (רק שאלות שיש בטיול הזה: בטיול שאינו הפלגה אין "מתי חוזרים לספינה")
const POPULAR = ['today', 'boardBy', 'nextEvent', 'sos'].filter((id) => byId[id]);

// שאלה בלי תשובה נשלחת לשרת, רק הטקסט. בלי אינטרנט היא פשוט לא נשלחת
const reportUnanswered = (text) => {
  if (!getToken() || text.length < 2) return;
  api.post('/helper/unanswered', { text }).catch(() => {});
};

const groupChips = () => GROUPS.map((g) => ({ type: 'group', id: g.id }));
const questionChips = (ids, dayId) => ids.map((id) => ({ type: 'q', id, dayId }));
// אחרי תשובה: עוד שאלות מאותה קבוצה (על אותו יום), ומעבר לנושאים אחרים
const chipsAfter = (id, dayId) => [
  ...questionChips(groupOf[id].questions.map((q) => q.id).filter((q) => q !== id).slice(0, 3), dayId),
  { type: 'groups' },
];

const chipLabel = (chip) => {
  if (chip.type === 'group') return GROUPS.find((g) => g.id === chip.id).title;
  if (chip.type === 'groups') return 'נושאים אחרים';
  const q = byId[chip.id];
  return `${q.emoji} ${q.label}`;
};

const Answer = ({ id, dayId, ctx, onLink }) => {
  const answer = answerQuestion(id, { ...ctx, dayId });
  return (
    <>
      <p className="chat__answer-title">{answer.title}</p>
      {answer.lines.length > 0 && (
        <ul className="chat__answer-lines">
          {answer.lines.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
      {answer.link && <Link to={answer.link.to} className="chat__link" onClick={onLink}>{answer.link.label} ←</Link>}
    </>
  );
};

let counter = 0;
const message = (fields) => {
  counter += 1;
  return { key: counter, ...fields };
};

const HelperChatPanel = ({ open, onClose }) => {
  const user = useUser();
  const { now, preview } = useTripClock();
  const { data, load } = useHelperData(user, now);
  const name = firstNameOf(user);
  const [messages, setMessages] = useState(() => [
    message({
      from: 'bot',
      text: `היי${name ? ` ${name}` : ''}! אפשר לכתוב שאלה על הטיול, או לבחור נושא:`,
      chips: groupChips(),
    }),
  ]);
  const [draft, setDraft] = useState('');
  // התשובה האחרונה, להמשך השיחה: { id, dayId }
  const [lastAnswer, setLastAnswer] = useState(null);
  const input = useRef(null);
  const log = useRef(null);

  // פוקוס לתיבת הכתיבה בפתיחה, ו-Escape סוגר
  useEffect(() => {
    if (!open) return undefined;
    input.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // גלילה לבועה האחרונה
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  const say = (...next) => setMessages((list) => [...list, ...next]);

  const answer = (id, dayId) => {
    load(byId[id].needs);
    setLastAnswer({ id, dayId });
    return message({ from: 'bot', answer: id, dayId, chips: chipsAfter(id, dayId) });
  };
  // ניסוח אחר בכל פעם, לפי מספר ההודעות בשיחה
  const botSays = (kind, chips) => message({ from: 'bot', text: replyText(kind, messages.length), chips });

  const pick = (chip) => {
    if (chip.type === 'group') {
      const group = GROUPS.find((g) => g.id === chip.id);
      say(message({ from: 'bot', text: `${group.title}: מה רצית לדעת?`, chips: questionChips(group.questions.map((q) => q.id)) }));
    } else if (chip.type === 'groups') {
      say(message({ from: 'bot', text: 'על מה עוד?', chips: groupChips() }));
    } else {
      say(message({ from: 'me', text: byId[chip.id].label }), answer(chip.id, chip.dayId));
    }
  };

  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const mine = message({ from: 'me', text });
    const result = matchMessage(text, { now, last: lastAnswer });
    if (result.kind === 'answer') return say(mine, answer(result.id, result.dayId));
    if (result.kind === 'choose') return say(mine, botSays('choose', questionChips(result.ids, result.dayId)));
    if (result.kind === 'none' || result.kind === 'empty') {
      if (result.kind === 'none') reportUnanswered(text);
      const ids = result.ids?.length ? result.ids : POPULAR;
      return say(mine, botSays('none', [...questionChips(ids), { type: 'groups' }]));
    }
    // שיחת חולין: שלום, תודה, מה נשמע, מי אתה, עזרה, ביי
    return say(mine, botSays(result.kind, result.kind === 'bye' ? [] : groupChips()));
  };

  const ctx = { now, user, data };
  const last = messages.at(-1);
  // בטלפון החלון מכסה את המסך, אז קישור בתשובה סוגר אותו
  const onLink = () => window.matchMedia('(max-width: 640px)').matches && onClose();

  return (
    <section className="chat" role="dialog" aria-modal="false" aria-labelledby="chat-title" hidden={!open}>
      <header className="chat__header">
        <div>
          <h2 className="chat__title" id="chat-title">שאלות מהירות</h2>
          <p className="chat__subtitle">תשובות מהלו״ז ומהמידע באתר</p>
        </div>
        <button type="button" className="chat__close" onClick={onClose} aria-label="סגירת הצ׳אט">
          <X aria-hidden="true" size={22} />
        </button>
      </header>

      <div className="chat__log" ref={log} role="log" aria-live="polite" aria-label="השיחה">
        {preview && <p className="chat__preview">👀 תצוגה מקדימה: התשובות כאילו עכשיו היום והשעה מהכתובת.</p>}
        {messages.map((m) => (
          <div key={m.key} className={m.from === 'me' ? 'chat__msg chat__msg--me' : 'chat__msg chat__msg--bot'}>
            <div className="chat__bubble">
              {m.answer ? <Answer id={m.answer} dayId={m.dayId} ctx={ctx} onLink={onLink} /> : m.text}
            </div>
            {m === last && m.chips?.length > 0 && (
              <div className="chat__chips">
                {m.chips.map((chip) => (
                  <button key={`${chip.type}-${chip.id || ''}-${chip.dayId || ''}`} type="button" className="chat__chip" onClick={() => pick(chip)}>
                    {chipLabel(chip)}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form className="chat__form" onSubmit={send}>
        <input
          ref={input}
          className="chat__input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_LENGTH}
          placeholder="למשל: מתי חוזרים לספינה?"
          aria-label="השאלה שלך"
          enterKeyHint="send"
          autoComplete="off"
        />
        <button type="submit" className="chat__send" aria-label="שליחה" disabled={!draft.trim()}>
          <SendHorizontal aria-hidden="true" size={20} />
        </button>
      </form>
      <p className="chat__fineprint">
        בחירום אמיתי מתקשרים קודם ל-112
        <br />
        שאלה שאין לי עליה תשובה נשמרת בלי שם, כדי לשפר את הצ׳אט
      </p>
    </section>
  );
};

export default HelperChatPanel;
