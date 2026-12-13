import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const DAY = 24 * 60 * 60

// גרסת האתר (7 התווים הראשונים של ה-commit ש-Vercel בונה), כדי לדעת בדף "תקלות באתר" באיזו גרסה קרתה תקלה.
// משתני VITE_ מגיעים לקוד דרך import.meta.env (src/errorReport.js)
const env = globalThis.process?.env
if (env && !env.VITE_APP_VERSION) env.VITE_APP_VERSION = (env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)

// https://vite.dev/config/
// הספריות (React, הנתב, axios) נארזות בקובץ נפרד מהקוד של האתר. הן כמעט לא משתנות, אז עדכון של האתר
// מוריד מחדש רק את הקוד שלנו ולא את הספריות (חשוב באינטרנט האיטי של הספינה).
// react-dom/server משמש רק את החיפוש, ונשאר בקובץ של החיפוש
const VENDOR_RE = /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|axios|cookie|set-cookie-parser)[\\/]/
const SERVER_RENDER_RE = /react-dom[\\/](server|cjs[\\/]react-dom-server)/

export default defineConfig({
  // לוח ימי הטיול נמצא בתיקיית השרת (utils/tripSchedule.json) ומשותף לשרת ולאתר.
  // בבנייה זה עובד לבד; שרת הפיתוח צריך רשות לקרוא את הקובץ הזה מחוץ לתיקיית האתר
  server: {
    fs: { allow: ['.', '../utils/tripSchedule.json'] },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: (id) => (VENDOR_RE.test(id) && !SERVER_RENDER_RE.test(id) ? 'vendor' : null) }],
        },
      },
    },
  },
  plugins: [
    react(),
    // אפליקציה שמתקינים במסך הבית ועובדת גם בלי אינטרנט (על הספינה האינטרנט בתשלום).
    // קבצי האתר נשמרים מראש; נתונים מהשרת, תמונות ושערי מטבע נשמרים בפעם הראשונה שנטענים
    VitePWA({
      // גרסה חדשה לא נכנסת לבד: היא מחכה, והאתר שואל אם לעדכן (appUpdate.js, UpdatePrompt.jsx).
      // כך הדף לא מתרענן באמצע הקלדה, ודף פתוח לא מבקש קבצים של גרסה שכבר נמחקה
      registerType: 'prompt',
      injectRegister: false, // הרישום נעשה ב-main.jsx
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Odyssey of the Seas · אוגוסט 2027',
        short_name: 'האודיסי',
        description: 'לו״ז, מדריכי יעדים ופרטי החדרים להפלגה המשפחתית',
        lang: 'he',
        dir: 'rtl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#021d49',
        background_color: '#021d49',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // בלי skipWaiting: גרסה חדשה נכנסת רק כשמאשרים אותה, או כשהאתר נסגר לגמרי ונפתח מחדש.
        // clientsClaim נשאר: בביקור הראשון הדף עובר לעבוד דרך ה-Service Worker מיד (ושמירת הנתונים
        // לשימוש בלי אינטרנט מתחילה כבר אז). בעדכון זה קורה רק אחרי האישור, כשהדף נטען מחדש
        clientsClaim: true,
        // התראות לטלפון (public/push-sw.js)
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            // נתונים מהשרת (לו״ז, חדר, צ׳ק ליסטים): קודם מהרשת, ואם אין חיבור - העותק האחרון.
            // רק GET נשמר. סימונים בצ׳ק ליסטים ובמשימות נשמרים בטלפון ונשלחים כשהחיבור חוזר (src/outbox.js).
            // הכפתור "להתכונן להפלגה" (src/offlinePrep.js) טוען לכאן מראש את כל מה שהמשתמש צריך.
            // דף עדכוני האתר לא נשמר: שרת רדום ב-Render מתעורר ביותר מ-10 שניות, ואז היה מוצג עותק ישן.
            // גם בדיקת החיים (/api/health) לא נשמרת: היא קיימת רק כדי להעיר את השרת.
            // ודף ניהול המשפחות לא נשמר: מנהל צריך לראות תמיד את המצב העדכני
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') &&
              !url.pathname.startsWith('/api/auth/') &&
              !url.pathname.startsWith('/api/updates') &&
              !url.pathname.startsWith('/api/admin') &&
              // הקבצים של יומן הזיכרונות: הדפדפן שומר אותם לבד (Cache-Control בשרת), ותמונות לא נכנסות לכאן
              !url.pathname.startsWith('/api/journal/photos/') &&
              url.pathname !== '/api/health',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api',
              // על Wi-Fi של ספינה שמחובר אבל לא עונה, אחרי 4 שניות מוצג העותק השמור (ולא אחרי 10)
              networkTimeoutSeconds: 4,
              // כל אירוע בלו״ז הוא כתובת משלו, ועוד התוכנית ונקודת המפגש לכל יום
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // תמונות מ-Wikimedia (נטענות ב-CORS, ראו Gallery.jsx)
            urlPattern: ({ url }) => url.hostname.endsWith('wikimedia.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'photos',
              // כל תמונה בשני גדלים (960 ו-500, thumb.js)
              expiration: { maxEntries: 200, maxAgeSeconds: 90 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // שערי מטבע (CurrencyRates.jsx): התאריך מוצג ליד השער, כך שעותק ישן מזוהה
            urlPattern: ({ url }) => url.hostname === 'api.frankfurter.dev',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'rates',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // אריחי המפה במדריכים (GuideMap.jsx, נטענים ב-CORS). נשמרים אזורים שכבר הוצגו,
            // ומה שהכפתור "להתכונן להפלגה" טוען מראש (עד 80 אריחים לכל מפה)
            urlPattern: ({ url }) => url.hostname === 'tile.openstreetmap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 800, maxAgeSeconds: 30 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // אזהרות מסע רשמיות (TravelWarning.jsx)
            urlPattern: ({ url }) => url.hostname === 'data.gov.il',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'travel-warnings',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // תחזית מזג אוויר (Weather.jsx)
            urlPattern: ({ url }) => url.hostname === 'api.open-meteo.com',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'weather',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 20, maxAgeSeconds: 7 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
