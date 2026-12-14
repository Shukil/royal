import { lazy, Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { destinations, guideOrder } from './destinations';
import { photos } from './photos';
import Gallery, { Photo } from './Gallery';
import Spots from './Spots';
import CurrencyRates from './CurrencyRates';
import Weather from './Weather';
import TravelWarning from './TravelWarning';
import CountryCard from './CountryCard';
import { countryCard, GUIDE_COUNTRY } from './countryInfo';
import Phrasebook from './Phrasebook';
import { guideLanguage, languages } from './phrases';
import { tripDays } from './tripDays';
import { portInfo } from './portInfo';
import { mapPoints } from './mapData';

// האזור של היעד ב-Google Maps (סביב הנמל), למי שמעדיף את האפליקציה של Google
const googleArea = (id) => {
  const port = mapPoints[id]?.find((p) => p.kind === 'port');
  return port && `https://www.google.com/maps/@?api=1&map_action=map&center=${port.lat},${port.lon}&zoom=13`;
};
import { DriverCard, ShipOrSelf, Tickets, TimeBudget } from './PortPlanning';

const GuideMap = lazy(() => import('./GuideMap'));

// שם המדינה של היעד, לכותרת של כרטיס המדינה
const countryCardName = (code) => countryCard(code)?.name || 'המדינה';

const toc = [
  { id: 'port', label: 'הנמל' },
  { id: 'time', label: 'כמה זמן יש' },
  { id: 'ship-tour', label: 'סיור או לבד' },
  { id: 'tickets', label: 'כרטיסים ושעות' },
  { id: 'driver', label: 'כרטיס לנהג' },
  { id: 'about', label: 'על היעד' },
  { id: 'country', label: 'חשמל וטיפים' },
  { id: 'weather', label: 'מזג אוויר' },
  { id: 'photos', label: 'תמונות' },
  { id: 'routes', label: 'מסלולים' },
  { id: 'sites', label: 'אתרים' },
  { id: 'map', label: 'מפה' },
  { id: 'food', label: 'אוכל' },
  { id: 'shopping', label: 'קניות' },
  { id: 'transport', label: 'תחבורה וטיפים' },
  { id: 'phrases', label: 'מילים שימושיות' },
];

const DestinationGuide = () => {
  const { id } = useParams();
  const d = destinations[id];
  if (!d) return <Navigate to="/guides" replace />;

  const pics = photos[id];
  // יום הנמל במסלול: שעת עגינה, All Aboard ויום בשבוע
  const day = tripDays.find((t) => t.guide?.to === `/guide/${id}` && t.boardBy);
  const planDate = day?.date;
  const info = portInfo[id];
  const index = guideOrder.indexOf(id);
  const prev = guideOrder[index - 1];
  const next = guideOrder[index + 1];

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">המדריך ל{d.name}</h1>
          <p className="card__lead">{d.lead}</p>
          <p className="card__lead">{d.day}</p>
        </header>

        <div className="card__body">
          <nav className="toc" aria-label="תוכן המדריך">
            {toc.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="toc__link">{t.label}</a>
            ))}
          </nav>

          <TravelWarning country={GUIDE_COUNTRY[id]} compact />

          {planDate && (
            <p className="plan-link">
              <Link to={`/plan?day=${planDate}`} className="btn btn--outline btn--sm">📋 התוכנית שלנו ליום הזה</Link>
            </p>
          )}

          <section className="section prose" id="port">
            <h2 className="section__title">הנמל: {d.port.title}</h2>
            <ul>
              {d.port.items.map((i) => <li key={i}>{i}</li>)}
            </ul>
            {pics?.port && <Photo photo={pics.port} className="photo--wide" />}
          </section>

          {info && day && (
            <section className="section" id="time">
              <h2 className="section__title">כמה זמן באמת יש</h2>
              <TimeBudget timing={info.timing} day={day} />
            </section>
          )}

          {info && (
            <section className="section" id="ship-tour">
              <h2 className="section__title">סיור של הספינה או לבד?</h2>
              <ShipOrSelf ship={info.ship} />
            </section>
          )}

          {info && (
            <section className="section" id="tickets">
              <h2 className="section__title">כרטיסים, מחירים ושעות</h2>
              <Tickets tickets={info.tickets} day={day} />
            </section>
          )}

          {info && (
            <section className="section" id="driver">
              <h2 className="section__title">כרטיס לנהג: חזרה לספינה</h2>
              <p className="prose">מראים את המסך לנהג המונית. עובד גם בלי אינטרנט.</p>
              <DriverCard driver={info.driver} day={day} />
            </section>
          )}

          <section className="section" id="about">
            <h2 className="section__title">על {d.name} בקצרה</h2>
            <dl className="facts">
              {d.facts.map((f) => (
                <div key={f.label} className={f.currencies ? 'fact fact--wide' : 'fact'}>
                  <dt>{f.label}</dt>
                  <dd>{f.currencies ? <CurrencyRates codes={f.currencies} note={f.note} /> : f.value}</dd>
                </div>
              ))}
            </dl>
            <p className="prose">{d.about}</p>
          </section>

          <section className="section" id="country">
            <h2 className="section__title">חשמל, טיפים ונסיעה ב{countryCardName(GUIDE_COUNTRY[id])}</h2>
            <CountryCard country={GUIDE_COUNTRY[id]} />
          </section>

          <section className="section" id="weather">
            <h2 className="section__title">מזג האוויר</h2>
            <Weather id={id} />
          </section>

          {pics?.gallery && (
            <section className="section" id="photos">
              <h2 className="section__title">תמונות מ{d.name}</h2>
              <Gallery photos={pics.gallery} />
            </section>
          )}

          <section className="section" id="routes">
            <h2 className="section__title">מסלולים מומלצים</h2>
            <div className="routes">
              {d.routes.map((r) => (
                <div key={r.title} className="route">
                  <h3 className="route__title">{r.title}</h3>
                  <ol className="route__stops">
                    {r.stops.map((s) => <li key={s}>{s}</li>)}
                  </ol>
                  <p className="route__note">{r.note}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="section" id="sites">
            <h2 className="section__title">אתרים שכדאי להכיר</h2>
            <div className="sites">
              {d.sites.map((s) => (
                <details key={s.name} className="site">
                  <summary className="site__summary">
                    <span>{s.name}</span>
                    <span className="site__en" dir="ltr">{s.en}</span>
                  </summary>
                  <p className="site__body">{s.body}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="section" id="map">
            <h2 className="section__title">מפה</h2>
            <p className="field__hint">⚓ הנמל, והמספרים לפי רשימת האתרים. לחיצה על נקודה פותחת ניווט ב-Google Maps.</p>
            <Suspense fallback={<p className="empty">טוען מפה…</p>}>
              <GuideMap id={id} />
            </Suspense>
            {googleArea(id) && (
              <p className="plan-link">
                <a href={googleArea(id)} target="_blank" rel="noreferrer" className="btn btn--outline btn--sm">
                  🗺️ פתיחת האזור ב-Google Maps
                </a>
              </p>
            )}
          </section>

          <section className="section" id="food">
            <h2 className="section__title">אוכל</h2>
            <p className="prose">{d.food.intro}</p>
            <Spots items={d.food.spots} />
            <p className="tip">הרשימה כוללת מקומות ותיקים ומוכרים, אבל כדאי לבדוק שעות פתיחה לפני שהולכים.</p>
          </section>

          <section className="section" id="shopping">
            <h2 className="section__title">קניות</h2>
            <Spots items={d.shopping} />
          </section>

          <section className="section" id="transport">
            <h2 className="section__title">תחבורה וטיפים</h2>
            <div className="table-wrap">
              <table className="metro">
                <thead>
                  <tr>
                    <th scope="col">קו / יעד</th>
                    <th scope="col">אמצעי</th>
                    <th scope="col">פרטים</th>
                  </tr>
                </thead>
                <tbody>
                  {d.transport.map((t) => (
                    <tr key={t.stop}>
                      <td dir="auto">{t.stop}</td>
                      <td>{t.line}</td>
                      <td>{t.what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="prose">
              <ul>
                {d.tips.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
          </section>

          <section className="section" id="phrases">
            <h2 className="section__title">מילים שימושיות ב{languages[guideLanguage[id]].name}</h2>
            <Phrasebook lang={guideLanguage[id]} />
          </section>

          <nav className="guide-nav" aria-label="מדריכים נוספים">
            {prev ? (
              <Link to={`/guide/${prev}`} className="quick-link">→ {destinations[prev].name}</Link>
            ) : (
              <Link to="/rome-guide" className="quick-link">→ רומא</Link>
            )}
            <Link to="/itinerary" className="quick-link">🗺️ המסלול המלא</Link>
            {next && <Link to={`/guide/${next}`} className="quick-link">{destinations[next].name} ←</Link>}
          </nav>
        </div>
      </article>
    </div>
  );
};

export default DestinationGuide;
