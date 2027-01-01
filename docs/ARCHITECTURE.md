# BusinessLens Architecture & SRS v4.0 Traceability

## Key Architectural Improvements Over SRS Section 8
1. **Shared Workspace (`packages/shared`)**: Eliminates duplicated Daraz URL parsers, PKR price/sold-count parsers, enums, and disclaimer constants.
2. **Vertical Feature Slices (`apps/api/src/features/*` & `apps/web/src/features/*`)**: Keeps domain logic co-located instead of scattering files across horizontal `routes/`, `controllers/`, and `modules/` folders.
3. **Unified Repository Adapter (`apps/api/src/db/`)**: Supports **MongoDB Atlas (Mongoose)** out of the box when `MONGODB_URI` is set, and falls back to an atomic **local persistent JSON store** for instant zero-dependency local testing and grading.
4. **Separate Actual vs. Estimated Data Planes**:
   - Actual personal store collections: `store_products`, `store_orders`, `platform_tokens`, `stores`
   - Public competitor collections: `products`, `sellers`, `product_observations`, `seller_observations`, `sales_estimates`
   - Personal analytics endpoints (`/api/v1/analytics/*`) never query competitor collections.
5. **Defensive Estimation Engine (`estimation.engine.js`)**:
   - Rejects single-snapshot and `< 6 hour` intervals (`insufficient_history` / `interval_too_short`).
   - Detects negative sold-count deltas (`negative_delta_anomaly`).
   - Detects rounded sold counters (e.g., `1.2K sold`), downgrades confidence score, and emits explicit data-quality notes.
   - Uses median observed price across the interval for representative gross revenue; returns `null` when price observations are missing.

## REST API Surface (`/api/v1`)
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register new user |
| `POST` | `/auth/login` | Public | Login & issue JWT |
| `GET` | `/auth/me` | Bearer | Current user & connected stores |
| `POST` | `/auth/logout` | Bearer | Logout acknowledgment |
| `GET` | `/stores` | Bearer | List user's Daraz stores |
| `GET` | `/stores/daraz/authorize` | Bearer | Start Daraz OAuth flow |
| `GET` | `/stores/daraz/callback` | Public | Handle Daraz OAuth redirect |
| `POST` | `/stores/daraz/connect-sandbox` | Bearer | Connect sandbox demo store |
| `POST` | `/stores/:storeId/sync` | Bearer | Sync store products & orders |
| `DELETE` | `/stores/:storeId` | Bearer | Disconnect store & wipe tokens |
| `GET` | `/stores/sync-logs` | Bearer | View sync history |
| `GET` | `/analytics/dashboard?range=7d\|30d\|90d` | Bearer | Personal store KPIs & trends |
| `GET` | `/analytics/orders` | Bearer | Filterable store orders |
| `GET` | `/analytics/products` | Bearer | Store catalog & stock analytics |
| `POST` | `/competitors/observations/product` | Bearer | Ingest public product observation |
| `POST` | `/competitors/observations/seller` | Bearer | Ingest public seller observation |
| `GET` | `/competitors/products` | Bearer | List tracked products + estimates |
| `GET` | `/competitors/products/:darazProductId` | Bearer | Product history + 7d/30d estimates |
| `DELETE` | `/competitors/products/:productId` | Bearer | Remove tracked product & history |
| `GET` | `/competitors/sellers` | Bearer | List observed public sellers |
| `GET` | `/admin/health` | Public | API health probe |
| `GET` | `/admin/system-status` | Bearer | DB mode & collection counts |
