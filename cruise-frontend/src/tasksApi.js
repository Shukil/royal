import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from './api';
import { SYNCED, applyTasksPending, entriesOf, sendOrQueue, useOutbox } from './outbox';
import { getToken, useUser } from './session';

const DAY = 24 * 60 * 60 * 1000;

// "YYYY-MM-DD" של היום לפי השעון בטלפון
export const localDate = (ms = Date.now()) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const shortDate = (iso) => iso.split('-').reverse().join('.');

export const dueText = (due, today) => {
  const n = daysBetween(today, due);
  if (n === 0) return 'היום';
  if (n === 1) return 'מחר';
  if (n === -1) return 'אתמול';
  if (n < 0) return `לפני ${-n} ימים`;
  return `בעוד ${n} ימים`;
};

// המשימות מהשרת, עם פעולות. משותף לעמוד המשימות ולמסך "היום".
// סימון משימה עובד גם בלי חיבור: הוא נשמר בטלפון ונשלח כשהחיבור חוזר (outbox.js).
// הוספה, עריכה ומחיקה עדיין דורשות חיבור
export const useTasks = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const user = useUser();
  const userId = user?.id ? String(user.id) : null;
  const pending = entriesOf(useOutbox(), userId).filter((e) => e.kind === 'task-toggle');

  const load = useCallback(() => {
    if (!getToken()) return;
    api.get('/tasks').then((res) => setData(res.data)).catch((err) => setError(errorMessage(err, 'לא הצלחנו לטעון את המשימות.')));
  }, []);

  useEffect(load, [load]);

  // כשהסימונים שחיכו בטלפון נשלחו, טוענים מהשרת
  useEffect(() => {
    const onSynced = (e) => e.detail?.kinds?.includes('task-toggle') && load();
    window.addEventListener(SYNCED, onSynced);
    return () => window.removeEventListener(SYNCED, onSynced);
  }, [load]);

  const run = async (request) => {
    setError('');
    try {
      setData((await request()).data);
      return true;
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו לשמור. צריך חיבור לאינטרנט כדי לעדכן.'));
      return false;
    }
  };

  const toggle = async (task) => {
    setError('');
    try {
      const result = await sendOrQueue({
        area: 'tasks',
        entry: { kind: 'task-toggle', userId, id: task.id, from: task.done, done: !task.done },
        send: (opts) => api.put(`/tasks/${task.id}`, { done: !task.done }, opts),
      });
      if (result.response) setData(result.response.data);
      return true;
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו לשמור את הסימון.'));
      return false;
    }
  };

  return {
    data: applyTasksPending(data, pending),
    error,
    pendingCount: pending.length,
    toggle,
    create: (fields) => run(() => api.post('/tasks', fields)),
    update: (task, fields) => run(() => api.put(`/tasks/${task.id}`, fields)),
    remove: (task) => run(() => api.delete(`/tasks/${task.id}`)),
  };
};
