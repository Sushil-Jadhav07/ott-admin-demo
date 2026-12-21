# IMAXX TV Admin

The staff dashboard for IMAXX TV, an OTT platform. One dashboard, with **Creator Management** as a section: catalogue (movies, series, episodes), media library,
home page builder, moderation, creators, live streams, users and roles, pricing and offers, transactions and refunds, rewards and referrals, notifications and support, and settings.

It is a standalone frontend demo. There is no backend, hosted database or credentials to set up: it runs from built-in seed data kept in the browser.
Payments, WhatsApp delivery, transcoding and AI subtitles are **simulated and labelled as such** in the UI.

> This folder is one half of the IMAXX demo. The viewer-facing website is a separate, standalone project in the sibling `view` folder.
> **The two apps do not share a database and do not sync.** Publishing a title here does not make it appear in the Viewer demo.
> Real Admin-to-Viewer publishing will go through the shared IMAXX backend or an explicitly configured staging API (see [Connecting a real API](#connecting-a-real-api)).

## Standalone folder

This folder (`admin`) is self-contained: it has its own `package.json`, `package-lock.json` and `node_modules`, and nothing is installed in the parent folder.
It does not import from the sibling `view` folder or from the old `apps/` and `packages/` folders. You can copy it anywhere and run `npm install` and `npm run build` there.
The Admin always runs on port 3001. Use PowerShell or any terminal, for example:

```powershell
cd "C:\Asynk clients\IMAXX OTT project\admin"
npm install
npm run dev
```

The local demo stores of the two apps **sync only once both are connected to a shared API**. Until then, changes made in one app never appear in the other.

## Tech stack

**React 19 + JavaScript (JSX) + Tailwind CSS v4**, built with Vite. Routing by React Router, data by TanStack Query, forms by react-hook-form + zod.

It is a **static site**: no Node.js server, database or API is needed to host it. The demo data and the demo "backend" run inside the browser.

## Quick start

Requirements: **Node 20.19 or newer** and npm 10+ (only to develop and build). Google Chrome is only needed for the browser tests.

```bash
npm install
npm run dev        # http://localhost:3001
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3001 |
| `npm run build` | Static production build in `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run lint` | ESLint |
| `npm run test:api` | Checks of the demo backend (no server needed) |
| `npm run test:ui` | Browser checks (needs `npm run dev` running) |

## Deploying (for example Hostinger, adminimaxx.asynk.in)

1. `npm run build`
2. Upload **everything inside `dist/`** to the subdomain's web root (`public_html`). Include the hidden `.htaccess` file; turn on "show hidden files" in the file manager. Delete the old files first.
3. Open the site and sign in with a demo account.

`.htaccess` makes page reloads and direct links work, forces HTTPS and sets caching.

## How the demo data works

* The first visit creates the demo data. Changes are saved in **that browser only** (localStorage; uploaded files in IndexedDB). Another computer or browser starts from the fresh demo data.
* **Settings > Reset demo data** (Super admin) starts over. Clearing the site's browser data does the same.
* This is a demo, not security: the data, the demo passwords and the permission checks are all inside the public JavaScript. Use a real server before putting anything private here.
* TMDB search shows sample suggestions only (a live token cannot be put in a public page).

## Demo sign-ins

Password `admin1234`, on the login page (the buttons fill the email for you). Every address ends in `@imaxx.demo`.

| Account | Role | Sees |
| --- | --- | --- |
| `admin@` | Super admin | Everything, including roles, audit and settings |
| `content@` | Content manager | Catalogue, media, home page, live streams, analytics |
| `moderator@` | Moderator | Moderation, users (read), creators |
| `support@` | Support agent | Tickets, notifications, users (read) |
| `finance@` | Finance | Pricing, offers, transactions, rewards |
| `creator@` | Creator (Studio Kaveri, scoped) | Only Studio Kaveri's titles and live streams |
| `creator2@` | Creator (Rooftop Films, scoped) | Only Rooftop Films' titles and live streams |

Each role gets a different menu, and the demo backend rejects routes outside the role (a direct URL shows an access-denied message).

## Configuration (all optional)

Copy `.env.example` to `.env` before building. These values are public (they are built into the JavaScript): no secrets.

| Variable | Effect |
| --- | --- |
| `VITE_OPTIONAL_FEATURES` | Comma list from `adTier, gift, watchParty, tipping, ppv, menuI18n`. All off by default (shown in Settings) |
| `VITE_VIEWER_URL` | Base URL of a Viewer deployment. Adds an "open title page" link to published titles |
| `VITE_SUPPORT_WHATSAPP` | Support number for the wa.me button |

## How it is built

```
index.html, src/main.jsx, src/App.jsx   Vite entry and the React Router routes
src/pages/          Overview and Login pages
src/components/     Admin UI (shell, content list and title editor, media library, home builder, moderation, creators, pricing, rewards, support, users, settings)
src/lib/client.js   The one place the UI creates the API client, and the permission helper
src/api-client/     Typed feature methods the UI calls (publishTitle, saveHome, refund ...) and the transport
src/contracts/      Types and Zod schemas (including the permission list)
src/ui/             Shared UI kit (buttons, fields, dialogs, tables, toasts) and the design tokens in styles.css
src/demo/           The demo backend, running in the browser: router, staff sign-in and permissions, title lifecycle and publish validation, billing, rewards, data store, seed
public/             .htaccess, favicon, logo and sample subtitle files (copied into dist/ as they are)
```

* UI code calls only the typed methods in `src/api-client`. `src/demo/transport.js` hands each request to `src/demo/admin-routes.js`.
* The demo backend checks permissions on every route; the menu merely hides what a role cannot use. Creator accounts are scoped to their own titles and live streams.
* **Publishing is validated** (`publishProblems`): a synopsis, a valid and fully processed main video (or published episodes for a series), no unapproved subtitle drafts, pricing for rent/buy titles, a release date for Coming soon titles. The editor lists what blocks publishing.
* Subtitle AI drafts are labelled and must be approved before a title can publish. Uploads are validated by file signature, and a video gets only the rendition it really has.
* Decisions (moderation, refunds, unpublishing, creator status) need a reason and are saved in the audit log.

Shared field definitions (titles, episodes, publish state, artwork, viewing access): [docs/data-contract.md](docs/data-contract.md).

## Demo data and the Viewer app

* The seed is **fictional**: titles, people, prices and artwork are made up or generated. It also contains demo viewer accounts, plans and transactions so the Users, Pricing and Transactions screens have something to show.
* This Admin has its own seed and its own store. The Viewer project has a different one. They **do not sync**, even when run side by side on one machine.
* Sample **video clips are not included**: the Admin never plays them, and uploads are validated rather than played. The seeded media records point at Viewer-hosted clip paths that do not resolve here.
* Anything that needs both apps (publish reaching viewers, moderation of a real viewer report, support replies...) is listed in [docs/integration-tests.md](docs/integration-tests.md) as future integration testing.
* **Settings > Reset demo data** returns to the seed.

## Connecting a real API

Replace the demo pieces; the UI reaches `src/demo/` only through `src/lib/client.js`.

| Demo piece | File | Replace with |
| --- | --- | --- |
| Transport | `src/api-client/core.js` (`baseUrl`, `fetcher`) | Real API base URL and auth |
| Typed methods | `src/api-client/admin.js` | Calls to the real IMAXX endpoints |
| Staff auth, roles, audit | `src/demo/admin-routes.js` | Your staff identity and permission service |
| Refunds, invoices | `src/demo/billing.js` | Payment gateway |
| Uploads, transcoding, subtitles | `admin-routes.js` (media section) | Object storage and a transcoding pipeline |
| Metadata lookup | `src/demo/tmdb.js` | Keep (server side) or your catalogue source |
| Persistence and seed | `store.js`, `seed.js` | Your database |

The `/api/demo/*` route shapes are a **demo contract**, not the IMAXX API.

## Tests

`test:api` needs nothing running. `test:ui` needs `npm run dev` in another terminal.

* `npm run test:api` runs `scripts/e2e.mjs`: title lifecycle (create, validate, edit, publish, unpublish, delete), moderation and support decisions, rewards rules, role and creator scoping, home builder, subtitle approval gate, upload validation, creator live streams, Creator Management, refunds, CSV export.
* `npm run test:ui` runs `scripts/ui-flows.mjs` in Chrome via Playwright: role menus and access denial, editing a title, the publish panel, Creator Management, and publishing a title.
* `scripts/fixtures/sample-upload.mp4` is a small generated clip used to test upload validation.
* `scripts/tour.mjs` and `scripts/shot.mjs` are helpers that visit pages and report overflow and console errors.

## Known limits

* Tested in Chrome only. No Safari or Firefox. No screen-reader pass (semantic markup, labels, focus rings and keyboard paths are in place).
* Admin flows are checked in the browser for sign-in as two roles, access denial, creating, editing and publishing a title, and Creator Management. Other screens are checked by loading them and through the API checks, not by clicking every control.
* Not built, because they need providers: real payment refunds, WhatsApp delivery, a transcoding pipeline, real AI subtitle generation.
#   i m a x x - o t t - a d m i n  
 #   o t t - a d m i n - d e m o  
 