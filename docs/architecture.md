# RetailPulse Frontend Architecture

Maintained in this independent Git repository at **docs/architecture.md**. Updated **2026-11-09**. The guide covers the implemented stack, interfaces, data model, operational limits, and release requirements.

## Contents

1. [Scope, users, and repository boundary](#1-scope-users-and-repository-boundary)
2. [Context, containers, and trust boundaries](#2-context-containers-and-trust-boundaries)
3. [Source ownership and module map](#3-source-ownership-and-module-map)
4. [Screens, navigation, and lifecycle](#4-screens-navigation-and-lifecycle)
5. [Primary workflows and recovery](#5-primary-workflows-and-recovery)
6. [Domain, persistence, and data ownership](#6-domain-persistence-and-data-ownership)
7. [API and internal contracts](#7-api-and-internal-contracts)
8. [Security, privacy, and egress](#8-security-privacy-and-egress)
9. [Design, accessibility, and platform adapters](#9-design-accessibility-and-platform-adapters)
10. [Build, checks, and deployment](#10-build-checks-and-deployment)
11. [Architecture decisions and tradeoffs](#11-architecture-decisions-and-tradeoffs)
12. [Requirements traceability](#12-requirements-traceability)
13. [Dated verification and limitations](#13-dated-verification-and-limitations)
14. [Extension rules and companion repository](#14-extension-rules-and-companion-repository)

## 1. Scope, users, and repository boundary

Synthetic sales analytics, report filtering, and alerts for retail managers.

Sales/product reports, filters, alerts, synthetic ingestion, and spreadsheet-safe CSV export.

This repository owns the React/Vite web interface, public content, interaction state, and API adapter. The API owns authoritative domain records and permission decisions.

There are two independent Git roots for this application, each with its own README and architecture guide. A parent app/workspace folder is a checkout convenience. Use synthetic records; current local services remain on loopback.

The current implementation boundary is defined by the source map and contracts in this guide.

## 2. Context, containers, and trust boundaries

```mermaid
flowchart LR
  U["RetailPulse user"] --> F["React and Vite frontend - port 5701"]
  F -->|"API requests across an untrusted browser boundary"| A["Node.js ESM API - port 5702"]
  A --> D["SQLite - app-owned local persistence"]
  M["Validated public content model"] --> F
```

The browser must not grant roles or confirm prices, balances, payments, stock, or workflow completion based only on local state.

### Component boundaries

1. `retailpulse-frontend/src/main.tsx` mounts the React application.
2. `retailpulse-frontend/src/App.tsx` loads the public model, checks API health, owns filters and navigation, and requests report data.
3. `retailpulse-frontend/src/components/` renders overview, revenue, store, product, alert, and settings views.
4. `retailpulse-frontend/src/lib/api.ts` builds requests, validates API response shapes, and propagates abort signals.
5. `retailpulse-backend/src/api-server.mjs` routes requests through the origin allowlist and validated reporting API.
6. `retailpulse-backend/src/http-utils.mjs` owns request IDs, safe response envelopes, bounded JSON parsing, and CSV escaping.
7. `retailpulse-backend/src/analytics.repository.mjs` coordinates transactional writes and report queries.
8. `retailpulse-backend/src/analytics.query.mjs`, `analytics.metrics.mjs`, and `analytics.seed.mjs` separate parameterized reads, pure calculations, and synthetic seed generation.
9. React updates the active view while retaining the selected reporting filters.

## 3. Source ownership and module map

| Owner/path                                                                                                                                                                                                                  | Responsibility                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [src/main.tsx](../src/main.tsx)                                                                                                                                                                                             | Web entry and composition                                          |
| [src/lib/api.ts](../src/lib/api.ts)                                                                                                                                                                                         | API transport and response boundary                                |
| [src/config.ts](../src/config.ts)                                                                                                                                                                                           | Build-time API mode selection                                      |
| [src/lib/api-schemas.ts](../src/lib/api-schemas.ts)                                                                                                                                                                         | Runtime boundary validation                                        |
| [src/App.tsx](../src/App.tsx)                                                                                                                                                                                               | Screens, composition, and interaction owners; see screen inventory |
| [src/hooks/use-app-settings.ts](../src/hooks/use-app-settings.ts)<br>[src/hooks/use-debounced-value.ts](../src/hooks/use-debounced-value.ts)<br>[src/hooks/use-workspace-actions.ts](../src/hooks/use-workspace-actions.ts) | Client hooks, presentation state, and domain adapters              |
| [src/App.css](../src/App.css)<br>[src/navigation-drawer.css](../src/navigation-drawer.css)<br>[src/sign-in.css](../src/sign-in.css)<br>[src/index.css](../src/index.css) | Authored styling and adaptation rules (stylesheet layout below)    |
| [public/retailpulse-model.json](../public/retailpulse-model.json)                                                                                                                                                           | Active public content/locale contract; no private credentials      |
| [e2e](../e2e)                                                                                                                                                                                                               | Existing test/support directory; configured does not mean rerun    |
| [src/test](../src/test)                                                                                                                                                                                                     | Existing test/support directory; configured does not mean rerun    |
| [.github/workflows](../.github/workflows)                                                                                                                                                                                   | Configured CI; hosted outcomes require separate verification       |
| [src/App.test.tsx](../src/App.test.tsx)<br>[src/components/analytics-charts.test.tsx](../src/components/analytics-charts.test.tsx)                                                                                          | Examples of existing colocated tests                               |

RP-03, RP-R3 and RP-R4 added these owners (all under `src`):

| Owner/path | Responsibility |
| --- | --- |
| [lib/session.ts](../src/lib/session.ts) | The in-memory bearer token and the "session rejected" signal; a late 401 from an earlier token is ignored |
| [hooks/use-session.ts](../src/hooks/use-session.ts) | Who is signed in (`GET /me`), sign-in, sign-out, readiness (`/health` `profilesConfigured`) |
| [hooks/use-workspace-view.ts](../src/hooks/use-workspace-view.ts) | View, filters, search and selection, kept above the workspace so a 401 does not lose them |
| [components/SignInView.tsx](../src/components/SignInView.tsx) | Sign-in form, no-profiles state and unreachable-API state |
| [components/Workspace.tsx](../src/components/Workspace.tsx) | Everything that exists only while signed in; unmounting discards the ingest intent key |
| [components/NavigationDrawer.tsx](../src/components/NavigationDrawer.tsx), [hooks/use-navigation-drawer.ts](../src/hooks/use-navigation-drawer.ts), [hooks/use-media-query.ts](../src/hooks/use-media-query.ts) | Off-canvas drawer: inert when closed, focus in on open, rest of workspace inert while open, Escape/scrim close with focus return |
| [components/ReportFilters.tsx](../src/components/ReportFilters.tsx) | Reporting period, store and category filters (split from WorkspaceShell) |
| [components/ModelFallbackBanner.tsx](../src/components/ModelFallbackBanner.tsx), `loadBundledModel` in [lib/api.ts](../src/lib/api.ts) | Bundled last-known-valid content model and its Retry banner |
| [test/mock-api.ts](../src/test/mock-api.ts), [test/sign-in.tsx](../src/test/sign-in.tsx), [e2e/sign-in.ts](../e2e/sign-in.ts), [scripts/e2e-empty-api.mjs](../scripts/e2e-empty-api.mjs) | Shared test harness: scripted API, sign-in helpers, empty-install API wrapper |

The source map follows the existing framework directories and test placement.

## 4. Screens, navigation, and lifecycle

UI entry and interaction owners:

- [src/App.tsx](../src/App.tsx)
- [src/components/AlertsView.tsx](../src/components/AlertsView.tsx)
- [src/components/OverviewView.tsx](../src/components/OverviewView.tsx)
- [src/components/ProductsView.tsx](../src/components/ProductsView.tsx)
- [src/components/SettingsView.tsx](../src/components/SettingsView.tsx)
- [src/components/SourceStatus.tsx](../src/components/SourceStatus.tsx)
- [src/components/StoresView.tsx](../src/components/StoresView.tsx)
- [src/components/WorkspaceShell.tsx](../src/components/WorkspaceShell.tsx)

The active model is [public/retailpulse-model.json](../public/retailpulse-model.json). Preserve existing loading, empty, validation, permission, success, and failure states; model text does not provide server identity. This is a web SPA; the current source owns view/tab selection and component lifecycle. The Vercel rewrite is hosting configuration, not an additional UI router. Follow the authored source for request cancellation, retry, focus cleanup, and local preference behavior; do not infer an offline queue where none exists.

**Reporting source states (RP-01).** Every view except Settings shows a source banner from the dashboard `source` summary: the state, the source status, the reporting cutoff and coverage. A current source stays compact; awaiting, empty-period, stale and missing states explain themselves.

Before the first committed sale, Overview, Revenue and Stores show an `AwaitingFirstSale` panel instead of zero-filled charts, with a route to the sales source in Settings. Products and Alerts show a dash with a screen-reader "Not available" for sales figures, and alerts read "Awaiting data". Stock shows as unavailable while no source is connected. Settings has a Sales source section with the external channel feed shown as disabled. "Add latest sales" is disabled outside the demo profile.

**Sign-in and session (RP-03).** `App` is a gate: it loads the content model, then shows `SignInView` until a session exists, then `Workspace`. A rejected token (401) returns to sign-in with a notice; the same person keeps their view and filters, a different person starts clean. Sign-out revokes the session on the server (best effort) and always forgets the token here.

**Content model fallback (RP-R4).** If the fetched model fails, the screen renders from the bundled copy with a status banner and Retry; success swaps in the fresh model and removes the banner.

**Drawer (RP-R3).** Below 880 px the sidebar is an off-canvas drawer: inert while closed, focus moves in when it opens, and Escape, the scrim or a destination close it and return focus to the menu button.

**Drawer focus containment (RP-D1).** While the drawer is open in the drawer layout it is modal (the scrim covers the page), so `.workspace-main` is `inert` (hook value `backgroundInert`) rather than using a hand-written focus trap. Tab and Shift+Tab therefore never land on the page behind it; past either end focus leaves the document for the browser's own controls, as with a native modal dialog. The scrim is `tabIndex=-1` (pointer only); Escape and choosing a destination are the keyboard ways out. The wide layout never sets `inert`.

**Narrow layouts.** Wide tables sit in a positioned, labelled, keyboard-focusable scroll region (`role=region`, `tabIndex=0`). An absolutely positioned `sr-only` header label had escaped the unpositioned wrapper and widened the document to 664px at 320px, on a fresh load as well as after a resize.

## 5. Primary workflows and recovery

### Primary workflows

1. Open workspace: fetch and validate the public model, check API health, request dashboard data, and show retryable loading/error states.
2. Filter performance: validate reporting period, store, and category on the server; return aggregates or a safe error with request ID.
3. Review revenue: compare the selected reporting period with the prior period and inspect daily trends.
4. Inspect a store: compare locations, open a detail view, and review its trend and category mix.
5. Find a product: search and sort products, then inspect an individual product.
6. Update an alert: validate threshold and enabled state, persist the rule and activity event transactionally, and refresh its status.
7. Add sales records (demo profile only): create the idempotency key when the user confirms and reuse it while the outcome is unknown (network error, 5xx, unreadable reply), showing "Awaiting confirmation" and a retry action. Discard the key after a confirmed result or a 4xx refusal. Each attempt sends a new `X-Request-ID`. The key lives only in memory (D-11), and replay does not duplicate rows.
8. Export a report: validate filters, escape CSV cells, and download the scoped report.
9. Change appearance: apply light or dark tokens and save the preference in browser storage.
10. Recover from API/network failure: preserve prior data when available, show a safe error, and retry. A browser-offline event adds a model-backed stale-data notice; an online event refreshes the API snapshot. This is not an offline write queue.

### Use-case authorization, state, and recovery

All current actors are unauthenticated local browser users; the displayed
"Retail analyst" identity is presentation copy, not a credential. Consequently
there is no role-specific permission matrix or store/tenant ownership boundary.

| Use case              | Preconditions and state changes                                                                                                                                                          | Authorization                                                            | Failures and recovery                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open workspace        | Load and validate the model, read local theme preference, request health and initial report. No business write.                                                                          | No sign-in. API origin allowlist only.                                   | Invalid model shows a visible bootstrap error code. API failures show safe model copy and retry; the prior snapshot is retained when one exists.      |
| Filter reports        | Select a supported range/store/category; API validates identifiers and recalculates aggregates. No write.                                                                                | No role or ownership checks.                                             | Invalid range/category returns a stable 400 code; unknown store returns 404. UI displays mapped copy and keeps filter controls available.             |
| Review revenue        | Read dashboard summary, current/previous comparisons, and daily series. No write.                                                                                                        | No sign-in.                                                              | Safe API error; refresh retries current filters.                                                                                                      |
| Inspect store/product | Select an API-backed result and read its detail endpoint. No write.                                                                                                                      | No resource ownership check; public only within local synthetic service. | Unknown identifiers return 404; safe model copy and back-to-list action.                                                                              |
| Change alert          | Validate a numeric threshold in the UI and again against API bounds; transactionally update the rule and activity event.                                                                 | No authenticated role; any local API caller can edit seeded rules.       | Malformed/out-of-range input returns 400; unknown alert returns 404; safe UI error and retry after correcting input.                                  |
| Add sales records     | Generate an idempotency key and transactionally insert configured synthetic sales patterns, batch record, and activity event. Replay returns the existing result without duplicate rows. | No authenticated role; endpoint is not a real POS integration.           | Missing/invalid key returns 400; oversized or malformed payloads are bounded/normalized; transaction failure rolls back. Retry with same key is safe. |
| Export CSV            | Recompute filtered store/product report and encode escaped CSV. No write.                                                                                                                | No role or tenant ownership checks.                                      | API/network failure produces safe copy; retry export with current filters.                                                                            |
| Change appearance     | Apply light/dark tokens and persist in browser `localStorage`; no API/database write.                                                                                                    | Local browser preference only.                                           | Invalid stored mode uses model default. Browser storage exceptions are not currently given a dedicated recovery screen.                               |
| Recover connectivity  | Keep current report visible, expose offline/stale status, and request a new snapshot when connectivity returns or the user retries.                                                      | No sign-in.                                                              | Network failures never surface raw server details. There is no queued offline mutation or conflict reconciliation.                                    |

The detailed sequence diagrams below describe each workflow. Operational logs record request ID, trace ID, route template, status, duration, outcome, and safe error code; raw request/response bodies are not logged.

### Workflow sequence diagrams

#### 1. Open the workspace

```mermaid
flowchart TD
    A[Open RetailPulse] --> B[React mounts]
    B --> C[Fetch public content model]
    C --> D{Model valid?}
    D -->|No| E[Show bootstrap failure state]
    D -->|Yes| F[Read theme preference]
    F --> G[GET API health]
    G --> H{API available?}
    H -->|No| I[Show retryable workspace error]
    H -->|Yes| J[GET dashboard, stores, alerts, activity]
    J --> K[API reads SQLite and aggregates]
    K --> L[Render overview and connection status]
```

#### 2. Filter performance

```mermaid
flowchart TD
    A[Choose period, store, or category] --> B[React builds validated query]
    B --> C[GET dashboard and related report endpoints]
    C --> D[API validates range and filter identifiers]
    D --> E{Filters valid?}
    E -->|No| F[Return safe error with request ID]
    E -->|Yes| G[Repository selects matching sales facts]
    G --> H[Calculate metrics and comparison period]
    H --> I[Return JSON aggregates]
    I --> J[Update charts, tables, and report scope]
```

#### 3. Review revenue

```mermaid
flowchart TD
    A[Select Revenue navigation item] --> B[React requests dashboard for active filters]
    B --> C[API validates query]
    C --> D[Repository calculates daily and period totals]
    D --> E[Return current and previous-period series]
    E --> F[Render trend, margin, leading store, and category]
    F --> G[Change a filter or select another view]
```

#### 4. Compare and inspect a store

```mermaid
flowchart TD
    A[Select Stores] --> B[GET store performance]
    B --> C[Render comparison table]
    C --> D[Select a store row]
    D --> E["GET stores/{storeId} with active filters"]
    E --> F[API validates the store identifier]
    F --> G[Repository returns metrics, series, and categories]
    G --> H[Render store detail]
    H --> I[Return to store comparison]
```

#### 5. Search and inspect a product

```mermaid
flowchart TD
    A[Select Products] --> B[Enter product name or SKU]
    B --> C[GET products with search, sort, and active filters]
    C --> D[API validates sort and category]
    D --> E[Repository filters and orders product results]
    E --> F[Render product table]
    F --> G[Select a product row]
    G --> H["GET products/{productId}"]
    H --> I[Render product sales, margin, and stock snapshot]
    I --> J[Return to search results]
```

#### 6. Update an alert

```mermaid
flowchart TD
    A[Open Alerts] --> B[Load saved alert rules]
    B --> C[Edit threshold or enabled state]
    C --> D{Threshold is numeric and in range?}
    D -->|No| E[Keep save action unavailable]
    D -->|Yes| F[Browser preflight for PATCH]
    F --> G["PATCH alerts/{alertId}"]
    G --> H[API validates body and alert identifier]
    H --> I[Update alert_rules in SQLite]
    I --> J[Return refreshed alert value and status]
    J --> K[Show saved status and refresh activity]
```

#### 7. Add sales records

```mermaid
flowchart TD
    A[Select Add latest sales] --> B[Reuse the pending intent key or create one]
    B --> C[Browser preflight for POST]
    C --> D[POST sales/ingest with a new X-Request-ID]
    D --> E[API validates idempotency key]
    E --> F{Key already processed?}
    F -->|Yes| G[Return prior batch result]
    F -->|No| H[Insert configured sales patterns in a transaction]
    H --> I[Persist batch key and activity event]
    I --> J[Return batch result]
    G --> K[Refresh current reports]
    J --> K
```

#### 8. Export a report

```mermaid
flowchart TD
    A[Select Export report] --> B[GET report export with active filters]
    B --> C[API validates filter values]
    C --> D[Repository calculates store and product results]
    D --> E[Escape CSV cells and construct report]
    E --> F[Return CSV attachment]
    F --> G[Browser downloads configured filename]
    G --> H[Announce export result]
```

#### 9. Change appearance

```mermaid
flowchart TD
    A[Open Settings or theme control] --> B[Choose Light mode or Dark mode]
    B --> C[Update application theme tokens]
    C --> D[Persist preference under the model storage key]
    D --> E[Apply mode across navigation, charts, forms, and tables]
    E --> F[Reload workspace]
    F --> G[Restore saved appearance]
```

#### 10. Recover from an API error

```mermaid
flowchart TD
    A[Network offline or API request fails] --> B[Capture safe error and request ID]
    B --> C{Existing report available?}
    C -->|Yes| D[Keep previous report visible and announce stale/error state]
    C -->|No| E[Show error state and retry action]
    D --> F[Connectivity returns or user retries]
    E --> F
    F --> G[Issue a new request with active filters]
    G --> H{Request succeeds?}
    H -->|No| I[Keep error state available]
    H -->|Yes| J[Replace report and update connection status]
```

## 6. Domain, persistence, and data ownership

The frontend consumes server-owned domain records; its model supplies presentation and synthetic display content. Local UI state cannot replace backend transaction or authorization decisions.

### Data ownership

```mermaid
erDiagram
    STORES ||--o{ SALES_FACTS : records
    PRODUCTS ||--o{ SALES_FACTS : contains
    STORES {
        string id PK
        string name
        string city
        string region
        string format
    }
    PRODUCTS {
        string id PK
        string sku UK
        string category
        integer unit_price_cents
        integer unit_cost_cents
        integer stock_on_hand
    }
    SALES_FACTS {
        string id PK
        string receipt_id
        string store_id FK
        string product_id FK
        datetime happened_at
        integer quantity
        integer unit_price_cents
        string channel
    }
    ALERT_RULES {
        string id PK
        string metric_key
        string operator
        decimal threshold
        boolean enabled
    }
    INGESTION_BATCHES {
        string idempotency_key PK
        integer batch_number
        datetime imported_at
        integer records_added
    }
    ACTIVITY_EVENTS {
        string id PK
        string event_name
        datetime occurred_at
    }
    APP_SETTINGS {
        string key PK
        string value
    }
```

The API owns `stores`, `products`, `sales_facts`, `alert_rules`, `ingestion_batches`, `activity_events`, and `app_settings`. Sales amounts are stored as integer cents. Ingestion uses idempotency keys; alert changes and batch records are persisted transactionally. Seed records and labels come from `retailpulse-model.json`, whose strict envelope contains `version`, `appId`, `locale`, `messages`, and `data`. Backend unit tests use in-memory SQLite; the running service uses its configured local SQLite file.

## 7. API and internal contracts

The companion API contract is in [retailpulse-backend](https://github.com/gopichand-retail-apps/retailpulse-backend). It remains the authority for request/response shapes; the local typed/validated adapter is in the source map. There is no standalone OpenAPI file in this baseline; executable route definitions and validation schemas define the API.

### API contract

All business routes are under `/api/v1`; the API returns request IDs and stable error codes.

| Route                                                                  | Purpose                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------- |
| `GET /health`, `GET /dashboard`, `GET /stores`, `GET /stores/:storeId` | Health and reporting aggregates                   |
| `GET /products`, `GET /products/:productId`                            | Product performance and details                   |
| `GET /alerts`, `PATCH /alerts/:alertId`                                | Read/update local thresholds                      |
| `GET /activity`, `GET /reports/export`                                 | Activity and filtered CSV export                  |
| `POST /sales/ingest`                                                   | Idempotent insertion of configured sales patterns |

RP-01 (2026-11-26) adds `source` to the dashboard response; the client schema requires it. It also adds four `Source` rows to the export and `409 SAMPLE_SALES_DISABLED` outside the demo profile, mapped to model copy. The client accepts a per-attempt `X-Request-ID`. The store filter lists stores from `GET /stores` without store or category filters (D-16), not from the bundled `seed`. Deploy this frontend only with a backend that returns `source`.

RP-03 (2026-12-06) adds `POST /session`, `DELETE /session` and `GET /me`, an `Authorization: Bearer` header on every other call, a nullable `stockOnHand` (null for managers), `profilesConfigured` on `/health`, and the error codes `AUTH_REQUIRED`, `SESSION_EXPIRED`, `SIGN_IN_FAILED`, `SIGN_IN_THROTTLED`, `NO_PROFILES_CONFIGURED`, `INVALID_SIGN_IN`, `FORBIDDEN` and `HOST_NOT_ALLOWED`, each mapped to model copy. The authority for roles and scope is the backend guide.

## 8. Security, privacy, and egress

Current release limitation: sign-in and role-aware screens exist (RP-03), but they are a local, synthetic-data control. The server is the authority; this app only reflects it. Keep the API loopback-only.

### Identity and authorization

| Actor | How the app knows | What the UI shows | Enforced by |
| --- | --- | --- | --- |
| Anonymous | No token in memory | Sign-in form, or the no-profiles / API-unreachable state | API: 401 on every data route |
| Owner | `GET /me` role `owner` | Everything; stock figures, editable alerts, "Add latest sales" | API (owner-only routes) |
| Manager | `GET /me` role `manager` with store IDs | Granted stores only, read-only alerts, ingest disabled, stock "Hidden for your role", no stock sort | API (403, 404 for ungranted stores, null stock) |

**Role / resource / action matrix** (the UI mirrors the API's; see the backend guide for the full table)

| Action | Manager | Owner |
| --- | --- | --- |
| View dashboard, stores, products, activity, export | granted stores | all stores |
| See stock on hand | no | yes |
| Change an alert threshold | no (read-only) | yes |
| Add latest sales | no | yes (demo profile) |

**Session flow.** Sign in (`POST /session`) returns a 43-character token that lives only in `lib/session.ts`. The session expires 8 hours after sign-in or after 30 minutes without use, and sign-out revokes it. Any 401 (`SESSION_EXPIRED` or `AUTH_REQUIRED`) for the current token clears it and returns to sign-in; a 401 for a token that has already been replaced is ignored. A reload signs out because nothing is persisted.

**Audit.** The server records subject, scope, reporting cutoff and request ID for every export, alert change and ingest. The app sends a fresh `X-Request-ID` per call and keeps no audit data itself.

CORS, the Host allowlist and loopback binding reduce accidental exposure but are not authorization. Do not connect retailer or customer records.

### Integration inventory and egress

| Destination | Status | Data boundary |
| --- | --- | --- |
| The RetailPulse API (`/api/v1`) | Used | Bearer token in the `Authorization` header; synthetic data |
| `/retailpulse-model.json` (same origin) | Used | Static content model, fetched `no-store`; a bundled copy is the fallback |
| Browser storage | Theme preference only | The token is never stored; tests assert no storage writes for it |
| Point-of-sale provider, identity provider, payments, carriers | Absent | None |
| Analytics, fonts or scripts from other origins | None | The acceptance suite fails on any non-loopback request |

Keep private credentials out of public models, browser bundles, logs, URLs, and source archives. Test passphrases are generated per run and are never committed or logged.

## 9. Design, accessibility, and platform adapters

The existing product styling is authored in [src/App.css](../src/App.css), [src/navigation-drawer.css](../src/navigation-drawer.css), [src/sign-in.css](../src/sign-in.css) and [src/index.css](../src/index.css).

**Stylesheet layout (RP-D2).** The sign-in rules (`sign-in.css`) and the drawer-footer sign-out control (`navigation-drawer.css`) that Round C added moved out of `App.css`; `App.tsx` imports them immediately after `App.css`, in the order they used to appear at its end, so the cascade is unchanged and no selector or declaration changed (checked by comparing the sorted lines of the old file with the three new ones). `App.css` is still 1,988 lines, above the 500-line guideline, and stays in one file on purpose: it is a single hand-authored sheet shared by every screen, with selectors that depend on source order and on the `@media` blocks at its end overriding earlier rules (including the 320 px Products fit that was fixed in Round C). Splitting it further would be an unrelated restyle with real regression risk for no behavior change, and no visual measurement tool is in scope here. The Round C `.model-fallback-banner` rule is neither sign-in nor drawer and stays in `App.css`. Revisit when a screen is next restyled. Preserve its tokens, layout density, fonts/assets, breakpoints, and component states. User-facing strings/locale rules follow the active validated model. WCAG 2.2 AA is a target, not a verified conformance claim: keyboard/focus/dialog behavior, zoom/reflow, contrast, reduced motion, and screen readers require their applicable checks. No redesign or new visual measurements were performed here. Native/mobile packaging and device adapters are **not implemented by this web repository**.

## 10. Build, checks, and deployment

Configured npm scripts, from this repository with Node **24.15.0**; use `npm.cmd` in PowerShell:

| Command                    | Actual manifest definition                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd run dev`          | `vite --host 127.0.0.1 --port 5701 --strictPort`                                                                       |
| `npm.cmd run build`        | `tsc -b && vite build`                                                                                                 |
| `npm.cmd run lint`         | `eslint . --max-warnings=0`                                                                                            |
| `npm.cmd run format:check` | `prettier --check "src/**/*.{ts,tsx,css}" "e2e/**/*.ts" "public/**/*.json" ".github/workflows/*.yml" "*.{ts,js,json}"` |
| `npm.cmd run typecheck`    | `tsc --noEmit -p tsconfig.app.json`                                                                                    |
| `npm.cmd run preview`      | `vite preview --host 127.0.0.1 --port 5701 --strictPort`                                                               |
| `npm.cmd run test`         | `vitest run`                                                                                                           |
| `npm.cmd run test:cov`     | `vitest run --coverage`                                                                                                |
| `npm.cmd run test:e2e`     | `node scripts/test-e2e.mjs`                                                                                            |

Install with `npm.cmd ci` and retain [package-lock.json](../package-lock.json). Registry access is required for a clean dependency installation. These commands describe the configured checks; execution results are listed in section 13.

Frontend address: http://127.0.0.1:5701. API health: http://127.0.0.1:5702/api/v1/health. Vercel uses [vercel.json](../vercel.json) and the documented keys in [.env.vercel.example](../.env.vercel.example). The static output is dist; SPA fallback excludes API/socket paths. The environment example is not automatically loaded under that filename. Public endpoints and mode selectors are build inputs; rebuild/redeploy after changes. A hosted frontend still requires an independently verified API.

CI configuration is listed in section 3. Run the configured checks before merging or releasing. Deployment requires separate verification of the selected hosting environment.

## 11. Architecture decisions and tradeoffs

### Implemented design patterns and invariants

- **Modular monolith:** one loopback Node process owns the versioned API; there
  are no separately deployed domain services.
- **Repository boundary:** `analytics.repository.mjs` owns SQLite schema setup,
  parameterized queries, aggregate reads, and writes. HTTP route handlers call
  this repository directly; a separate application-service layer is not
  currently implemented.
- **Pure reporting calculations:** UTC date ranges, grouping, revenue/margin
  calculations, and alert comparisons live in `analytics.metrics.mjs`.
- **Atomic writes:** alert changes and their activity event share a SQLite
  transaction. Ingestion atomically writes generated sales rows, its
  idempotency record, and activity event. A failed batch rolls back and can be
  retried with the same key.
- **Server-side input validation:** report filters, alert bodies, idempotency
  keys, bounded JSON payloads, and the strict content-model envelope are
  validated before use. SQLite reads use bound parameters.
- **Safe output:** CSV text cells that can trigger spreadsheet formulas are
  prefixed before quoting; numeric report cells are not altered.
- **Abortable browser reads:** route/filter changes cancel stale API reads;
  product search is debounced before network requests. There is no shared
  client cache or read-request deduplication layer.
- **API response isolation:** UI error mapping uses stable API codes and
  model-backed copy; raw backend error messages are not rendered.
- **Stable intent key:** `use-workspace-actions` owns the ingest key; the
  HTTP helper only sends it. Only a 4xx proves a write did not apply.
- **Figure availability:** `figureAvailability(source)` decides whether sales
  and stock figures may be shown; views never infer it from zero values.

There is no event bus, transactional outbox, background worker, Redis cache, or
database migration framework. SQLite tables are initialized by repository
startup code. These patterns are not claimed as present.

The two Git repositories remain separate. Each owns one maintained README and this repository-local architecture guide. Shared application behavior may be described here for contract context, but implementation changes belong to the owning source module.

## 12. Requirements traceability

| Capability                      | Acceptance                                                        | Owner/path                         | Current status                                                | Evidence                               | Risk                                                                                                                                                                                 |
| ------------------------------- | ----------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository-local architecture   | Guide available in this checkout and linked from README           | docs/architecture.md; README.md    | Documented and validated                                      | File, link, and diagram checks         | Keep documentation consistent with source changes                                                                                                                                    |
| UI composition and API boundary | Preserve existing workflows and failure states                    | src/main.tsx and source map        | Implemented; application verification limits are listed below | Current source and existing app design | Sign-in is local and synthetic; keep the API loopback-only. Formatting now passes; the 320px Products overflow is fixed. |
| Public deployment               | Verified identity, data durability, recovery, and hosted behavior | Existing deployment/API boundaries | Needs separate hardening/verification                         | No new hosted evidence                 | Local checks do not establish production readiness                                                                                                                                   |
| RP-01 source-aware states | Awaiting first sale, accurate zero, stale/missing cutoff and coverage on screen and in the export; nothing invented on an empty install | src/components/SourceStatus.tsx, WorkspaceContent.tsx, lib/presentation.ts | Implemented on feature/rp-01-source-state-and-resize | Unit tests; e2e/retailpulse.spec.ts; e2e/empty-install.empty.ts | No real producer yet (RP-02) |
| 320px Products resize | Populated Products fits 320px after a desktop resize and on a fresh load; table region scrolls from the keyboard | src/App.css (.table-scroll), ProductsView.tsx, StoresView.tsx | Fixed on the same branch | e2e `RP-01 resize` tests | Other screens not individually resize-tested |
| RP-03 sign-in gate | Anonymous visitors see sign-in or a no-profiles state; the token is memory-only; a 401 returns to sign-in with filters kept; sign-out discards the ingest key | src/App.tsx, hooks/use-session.ts, lib/session.ts, components/SignInView.tsx | Implemented on `feature/rp-03-location-scope` | App.session, api-auth, session, SignInView tests; e2e sign-in tests | Local control only |
| RP-03 role-aware screens | Managers see read-only alerts, disabled ingest, hidden stock | WorkspaceContent.tsx, AlertsView.tsx, ProductsView.tsx, WorkspaceShell.tsx | Implemented | view-components and App.session tests | UI convenience; the API is the authority |
| RP-R3 drawer | Closed drawer is inert; focus in on open; Escape/scrim close and return focus | NavigationDrawer.tsx, use-navigation-drawer.ts | Implemented | WorkspaceShell tests; e2e `RP-R3` at 320 and 768 px | Superseded by RP-D1 below |
| RP-D1 drawer focus containment | Open drawer makes `.workspace-main` inert; scrim is pointer-only; desktop unchanged | WorkspaceShell.tsx, use-navigation-drawer.ts | Implemented | use-navigation-drawer and WorkspaceShell unit tests; e2e `RP-D1` at 320 and 768 px (failed before the fix) | Past either end focus exits to the browser's controls (normal for an inert modal); no visible close button inside the drawer, so Escape is the keyboard close |
| RP-D2 stylesheet split | Round C sign-in and drawer-footer rules live in `sign-in.css` and `navigation-drawer.css`, imported right after `App.css` | src/App.tsx, src/sign-in.css, src/navigation-drawer.css | Implemented | Sorted-line comparison of old vs new CSS; `build`; 320 px and resize e2e; acceptance run | `App.css` remains 1,988 lines (reason recorded above) |
| RP-R4 model fallback | 500, invalid JSON, schema failure and network error render from the bundled model with a Retry banner | lib/api.ts, use-app-settings.ts, ModelFallbackBanner.tsx | Implemented | bundled-model and App.model-fallback tests; e2e `RP-R4` | The bundle can be older than the served model until Retry succeeds |
| RP-R5 strictness | `strict` on; cutoffAt is `.nullable()`; legacy model file removed; portable format scripts; CI Node from `.nvmrc` | tsconfig.app.json, api-schemas.ts, package.json, .github/workflows | Done | typecheck, format:check, git grep | None known |
| RP-R6 file size | Components under 500 lines | WorkspaceShell.tsx 321 lines (was 470) | Met | `wc -l` 2026-12-06 | RP-D2 moved the Round C sign-in and drawer-footer rules out; `App.css` is still 1,988 lines in one stylesheet (reason in the Stylesheet layout note) and `App.test.tsx` 415: left whole to avoid an unrelated restyle or test reshuffle |

## 13. Dated verification and limitations

Last documentation review: **2026-11-09**. The checks below distinguish documentation validation from application and deployment testing.

- Repository-local guide, README link, source-path references, section/contents anchors, and Mermaid syntax: passed documentation validation.
- New application tests/builds, coverage, dependency audits, browser/device accessibility/performance, hosted CI, and Vercel deployment: **not rerun for the documentation updates**.
- Frontend production builds passed on 2026-11-09 with Node 24.15.0. Build success does not establish that all application quality gates pass.
- Outstanding baseline limit: No authentication or authorization: keep the API loopback-only. The three recorded formatting failures in this repository remain; the desktop-to-320px Products overflow is fixed on feature/rp-01-source-state-and-resize.

**2026-11-26, branch `feature/rp-01-source-state-and-resize` (RP-01 and the 320px fix), Node 24.15.0, Windows.** These ran on a shared machine at 47–100% CPU from other workloads.

| Check | Command | Result |
| --- | --- | --- |
| Lint, typecheck | `npm.cmd run lint`, `npm.cmd run typecheck` | passed |
| Unit coverage | `vitest run --coverage` | 54/54 in the two final consecutive runs (63–74% CPU): 98.37% statements, 91.16% branches, 98.55% functions, 99.38% lines |
| Unit coverage under load | same, at 80% CPU or more | the pre-existing long "loads metadata…" test sometimes exceeds the 5s default timeout. The unmodified baseline did the same in 2 of 3 rounds under the same load. No timeout was raised. |
| Build, audit | `npm.cmd run build`, `npm.cmd audit` | passed, 0 vulnerabilities |
| Demo E2E | `npm.cmd run test:e2e`, mock and live | 20/20 in each mode |
| Empty-install E2E | `npm.cmd run test:e2e:empty`, mock and live | 5/5 in each mode |
| Shared acceptance suite | `scripts/retailpulse.acceptance.config.mjs` | 7/7, including the desktop-to-320px Products resize, with `RETAILPULSE_PROFILE=demo` in the shell. Without it, 7/7 fail because the wrapper starts an empty install with no metric cards; the wrapper needs `RETAILPULSE_PROFILE: 'demo'`. |
| Format | portable Prettier check | failed, only on the three recorded files |

**2026-12-06, branch `feature/rp-03-location-scope`, Node 24.15.0, Windows, shared machine.**

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm.cmd run lint` | exit 0 |
| Format | `npm.cmd run format:check` | exit 0 |
| Types | `npm.cmd run typecheck` (strict) | exit 0 |
| Unit tests and coverage | `npm.cmd run test:cov` | 16 files, 116 tests pass; statements 97.66%, branches 91%, functions 99.04%, lines 99.06% (gate 90%) |
| Build | `npm.cmd run build` | exit 0 |
| Browser, mock | `VITE_IS_MOCK=true npm.cmd run test:e2e` / `:empty` | 25 passed / 6 passed |
| Browser, live | `VITE_IS_MOCK=false npm.cmd run test:e2e` / `:empty` | 25 passed / 6 passed |
| Workspace acceptance | `retailpulse.acceptance.config.mjs`, both modes | 7 passed, 7 passed |

Not run for this round: `npm audit`, hosted CI, a Vercel deployment, device or screen-reader checks.

The baseline results below record earlier validation. Re-run the listed commands against the current revision before release.

Previously recorded application verification:

### Verification and known gaps

The frontend is built as a separate repository from the Node API. API-mode
browser tests use an isolated in-memory SQLite service on ports 5703/5704; the
unselected mock/live endpoint is made unavailable by the E2E runner.

| Scope                      | Command                               | Verified result                                                                               |
| -------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------- |
| Backend syntax             | `npm run check`                       | Pass                                                                                          |
| Backend tests and coverage | `npm run test:cov`                    | 26 tests; 100% statements, lines, and functions; 97.4% branches                               |
| Backend dependency audit   | `npm audit`                           | 0 vulnerabilities                                                                             |
| Frontend lint/build        | `npm run lint && npm run build`       | Pass                                                                                          |
| Frontend unit coverage     | `npm run test:cov`                    | 26 tests; 98.67% statements, 90.23% branches, 98.89% functions, 99.30% lines                  |
| Mock API selection         | `VITE_IS_MOCK=true npm run test:e2e`  | 15/15 passed against the isolated local API                                                   |
| Live API selection         | `VITE_IS_MOCK=false npm run test:e2e` | 15/15 passed against the isolated local API; this verifies routing, not a production database |
| Frontend dependency audit  | `npm audit`                           | 0 vulnerabilities                                                                             |

The API has no OpenAPI document, identity/role/tenant authorization, migrations,
production database, or external POS integration. SAST/secret scanning,
Core Web Vitals, slow-device/network budgets, CDN caching/compression,
PostgreSQL backup/restore, and hosted IT/QA-to-production isolation have not
been verified or configured. Keep those as explicit release blockers for any
external deployment, not as claims of completed work.

## 14. Extension rules and companion repository

Start with [README.md](../README.md) and this guide. The companion repository is [retailpulse-backend](https://github.com/gopichand-retail-apps/retailpulse-backend); clone the pair as siblings when using the existing local integration/model contract. This guide is inside the current repository and does not depend on a parent-folder architecture file to exist.

Update this guide when owned source, routes, persistence, identity, UI states, egress, or deployment behavior changes. Coordinate public contract changes with the companion repository and tests. Preserve existing data, run isolated checks with synthetic records, record failures, and review release and infrastructure changes before publication.

## Overview changes

Transactions and basket used the units percentage. Each card now selects its own metric before applying the shared format and direction thresholds.
