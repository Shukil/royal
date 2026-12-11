import { Component } from 'react';
import { errorScreenText, isChunkLoadError, reloadOnceForNewVersion } from './pageErrors';
import { reloadPage } from './appUpdate';
import { reportError } from './errorReport';

// מסך שגיאה במקום דף לבן. בלי זה, תקלה באחד הדפים משאירה מסך ריק, ועל הספינה אין דרך לחזור.
// עוטף את תוכן הדף (App.jsx, מתאפס במעבר לדף אחר) ואת כל האתר (main.jsx).
// כשדף לא נטען כי עלתה גרסה חדשה (pageErrors.js), טוענים מחדש פעם אחת לבד.
// כשמסך השגיאה מופיע נשלח דיווח קצר לדף "תקלות באתר" של המנהלים (errorReport.js).
// הכפתורים הם קישורים וטעינות רגילות ולא ניווט של React, כדי שיעבדו גם אם האתר עצמו נתקע
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, reloading: false };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('תקלה בדף', error, info?.componentStack);
    if (isChunkLoadError(error) && reloadOnceForNewVersion({ reload: reloadPage })) {
      this.setState({ reloading: true });
      return;
    }
    // מסך השגיאה מופיע: מדווחים למנהלים (בלי פרטים אישיים, errorReport.js)
    reportError('screen', error);
  }

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;

    if (reloading) {
      return (
        <section className="error-screen" role="status">
          <p>טוען את הגרסה החדשה של האתר…</p>
        </section>
      );
    }

    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    const { title, body } = errorScreenText({ chunk: isChunkLoadError(error), online });
    return (
      <section className="error-screen" role="alert">
        <h1>{title}</h1>
        <p>{body}</p>
        <div className="error-screen__actions">
          <button type="button" className="btn btn--primary" onClick={() => reloadPage()}>
            לטעון מחדש
          </button>
          <a className="btn btn--outline" href="/">
            לדף הבית
          </a>
        </div>
        <p className="error-screen__note">
          <a href="/emergency">למידע החירום</a>
        </p>
      </section>
    );
  }
}

export default ErrorBoundary;
