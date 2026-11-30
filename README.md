# Admind — web

This is the frontend for the Admind target design. It is a Vite, React 19 and TypeScript app.
It ships with an in-browser mock API, so it runs fully on its own with no backend.

## Look and feel

The layout follows a clean SaaS pattern:

- A lavender backdrop holds **one white app frame**: a white sidebar with a hairline divider, and the page area on `#F8F9FB`.
- A slim top bar shows a breadcrumb (workspace › page), a bordered search (⌘K), the alerts bell and a profile menu. The profile menu doubles as the demo persona switcher.
- Page titles are large and light (30px, regular weight) with a subtitle. Actions sit on the right as outlined buttons, plus one green primary button.
- Date filtering is a single range dropdown ("Oct 27 – Nov 25, 2026") with presets and a custom range.
- Cards are white with a 1px hairline instead of heavy shadows. There is one green accent (`#15965F`), and type is Inter Variable.

Design tokens are in `tailwind.config.js`. The `marker` token still exists, but it now maps to the green accent.

## Modules added in this version

| Screen | Route | What it does |
|---|---|---|
| Insights | `/w/:slug/insights` | A feed of findings (pacing, delivery, efficiency, spend concentration, growth, platform mix), each with a chart. Supports tag filters and bookmarks. |
| Alerts | `/w/:slug/monitoring` | Custom alert rules written like a sentence ("trigger when CPC on Meta rises more than 15%"), a template gallery with **Run**, and acknowledgeable system alerts. |
| Report builder | `/w/:slug/reports/builder` | Pick a report type, then a Breakdown (level and time dims, drag to reorder) and Metrics. Gives a grouped pivot with subtotals that you can save and export to CSV. |
| Filter chips | DataTable `filterFields` | "Field · operator · value" chips with operator popovers (contains, is more than, is between, includes…). Used on Campaigns and in the builder. |
| Density / zoom | every DataTable | Short, Readable or Tall rows, plus a full-screen zoom view. |

### New API endpoints (mock now, backend later)

```
GET    /workspaces/:slug/alert-rules          → AlertRule[]  (each rule is evaluated against the last 7 days)
POST   /workspaces/:slug/alert-rules          AlertRuleInput → AlertRule   (422 VALIDATION, 409 duplicate name)
DELETE /workspaces/:slug/alert-rules/:id
GET    /workspaces/:slug/saved-reports        → SavedReport[]
POST   /workspaces/:slug/saved-reports        SavedReportInput → SavedReport
DELETE /workspaces/:slug/saved-reports/:id
```

The types are in `src/api/types.ts`. Browser-only state uses these localStorage keys: `admind.rail`, `admind.density`, `admind.bookmarks.<slug>`, `admind.mockUser`, `admind.mock.rules` and `admind.mock.reports`.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

Requires Node 20+.

## Demo data

The mock has a fixed "today" of **27 Nov 2026**, and data runs through 25 Nov. It is seeded with deliberate problems so every state can be seen:

| Workspace | What to look at |
|---|---|
| **Blueband** | Google Ads is in `error`: rows were fetched but none could be normalized. TikTok has `no_data`. October Promo is active but not delivering, which raises an anomaly alert. Two targets are under-pacing. |
| **Co-op Bank** | Search Console is stale. One campaign has a 10% markup override. |
| **Naivas** | Google Ads is `partial`. This is the client workspace. |

Use the **persona switcher** at the top right to see the app as different roles. Your choice is saved in localStorage as `admind.mockUser`.

- **Antony — Admin:** sees everything.
- **Lavine — Partner + Media Manager:** union of roles, limited to some workspaces.
- **Grace — Client viewer (Naivas):** no billed cost, exports disabled by a client limit.
- **Peter — Adops:** DataHub only, no analytics.

Press **⌘K / Ctrl-K** to navigate or to use "Ask Admind". It answers from the last 30 days of metrics.

## Pointing at the real API

```bash
VITE_API_URL=https://api.example.com npm run dev
```

When `VITE_API_URL` is set, every call goes to `${VITE_API_URL}/api/v1/...` over HTTP, and the mock is not used.

The contract the backend must meet is defined in `src/api/types.ts`. That file mirrors the "Target System Design" doc:

- one `/metrics` query endpoint that returns `coverage`
- one error envelope: `{ error: { code, message, requestId, details } }`
- permissions resolved on the server and returned by `/me` as `{ [workspaceSlug | '*']: PermissionKey[] }`

## Structure

```
src/
  api/          types.ts (contract) · client.ts (transport + errors) · hooks.ts (TanStack Query)
  mock/         seed.ts (deterministic data) · server.ts (routes, metrics engine, permissions)
  app/          AppShell (sidebar, switchers, alerts) · router
  components/
    ui/         Button, Card, Badge, Input, Sheet, Dialog, Tabs, toasts…
    data/       KpiCard, CoverageBanner, DataTable, FilterChips, Density/Zoom, ChartCard, FilterBar, Pacing, InsightPanel
    states/     Empty / Connect / NoAccess / Error, plus the QueryState wrapper
  features/     home · campaigns · datahub · analytics · reports (+ builder) · insights · monitoring · settings · ask
  lib/          filters (URL state) · permissions (useCan / <Can>) · format
```

### Conventions

- **Filters live in the URL.** The keys are `range`, `from`, `to`, `cost` and `platform`. Every link carries them, so a view can be shared by copying the URL.
- **Query keys start with `['ws', slug]`.** Refresh invalidates one workspace only.
- **Every number shows where it came from.** Data pages render a `CoverageBanner`, and KPIs show "No data" rather than `0` when an account isn't healthy.
- **UI permissions are for display only.** `useCan` hides controls. The server, or the mock, still enforces permissions and returns `403 FORBIDDEN`.
- **Errors are typed.** `ErrorPanel` maps `PROVIDER_NOT_CONNECTED` to a connect prompt and `FORBIDDEN` to a no-access screen. Other errors show the request id.
