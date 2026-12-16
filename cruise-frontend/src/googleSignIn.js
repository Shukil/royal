import api from './api';

// "התחברות עם גוגל" (Google Identity Services). המזהה מגיע מהשרת (GOOGLE_CLIENT_ID ב-Render),
// כך שאין צורך בהגדרה נוספת ב-Vercel. בלי מזהה, או בלי אינטרנט, הכפתור פשוט לא מוצג
const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let configRequest = null;
export const googleClientId = () => {
  configRequest ||= api
    .get('/auth/google-config')
    .then((res) => res.data?.clientId || null)
    .catch(() => {
      // בלי תשובה (למשל בלי אינטרנט) מנסים שוב בפעם הבאה שהדף נפתח
      configRequest = null;
      return null;
    });
  return configRequest;
};

let scriptRequest = null;
export const loadGoogle = () => {
  scriptRequest ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google);
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error('Google sign-in missing')));
    script.onerror = () => {
      scriptRequest = null;
      script.remove();
      reject(new Error('Google sign-in failed to load'));
    };
    document.head.appendChild(script);
  });
  return scriptRequest;
};
