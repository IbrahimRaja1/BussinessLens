# BusinessLens — Daraz Seller Analytics & Competitor Intelligence Platform

A complete, production-structured **MERN + Chrome Extension Manifest V3** application built exclusively for **Daraz Pakistan (`daraz.pk`)** based on the **BusinessLens SRS v4.0**.

> **Honest Data Guarantee**: Actual personal store analytics (from Daraz Open Platform API or clearly labeled Sandbox Demo mode) are stored in separate collections, served from separate endpoints, and visually separated from **estimated public competitor intelligence**. Missing values remain `null` (`Unavailable`) and are never silently converted to `0`.

---

## Why This Folder Structure?

Instead of the flat `client/server/extension` layout proposed in the SRS, BusinessLens uses a **modular npm workspaces monorepo** with **vertical feature slices**:

```text
BusinessLens/
├── package.json                     # npm workspaces & root scripts
├── .env.example                     # Unified configuration template
├── scripts/
│   ├── dev.mjs                      # Runs API + Web concurrently
│   └── generate-extension-icons.mjs # Generates PNG icons (16/48/128)
├── docs/
│   └── ARCHITECTURE.md              # Architecture & SRS traceability
├── packages/
│   └── shared/                      # Shared constants, Daraz URL/sold-count parsers, PKR formatters
└── apps/
    ├── api/                         # Express REST API (Node 20+)
    │   ├── src/
    │   │   ├── app.js               # Middleware, security headers, CORS, routes
    │   │   ├── server.js            # Boot, DB init, demo seeding, graceful shutdown
    │   │   ├── core/                # env (Zod), errors, scrypt/AES-256-GCM crypto, JWT, logger, middleware
    │   │   ├── db/                  # Unified adapter: MongoDB Atlas (Mongoose) OR zero-setup local JSON store
    │   │   ├── integrations/daraz/  # HMAC-SHA256 signer, OAuth, API client, mapper, sandbox provider
    │   │   └── features/            # Vertical slices: auth, stores, analytics, competitors, estimation, admin
    │   └── tests/                   # Unit & integration tests (node:test)
    ├── web/                         # React 18 + Vite + Tailwind CSS + Recharts
    │   └── src/
    │       ├── components/          # Reusable UI kit + ErrorBoundary
    │       ├── layouts/             # Responsive sidebar AppLayout
    │       ├── lib/                 # API client & formatting helpers
    │       └── features/            # auth, dashboard, orders, products, competitors, settings
    └── extension/                   # Chrome Extension Manifest V3 (Load Unpacked ready)
        ├── manifest.json
        ├── icons/                   # icon16.png, icon48.png, icon128.png
        └── src/
            ├── shared/              # Config & non-intrusive Daraz DOM parsers
            ├── content/             # Page detector, product extractor, seller extractor
            ├── background/          # MV3 service worker (auth, sync, badges, retries)
            ├── popup/               # Quick insights popup
            ├── sidepanel/           # Expanded insights + SVG price/sold sparklines
            └── options/             # Backend URL, health check, account sign-in
```

---

## Quick Start (Zero External Setup Required)

```bash
cd BusinessLens
npm install
npm run icons     # (already generated in apps/extension/icons/)
npm run dev
```

- **Web App**: http://localhost:5173
- **API Server**: http://localhost:5000/api/v1/health

By default (when `MONGODB_URI` is empty), BusinessLens automatically boots a persistent local JSON database at `apps/api/data/businesslens.db.json` and seeds realistic Daraz Pakistan demo data.

### Demo Credentials
| Role | Email | Password |
| :--- | :--- | :--- |
| Daraz Seller | `seller@businesslens.pk` | `Password123!` |
| Administrator | `admin@businesslens.pk` | `AdminPassword123!` |

Click **Fill Demo** on the login page for one-click sign-in.

---

## Connecting MongoDB Atlas & Live Daraz OAuth

Copy `.env.example` to `.env` and fill in:

```env
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/businesslens?retryWrites=true&w=majority
JWT_SECRET=<random-string-at-least-32-chars>
TOKEN_ENCRYPTION_KEY=<64-hex-chars-32-bytes>

DARAZ_APP_KEY=<your-daraz-open-platform-app-key>
DARAZ_APP_SECRET=<your-daraz-open-platform-app-secret>
DARAZ_REDIRECT_URI=http://localhost:5000/api/v1/stores/daraz/callback
```

When `MONGODB_URI` is set, the API seamlessly switches from the local JSON store to **Mongoose / MongoDB Atlas** with identical collections and indexes.
When `DARAZ_APP_KEY` and `DARAZ_APP_SECRET` are set, the Settings page launches the official **Daraz Open Platform OAuth** flow with HMAC-SHA256 request signing and AES-256-GCM encrypted token storage.

---

## Loading the Chrome Extension (Manifest V3)

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked**.
4. Select `BusinessLens/apps/extension`.
5. Click the BusinessLens icon → **⚙ Settings** → verify `http://localhost:5000/api/v1` → sign in with `seller@businesslens.pk` / `Password123!`.
6. Browse any `https://www.daraz.pk/products/...-iXXXX.html` or `https://www.daraz.pk/shop/...` page to view public insights, sync observations, and open the **Side Panel**.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start API (`:5000`) and React web app (`:5173`) concurrently |
| `npm run build` | Production Vite build of the React web app |
| `npm test` | Run unit & API integration tests (`node:test`) |
| `npm run seed` | Reset/re-seed realistic Daraz Pakistan demo data |
| `npm run icons` | Regenerate Chrome extension PNG icons |

---

## Security & Compliance Notes

- Passwords hashed with Node.js built-in **`crypto.scrypt`** (per-user random salt + `timingSafeEqual`).
- Daraz OAuth access & refresh tokens encrypted at rest using **AES-256-GCM** (`v1:<iv>:<tag>:<cipher>`).
- `DARAZ_APP_SECRET` and OAuth tokens are **never** returned to the web app or Chrome extension.
- Helmet security headers, strict CORS (web origin + `chrome-extension://`), rate limiting, and Zod input validation.
- Chrome Extension performs **read-only extraction of publicly visible DOM/JSON-LD data only** and never bypasses CAPTCHA, login, or anti-bot protections.
