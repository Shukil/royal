import { useEffect, useRef, useState } from 'react';
import { googleClientId, loadGoogle } from './googleSignIn';

// הכפתור של גוגל עצמו, בראש דפי ההתחברות וההרשמה. onCredential מקבל את ה-ID token שהשרת בודק
// (routes/auth.js). text: signin_with / signup_with / continue_with, כמו בכפתורים של גוגל
const GoogleButton = ({ onCredential, text = 'continue_with', disabled = false }) => {
  const box = useRef(null);
  const handler = useRef(onCredential);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    handler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clientId = await googleClientId();
      if (!clientId || cancelled) return;
      const google = await loadGoogle().catch(() => null);
      if (!google || cancelled || !box.current) return;
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => handler.current?.(response.credential),
        ux_mode: 'popup',
        context: text === 'signup_with' ? 'signup' : 'signin',
        itp_support: true,
      });
      google.accounts.id.renderButton(box.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text,
        logo_alignment: 'center',
        locale: 'he',
        // גוגל מקבל רוחב עד 400 פיקסלים
        width: Math.min(box.current.offsetWidth || 320, 400),
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <div className={`google-signin${disabled ? ' google-signin--busy' : ''}`} aria-busy={disabled || undefined}>
      <div ref={box} className="google-signin__button" />
      {ready && (
        <p className="auth__or">
          <span>או עם מייל וסיסמה</span>
        </p>
      )}
    </div>
  );
};

export default GoogleButton;
