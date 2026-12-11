import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircleQuestionMark } from 'lucide-react';
import { OPEN_EVENT } from './helperChatOpen';

// "שאלות מהירות" בצורת צ׳אט: כפתור צף בכל מסך באתר (למי שמחובר), שפותח חלון צ׳אט.
// החלון עצמו נטען רק בפתיחה הראשונה, כי הוא מביא איתו את המדריכים ומזג האוויר.
// דפים אחרים פותחים אותו עם openHelperChat() מ-helperChatOpen.js (למשל הכפתור במסך היום)
const HelperChatPanel = lazy(() => import('./HelperChatPanel'));


const HelperChat = () => {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const button = useRef(null);

  const show = useCallback(() => {
    setLoaded(true);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, [show]);

  return (
    <>
      {!open && (
        <button
          ref={button}
          type="button"
          className="chat-fab"
          onClick={show}
          aria-haspopup="dialog"
          aria-label="שאלות מהירות: פתיחת הצ׳אט"
        >
          <MessageCircleQuestionMark aria-hidden="true" size={26} strokeWidth={2} />
          <span className="chat-fab__label">שאלות</span>
        </button>
      )}
      {loaded && (
        <Suspense fallback={null}>
          <HelperChatPanel open={open} onClose={close} />
        </Suspense>
      )}
    </>
  );
};

export default HelperChat;
