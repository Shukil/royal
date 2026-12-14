import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './installPrompt' // תופס את הצעת ההתקנה של הדפדפן כבר בטעינה
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import { localDate, markUpdateWaiting, reloadPage, setUpdater, shouldCheckForUpdate } from './appUpdate'
import { reloadOnceForNewVersion } from './pageErrors'
import { startErrorReporting } from './errorReport'
import { startTripSync } from './tripSync'
import { startTextSize } from './textSize'

// האתר עובד גם בלי אינטרנט (vite.config.js). כשעולה גרסה חדשה היא מחכה, ומוצגת שאלה אם לעדכן
// (UpdatePrompt.jsx), במקום שהדף יתרענן לבד באמצע שימוש. בודקים עדכונים גם כשחוזרים לאתר
// (מעבר בין אפליקציות או לשוניות), אבל לא בימי ההפלגה ולא במצב חיסכון בנתונים (appUpdate.js)
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: markUpdateWaiting,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      const check = shouldCheckForUpdate({
        visible: document.visibilityState === 'visible',
        online: navigator.onLine,
        saveData: Boolean(navigator.connection?.saveData),
        date: localDate(),
      })
      if (check) registration.update().catch(() => {})
    })
  },
})
setUpdater(updateSW)

// קובץ של דף לא נטען (בדרך כלל כי עלתה גרסה חדשה): טוענים מחדש פעם אחת, ואם זה לא עזר
// מוצג מסך השגיאה (ErrorBoundary.jsx)
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForNewVersion({ reload: reloadPage })) event.preventDefault()
})

// גודל הטקסט שנבחר בפרופיל במכשיר הזה, לפני שהדף מוצג (textSize.js)
startTextSize()

// שגיאות בקוד נשלחות לדף "תקלות באתר" של המנהלים, בלי פרטים אישיים (errorReport.js)
startErrorReporting()

// הטיול מהשרת (הימים, התאריכים ושעות הנמל) נשמר במכשיר לפתיחה הבאה (tripSync.js)
startTripSync()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
