import { useState } from 'react';
import { canShare, inviteMessage, whatsappUrl } from './inviteShare';
import InviteQr from './InviteQr';

// שליחת קישור ההזמנה לטיול: בטלפון נפתח חלון השיתוף (וואטסאפ, הודעה, מייל...), ובמחשב
// הודעה מוכנה בוואטסאפ. ההודעה כוללת את שם הטיול, התאריכים והקישור (inviteShare.js).
// לצידו העתקה של הקישור בלבד, למי שרוצה להדביק אותו בעצמו, וקוד QR לסריקה מהמסך או מדף מודפס
const InviteShare = ({ code, name, start, end }) => {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const message = inviteMessage({ name, start, end, code });

  const share = async () => {
    try {
      await navigator.share(message);
    } catch (err) {
      // ביטול של חלון השיתוף הוא לא תקלה. בכל תקלה אחרת פותחים את וואטסאפ
      if (err?.name !== 'AbortError') window.open(whatsappUrl(message), '_blank', 'noopener');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.url);
      setCopied(true);
    } catch {
      window.prompt('העתיקו את הקישור:', message.url);
    }
  };

  return (
    <>
      {canShare() ? (
        <button type="button" className="btn btn--primary btn--sm" onClick={share}>📤 לשלוח הזמנה</button>
      ) : (
        <a href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer" className="btn btn--primary btn--sm">📤 לשלוח בוואטסאפ</a>
      )}
      <button type="button" className="btn btn--outline btn--sm" onClick={copy}>{copied ? '✓ הקישור הועתק' : '🔗 העתקת קישור'}</button>
      <button type="button" className="btn btn--outline btn--sm" aria-expanded={showQr} onClick={() => setShowQr(!showQr)}>
        {showQr ? 'להסתיר את הקוד' : '🔳 קוד QR'}
      </button>
      {showQr && <InviteQr url={message.url} name={name} />}
    </>
  );
};

export default InviteShare;
