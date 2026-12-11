# cruise-frontend

The React site for the Odyssey of the Seas family cruise app. Setup, environment variables, deployment and the full feature list are in the [main README](../README.md).

## Quick start

```bash
npm install
echo "VITE_API_URL=http://localhost:5000/api" > .env.local   # point at a local API
npm run dev        # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/`, with the PWA service worker |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | ESLint |

## Where things are

- `src/App.jsx`: routes. Each page is its own `.jsx` file in `src/`.
- `src/api.js`: the axios client. It adds the login token and shows a notice while the free Render server wakes up.
- `src/tripDays.js`, `src/destinations.js`, `src/portInfo.js`: trip dates and destination guide content.
- `src/styles/`: one CSS file per area, with shared tokens in `tokens.css`.
- `vite.config.js`: the PWA setup and offline caching rules.
- `vercel.json`: SPA rewrites and security headers, including the Content-Security-Policy.
