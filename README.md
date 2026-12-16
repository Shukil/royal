# Odyssey of the Seas · family cruise companion

A private web app for a group of families sailing together on Royal Caribbean's *Odyssey of the Seas* in August 2027 (Rome, Santorini and the Greek islands). It keeps the whole trip in one place: the shared schedule, each family's flights, cabin details, port-day plans, shared tasks, checklists and destination guides. It installs on the phone as an app and keeps working offline, because internet on the ship is paid and slow.

The interface is in Hebrew and right-to-left. Sign-up needs an invite code, so the live site is only open to the people on the trip.

## Features

- **Shared schedule:** trip events per family or for everyone, with comments, push notifications and "add to Google / Apple calendar".
- **Today and port days:** what the ship is doing right now, when to be back on board, a meeting point, and who has already returned to the ship. A "how far am I from the ship" card uses the phone's GPS, even offline, to show the distance and direction to the pier and the walking time against the time left. On port days, anyone not yet marked aboard gets a push 90 and 45 minutes before all-aboard time (earlier in Santorini), and family admins hear who is still missing about 20 minutes before. Site admins can turn these alerts off for everyone on the family admin page. Ship time can be set per day when it differs from local time.
- **Trip plan:** a shared day-by-day plan that flags items clashing with the ship's arrival and all-aboard times, with an "I'm joining" button (alone or with the whole family) that shows who is coming to each item.
- **Calendar subscription:** on the schedule page each person can create a private link to an iCalendar feed of their own schedule for the trip and add it once to Apple, Google or Outlook calendar, which then picks up changes by itself. It holds only the events that person can see, without those they marked "not coming". Only a hash of the link is stored; a new link replaces the old one, and it can be revoked (`routes/calendarFeed.js`, `utils/ics.js`).
- **Tasks and reminders:** a shared task list with owners and due dates, and a daily push reminder for tasks due today or tomorrow.
- **Cabins and checklists:** each traveller's cabin, a per-cabin checklist and a personal packing checklist, which starts from a list that fits the trip's type (our cruise, another cruise, a flight or a trip at home, `utils/packingDefaults.js`).
- **Souvenirs and shopping:** a personal list of what to buy, for whom and in which port. It is kept on the phone too, so it works ashore without internet, and each port day's items show on the today page.
- **Destination guides:** sights, food, maps (OpenStreetMap), photos from Wikimedia Commons with credits, weather (with the sunset time for each trip day, worked out on the phone so it shows offline and on sea days, and where to watch it), exchange rates, official travel warnings and a phrasebook with spoken audio.
- **My documents:** passport scans, boarding passes and insurance are kept only on the device (IndexedDB) and never uploaded.
- **Family admin:** site admins and family admins manage members, cabins and announcements to everyone.
- **Trips:** site admins create and edit trips (name, type: cruise, flight or a trip at home, dates, time zones and what happens each day, with port and back-on-board times on cruises) on the **טיולים** page, without touching code. In the primary trip only names, texts and times can change, since the schedule, plans and reminders are stored by its dates and days.
- **Weather on every trip:** on the **טיולים** page, site admins pick a city for each day (free Open-Meteo geocoding, saved as latitude and longitude). From 16 days before, the Today screen and the quick-questions chat show that day's forecast, with the sunset time for that place (`src/tripForecast.js`, `src/geocode.js`, `src/WeatherPlacePicker.jsx`). The cruise keeps its guide-based weather.
- **Local holidays:** when a trip day falls on a national public holiday in that day's country (Ferragosto in Italy on 15 August, for example), the plan, the Today screen (from the day before) and the chat say so, with a reminder that shops and sites may be closed. Holidays come from the free Nager.Date API in the browser and are kept on the device for a month, so they also work offline (`src/holidays.js`). The cruise days carry their country; on other trips it comes from the city picked for the weather.
- **Sign in with Google:** people can sign up and sign in with their Google account next to email and password. Sign-up with Google still needs an invite code, and the name comes from Google (or from the form). The server checks Google's signed ID token itself (`utils/googleAuth.js`: RS256 signature against Google's published keys, audience, issuer, expiry, verified email), so only the client ID is needed. A Google account with the same email as an existing account is linked to it; if that account's email was never verified, its password is dropped and its sessions are signed out, since whoever registered it did not prove the address. Accounts made with Google have no password until the person creates one through "forgot password".
- **Trip members and invites:** each trip has its own members, its own invite code and its own trip admins, and one person can belong to several trips. Whoever creates a trip becomes its admin; trip admins can show and replace the trip's invite code and make other members admins. Someone who already has an account joins another trip with its code. Every request runs in one trip (`?trip=<id>` or the `X-Trip` header, else the person's default trip, the cruise for its members), and the server filters every query to that trip and answers 403 for a trip the person is not a member of. The old `INVITE_CODE` keeps working for the cruise, so links already sent still work.
- **Emergency and quick questions by trip:** on trips other than the primary cruise, the emergency page and the quick-questions chat follow the trip's type: Israeli emergency numbers on a trip at home, 112, the Foreign Ministry situation room and travel warnings abroad, and ship-only questions only on cruises. Site admins add each trip's own emergency numbers (local police, embassy, guide, hotel) and a note on the **טיולים** page; they show on that trip's emergency page and in its chat.
- **My trips:** the site keeps the chosen trip on the device and sends it with every request (`src/tripSelection.js`, `src/api.js`). Members of more than one trip get a trip switcher in the menu, and "My trips" (`/trips`) lists the active trips, the finished ones (with their journal and memory book) and a form to join with a code. Invite links open `/join?code=…`, which joins a signed-in user or offers sign-up with the code. A share button next to each invite code sends the link with the trip's name and dates through the phone's share sheet, or as a ready WhatsApp message on a computer (`src/InviteShare.jsx`). Everything the site stores on the device for offline use (the trip days, the offline queue, the shopping list) is kept per trip; the cruise keeps its existing keys.
- **QR code to join:** next to every invite code, a QR code button shows the invite link as a code to scan from the screen, or to print on a page with the trip's name. The code is drawn in the browser by a small built-in encoder (`src/qr.js`), with no library or outside service.
- **Adapts to the trip:** on any trip other than our cruise, the pages written for the cruise (the Odyssey, Rome, the destination guides and the route) are hidden from the menu, search and old links, and the home page shows the trip's name, dates, a countdown, the today screen during the trip and shortcuts. Flights and trips at home have no ship clock or ship wording (`src/tripFeatures.js`).
- **What's new:** the home page shows what others added to the trip since the user last tapped "seen" on that device (plan items, events, polls, tasks and journal photos), counting only what that user can see (`src/WhatsNew.jsx`, `routes/whatsNew.js`).
- **Port-day checklist:** on a port day, the Today screen shows a short personal list to tick before going ashore (cruise card, ID and a passport copy, local cash, water, sunscreen, a charged phone), saved on the device per day (`src/portChecklist.js`, `src/PortDay.jsx`).
- **Passport validity:** each traveller enters only the month and year their passport expires (never the number) on the personal checklist, and the site says whether it is valid at least 6 months after the trip's last day. Site admins see who needs to renew on the readiness page. Not shown on trips at home (`utils/passport.js`, `routes/passport.js`).
- **Bigger text:** on the profile page each person picks normal, large or extra-large text. It is saved on that device only, and since the site's sizes are in rem, the whole site (pages, menu and chat) grows together (`src/textSize.js`).
- **Country card in the guides:** every destination guide, and the Rome guide, has a section with the socket types and voltage, whether an Israeli plug needs an adapter, the usual tip, the side of the road and the emergency number (`src/countryInfo.js`). It is static data, so it works offline.
- **Installable and offline:** a PWA that caches the site and the last server data, so the schedule and cabin details open without a connection.
- **Search** across guides, schedule, tasks and the plan.
- **Memories journal:** photos for each trip day, tagged by name with who is in them, plus one line per person per day. Photos are resized on the phone (which also strips the location) and stored in a Google Drive folder of the journal; uploads made without a connection wait on the phone and go up later. A printable memory book puts every day, photo and line on its own pages, to print or save as a PDF.
- **Photo of the day:** in the journal, everyone can pick one photo per day as the photo of the day (picking another moves their vote, and they can take it back). The photo with the most picks gets a ⭐ in the day's grid and opens that day in the memory book, across the full page. Only the number of picks is shown, not who picked (`routes/journal.js`, `src/memoryBook.js`).
- **The trip in numbers:** days, countries, ports and sea days, kilometres (straight line between the places) and, from the journal, photos, lines, people and the day with the most photos. It is in the memory book, and after the trip also at the top of the journal and on the trip's home page (`src/tripNumbers.js`).
- **Route map for every trip:** a map page (`/route`) for every trip, with a numbered pin for each place in the order of the days, a dashed line between them and a list of the dates. Consecutive days in one place are one stop. Each day's place is the guide's port, or the city the trip admin picked for the weather on the **טיולים** page; days with no place are counted so the admin can fill them in (`src/routeMap.js`, `src/RouteMap.jsx`). OpenStreetMap tiles, no key.
- **Birthdays on the trip:** on the profile page each person can add their birthday as a day and month only, with no year. When it falls on one of the trip's days, everyone on that trip sees 🎂 with their name on the Today screen (also the day before) and on that day in the trip plan (`utils/birthday.js`, `routes/birthdays.js`, `src/birthdays.js`). Someone born on 29 February is celebrated on the 28th in other years.
- **Export to Excel:** trip admins (and site admins) can download the current trip as an `.xlsx` file from the families admin page, with four right-to-left sheets: members (name, family, cabin, role), families, the day-by-day schedule and the tasks. Phones, emails and passport details are left out. The file is built in the browser by a small built-in writer (`src/xlsx.js`, `utils/tripExport.js`), with no library.
- **Comment alerts on events:** a new comment on an event sends a push to the people who care about it. On an event for the whole trip that is its creator, whoever said they are coming or maybe, whoever already commented and the person being replied to; on a family, personal or invite-only event it is everyone invited. The writer gets none. Anyone can delete their own comment; one that has replies stays in place as "התגובה נמחקה" so the replies keep their thread (`utils/commentRecipients.js`).
- **Polls with several answers:** when opening a poll you can tick "אפשר לבחור כמה תשובות" so each person can pick more than one answer; the count then shows how many people voted. While a poll is open, anyone who sees it can add an answer, up to ten answers in all and no duplicates (`routes/polls.js`, `src/Polls.jsx`).
- **Family shopping list:** next to the personal souvenir list, each family has a shared list for the current trip. Everyone in the family sees it, adds items, ticks them off and deletes them, and each row shows who added it and who bought it. Each change is saved on its own, so two people ticking at once do not overwrite each other. The shared list needs a connection; the personal one still works offline. Items for the day also show on the Today screen (`models/FamilyShoppingItem.js`, `routes/shoppingList.js`).
- **Plan change alerts:** when someone changes the time, name, booking or details of an item in a day plan, everyone who tapped "אני מצטרף" on it gets a push saying what changed (for example the new time instead of the old one). If the item is deleted they are told too. Whoever made the change gets none, and saving with no change sends nothing (`utils/planChange.js`, `routes/plan.js`).
- **Editing an announcement:** admins can edit an active announcement to everyone instead of deleting and rewriting it: change the text, optionally show it for a new length of time from now, and choose whether to send the push again (a small fix sends none). The banner shows when it was updated, and people who had closed it see the updated version again (`routes/announcements.js`, `src/AdminAnnouncements.jsx`).
- **Page tabs:** close pages are one menu item with tabs at the top: "המסלול" joins the list of cruise days and the route map, and "החדר" joins the cabin details and the cabin checklist. Each page keeps its own address, so old links still work, and on trips where a page is hidden only the tabs allowed there show (`src/pageGroups.js`, `src/PageTabs.jsx`).
- **Preparations page:** tasks, the personal checklist and documents are one menu item, "הכנות", with tabs at the top, so everything to sort out before the trip is in one place (`src/pageGroups.js`).
- **Menu groups and admin hub:** the menu has three groups: "הטיול" for daily pages (schedule, plan, preparations, polls, journal), "המסלול והספינה" (route, guides, ship, cabin) and "עוד", which ends with one-off tools such as print and install. For admins the seven admin pages are one item, "ניהול", that opens `/admin`, a page listing all admin tools, and every admin page links back to it (`src/adminPages.js`, `src/AdminHome.jsx`).
- **Bottom bar on phones:** below 960px a fixed bar at the bottom of the screen holds Home, schedule, plan, preparations and "עוד", which opens the full menu drawer (it replaces the top menu button). A `--bottom-nav` CSS variable keeps page content, the chat button and the drawer clear of it (`src/Sidebar.jsx`, `styles/shell.css`).
- **Home shortcuts:** one row of shortcuts (schedule, plan, preparations, polls, route, cabin) shows under the countdown before the trip, under the Today screen during it and on the home page of every other trip, three to a row on phones. Shortcuts to a tab group open its first tab allowed on that trip (`src/QuickLinks.jsx`).
- - **Anyone can open a trip:** any signed-in user opens a trip from My Trips and becomes its trip admin. Trip admins see and edit only their own trips (days, emergency numbers, invite code); site admins see all, and only they edit the primary cruise. Up to 20 trips per person.
- - **Sections per trip:** the trip admin turns site sections on or off for their trip (schedule, plan, tasks, checklist, documents, polls, journal, map, cabin, shopping). The menu, bottom bar, home shortcuts and routes follow `Trip.off` (keys in `utils/tripSections.json`). The server endpoints stay open.
- - **Invite per family:** each family gets its own invite link and QR code (`Family.inviteCode`, `POST /api/admin/families/:key/invite`). Signing up or joining with it puts the person straight into that family instead of guessing by last name. Trip admins create links for any family, family admins for their own; a new link replaces the old one.
- - **What's waiting per trip:** My Trips shows, under each active trip, the days until it starts, open polls you haven't voted in and open tasks assigned to you (`waiting` in `GET /api/trips`, `src/tripWaiting.js`).
- - **Flights and stays for every trip:** each family adds its flights and a place to sleep per night (`models/Travel.js`, `/api/travel`, page `/travel` in the preparations tabs). Everyone in the trip sees them; the family and trip admins edit. The home page shows today's flights and tonight's stay (or the next one), and the print backup lists them. It is a section the trip admin can turn off.
- **הטיימר לטיסה מתוך טיסות ולינה** - הטיימר לטיסה בדף הבית לוקח את הטיסה האחרונה של המשפחה שממריאה עד יום העלייה (`countdownFlight` ב-`travel.js`), ונופל לטיסה מהלו״ז כשאין כזו.
- **Print backup:** one A4 page per trip to print or save as a PDF in case the phone dies: the trip's days, the family's flights and phones, and the trip's emergency numbers (Israeli numbers at home, 112 and the Foreign Ministry abroad, plus the numbers site admins added), with back-on-board times and the muster station on cruises only (`src/printSheet.js`, `src/PrintBackup.jsx`).

## Tech stack

| Part | Stack |
| --- | --- |
| Site (`cruise-frontend/`) | React 19, React Router 7, Vite 8, vite-plugin-pwa (Workbox), Leaflet, lucide-react |
| API (project root) | Node.js 24, Express 5, MongoDB with Mongoose 9, JWT auth with bcrypt, Nodemailer, Web Push |
| Tests | Node's built-in test runner, Supertest, mongodb-memory-server |
| Hosting | Site on Vercel, API on Render, database on MongoDB Atlas |

Security notes: rate-limited login and password reset, JWTs that are invalidated when a password changes, email verification before `ADMIN_EMAILS` grants site-admin rights, a CORS allowlist that stays closed when unset, HSTS, security headers and a strict Content-Security-Policy on both the API and the site, every query scoped to the signed-in user's trip (a request with no trip can't read trip data at all) and cabin or family, and an allowlist of push-service hosts to block SSRF.

## Project structure

```
.
├── server.js              # Entry point: connects to MongoDB, seeds fixed events and tasks, starts the server
├── app.js                 # Express app (routes, CORS, security headers), loaded by the tests without a server
├── routes/                # API routes: auth, events, plan, tasks, port-day, ship-clock, push, admin, ...
├── models/                # Mongoose models
├── middleware/            # Auth, admin checks, rate limits, error handler
├── utils/                 # Trip dates, families and cabins, mailer, push, task reminders, data import
│   └── tripSchedule.json  # The cruise as the first trip: days, ports, times; also the fallback before migration
├── scripts/
│   ├── seed-trip-data.js  # Loads families, cabins and flights into the database
│   ├── migrate-trip.js    # Creates the trip in the database and links existing data to it
│   └── migrate-members.js # Makes existing users members of the cruise and switches unique indexes to per trip
├── trip-data.example.json # Made-up example trip data (also used by the tests)
├── tests/                 # API tests
├── .github/workflows/     # CI, a nightly encrypted database backup, and the trip migration
└── cruise-frontend/       # The React site
    ├── src/               # Pages and components (one .jsx per page), data files, styles/
    ├── public/            # Icons and the push service worker
    └── vercel.json        # SPA rewrites and security headers
```

Personal trip data (family names, cabin numbers, flights) is not stored in the code because the repository is public. It lives in the database and is loaded from a `trip-data.json` file that git ignores. `trip-data.example.json` shows the format with made-up data.

## Running locally

You need Node.js 24 (see `.node-version`) and a MongoDB database, local or on Atlas.

### 1. API

```bash
npm install
```

Create a `.env` file in the project root:

| Variable | Needed | What it is |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Random string of at least 32 characters for signing login tokens |
| `INVITE_CODE` | For sign-up | The cruise's original invite code; it keeps working next to each trip's own code. Without it and without trip codes, sign-up is closed |
| `ADMIN_EMAILS` | Optional | Comma-separated emails of site admins |
| `CLIENT_URL` | Required in production | The site's URL, used for CORS and for the password-reset and email-verification links. Without it (or `CORS_ORIGINS`) the API only accepts browser requests from the local dev server |
| `CORS_ORIGINS` | Optional | Comma-separated allowed origins, if different from `CLIENT_URL` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional | Email for password reset (port defaults to 587). Without them, emails are printed to the console |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional | Push notifications. Generate keys with `npx web-push generate-vapid-keys`. Without them, notifications are off |
| `GOOGLE_CLIENT_ID` | Optional | Turns on "Sign in with Google" (see below); the site reads it from `GET /api/auth/google-config`, so Vercel needs no setting. Also used, with `GOOGLE_CLIENT_SECRET`, for the memories journal |
| `GOOGLE_CLIENT_SECRET` | Optional | Google Drive storage for the memories journal (see below). Without it, the journal shows only the daily lines |
| `GOOGLE_REDIRECT_URI` | Optional | Defaults to `<API URL>/api/journal/drive/callback` |
| `PORT` | Optional | Defaults to 5000 |
| `TRUST_PROXY` | Optional | Number of proxies in front of the API (defaults to 1) |

Load the example trip data and start the server:

```bash
npm run seed    # uses trip-data.json if it exists, otherwise trip-data.example.json
npm run dev     # restarts on file changes (node --watch), or: npm start
```

The API runs on `http://localhost:5000/api`. `GET /api/health` reports whether the database is connected.

### 2. Site

```bash
cd cruise-frontend
npm install
echo "VITE_API_URL=http://localhost:5000/api" > .env.local
npm run dev
```

Open `http://localhost:5173`. Without `VITE_API_URL` the site talks to the production API.

## Tests and CI

```bash
npm run lint                  # server lint (ESLint)
npm test                      # API tests against an in-memory MongoDB
cd cruise-frontend && npm run lint && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request:

- Server lint (`npm run lint`) and API tests (`npm test`)
- Site lint and production build
- `npm audit` of production dependencies in both packages, failing on high severity. It also runs weekly, since new vulnerabilities appear without code changes.

A second workflow (`backup.yml`) takes a nightly `mongodump`, encrypts it with a passphrase and keeps it as an artifact for 30 days. It needs the `MONGO_URI` and `BACKUP_PASSPHRASE` repository secrets.

## Deployment

- **API on Render:** a Node web service from the project root, started with `npm start`. Set the environment variables above in Render. It deploys automatically from `main`, and `/api/health` shows the running commit.
- **Site on Vercel:** the project's root directory is `cruise-frontend`, with Vite's default build. `vercel.json` adds the SPA rewrite and security headers. If the API URL changes, update `VITE_API_URL` and the `connect-src` entry in the Content-Security-Policy.
- **Memories journal on Google Drive (one time):**
  1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API**.
  2. Under **Google Auth Platform**, set up the consent screen as **External**, then **publish the app** (status *In production*). In *Testing* status Google cancels the connection after 7 days.
  3. Create an **OAuth client ID** of type *Web application*, with the authorized redirect URI `https://royal-q8gn.onrender.com/api/journal/drive/callback`.
  4. Put the client ID and secret in Render as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  5. Sign in to the site as a site admin, open **יומן זיכרונות** and press **לחבר את Google Drive**. Google may warn that the app isn't verified: choose *Advanced* and continue, since it's your own app.

  The app asks only for the `drive.file` scope, so it sees only the folder it creates (*יומן ההפלגה 2027*), not the rest of the Drive. The refresh token is stored encrypted with a key derived from `JWT_SECRET`, so changing `JWT_SECRET` means connecting again.
- **Sign in with Google (one time):**
  1. In [Google Cloud Console](https://console.cloud.google.com/), use the journal's project if there is one, or create a project. Under **Google Auth Platform**, set up the consent screen as **External** with the app name and support email, and publish it (*In production*). Sign-in asks only for name and email, which needs no Google review.
  2. Under **Clients**, open the journal's *Web application* client or create one, and add the site's addresses under **Authorized JavaScript origins**: `https://royalshuki-wj5f.vercel.app` and, for local work, `http://localhost:5173` and `http://localhost`.
  3. Put the client ID in Render as `GOOGLE_CLIENT_ID` (it is probably there already for the journal). No secret is needed for sign-in.
- **Trip data:** run `npm run seed` once against the production database with the real `trip-data.json`. Add `--add-only` to keep records that already exist.
- **Trip in the database (one time):** in GitHub, open **Actions → Migrate trip → Run workflow**. `dry-run` only reports what would change. `apply` first saves an encrypted backup (kept 90 days under the run's Artifacts) and then creates the cruise as the first trip and links every family, event, task, photo and so on to it. It is safe to run again. Until it runs, the server works from `utils/tripSchedule.json` exactly as before. It uses the same `MONGO_URI` and `BACKUP_PASSPHRASE` secrets as the nightly backup.
- **Trip members (one time, after the trip migration):** open **Actions → Migrate members → Run workflow**, `dry-run` first and then `apply` (backup first, like the trip migration). It makes every existing user a member of the cruise with their family, cabin, admin flag and personal lists (those stay on the user too), and replaces the old unique indexes (cabin number, system event key, port day date and so on) with per-trip ones. It is safe to run again. Until it runs, users without a membership count as cruise members with the details stored on them, so the cruise keeps working as before.
