import { useMemo } from 'react';
import { qrCode, qrPath } from './qr';

// קוד QR לקישור ההזמנה (qr.js, בלי ספרייה ובלי שירות חיצוני). רקע לבן תמיד, גם במצב כהה,
// כדי שמצלמה תזהה אותו. מי שסורק עובר להצטרפות לטיול (Join.jsx)
export const QrSvg = ({ text, label }) => {
  const qr = useMemo(() => qrCode(text), [text]);
  const view = qr.size + 8;
  return (
    <svg className="invite-qr__code" viewBox={`0 0 ${view} ${view}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={view} height={view} fill="#fff" />
      <path d={qrPath(qr.modules)} fill="#000" />
    </svg>
  );
};

// דף להדפסה בחלון נפרד: הקוד, שם הטיול והקישור
const printQr = (svg, title, url) => {
  const w = window.open('', '_blank');
  if (!w) return;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  w.document.write(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;padding:2rem}svg{width:12cm;height:12cm}p{font-size:14pt}</style>
</head><body><h1>${esc(title)}</h1>${svg.outerHTML}<p>סורקים במצלמה של הטלפון ומצטרפים לטיול</p><p dir="ltr">${esc(url)}</p></body></html>`);
  w.document.close();
  w.focus();
  w.print();
};

const InviteQr = ({ url, name }) => {
  const title = name ? `הצטרפות ל${name}` : 'הצטרפות לטיול';
  return (
    <div className="invite-qr">
      <QrSvg text={url} label={`קוד QR: ${title}`} />
      <p className="field__hint">סורקים במצלמה של הטלפון ועוברים ישר להצטרפות.</p>
      <button
        type="button"
        className="btn btn--outline btn--sm"
        onClick={(e) => printQr(e.currentTarget.closest('.invite-qr').querySelector('svg'), title, url)}
      >
        🖨️ להדפסה
      </button>
    </div>
  );
};

export default InviteQr;
