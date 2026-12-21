# IMAXX Admin: stack notes

- A static single-page app: React 19 + plain JavaScript (JSX) + Tailwind CSS v4, built with Vite. Routing: `react-router-dom` (`src/App.jsx`). Data: TanStack Query. Forms: react-hook-form + zod.
- There is NO server. `src/demo/` is the demo backend and runs inside the page: `transport.js` answers `/api/demo/*` requests, `store.js` keeps the data in localStorage (uploads in IndexedDB), `seed.js` creates the demo data.
- The UI calls only the typed methods in `src/api-client/`. To connect a real API, change `createAdminApi(...)` in `src/lib/client.js`.
- `npm run dev` (port 3001), `npm run build` (output `dist/`, includes `public/.htaccess`), `npm run test:api` (no server needed), `npm run test:ui` (needs `npm run dev`).
- Theme tokens live in `src/ui/styles.css`. Keep the primary amber the same in both themes.
