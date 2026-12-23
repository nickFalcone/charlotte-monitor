# Traffic Camera Snapshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show NCDOT and SCDOT traffic camera snapshots as markers on the existing alerts map (issue #110).

**Architecture:** Pure transforms and a shared cached-response helper in `functions/_lib/cameras.ts`, used by two thin Pages Functions and a Vite dev middleware. The client queries each source separately and renders a toggleable marker layer with a snapshot dialog.

**Tech Stack:** React, TypeScript, TanStack Query v5, react-leaflet, Radix Dialog, styled-components, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-traffic-cameras-design.md`

## Global Constraints

- No new npm packages, environment variables or SVG files. Icons: `close.svg`, `pause.svg`, `play.svg`.
- No git commits, pushes or PRs (AGENTS.md). Each task ends with tests passing instead.
- No emojis. Query keys only from `src/utils/queryKeys.ts`.
- The API key never appears in a response or error message.
- WCAG 2.2 AAA: 44x44px targets, visible focus, keyboard activation.
- Stills are labelled "Snapshot", never "Live". Credit "Source: NCDOT" / "Source: SCDOT".
- Alt text: `Traffic camera snapshot, <label>` followed by `, <detail>` when detail exists.
- Approved edits outside `src/` and `functions/`: `public/_headers` (`img-src`), `vite.config.ts` (dev middleware).

## Review Focus

1. A snapshot that fails once: the fallback clears and the image retries on the next refresh (Task 3).
2. Records with no `Views`, null `Roadway`, or null/zero coordinates: dropped or labelled, never a crash (Task 1).
3. One or both sources down: the map and alerts still work, with a notice naming the failed source (Task 4).
4. Direction `Unknown` or empty: omitted from the label (Task 1).
5. A snapshot URL that is not `https:` (such as a staging or relative URL): camera dropped (Task 1).

---

### Task 1: Camera transforms, Functions and dev middleware

**Files:**
- Create: `src/types/cameras.ts`, `functions/_lib/cameras.ts`, `functions/api/ncdot-cameras.ts`, `functions/api/scdot-cameras.ts`
- Modify: `vite.config.ts`
- Test: `src/utils/cameraTransforms.test.ts`

**Interfaces (Produces):**
- `src/types/cameras.ts`: `type CameraSource = 'NCDOT' | 'SCDOT'`; `interface TrafficCamera { id: string; source: CameraSource; label: string; detail: string; roadway: string; direction: string; lat: number; lng: number; imageUrl: string }`
- `functions/_lib/cameras.ts` (imports only types; no Cloudflare types, so `src` tests and `vite.config.ts` can import it):
  - `transformNcdotCameras(raw: unknown[]): TrafficCamera[]`
  - `transformScdotCameras(features: unknown[]): TrafficCamera[]`
  - `loadNcdotCameras(apiKey: string): Promise<TrafficCamera[]>`
  - `loadScdotCameras(): Promise<TrafficCamera[]>`
  - `interface CameraCache { get(key: string): Promise<string | null>; put(key: string, value: string, options: { expirationTtl: number }): Promise<void> }`
  - `cachedCameraResponse(cache: CameraCache, key: string, load: () => Promise<TrafficCamera[]>): Promise<Response>`
  - `ncdotCamerasResponse(cache: CameraCache, apiKey: string | undefined): Promise<Response>` (missing-key check, then `cachedCameraResponse`); the NC Function calls only this.

**Values:**
- NC URL `https://www.drivenc.gov/api/v2/get/cameras?key=<encoded>&format=json`; county `mecklenburg` (trimmed, case-insensitive); first view with `Status === 'Enabled'`; `id` `ncdot-<Id>`; `label` `<Roadway> <Direction>`; `detail` `Location`.
- SC URL `https://sc.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson`; `active === true`; lat 34.7 to 35.2, lng -81.3 to -80.6 inclusive; coordinates are `[lng, lat]`; `id` `scdot-<name>`; `label` `description`; `detail` `jurisdiction`; `roadway` `route`; `direction` `NB/SB/EB/WB` expanded to `Northbound` etc.
- Cache keys `cameras:ncdot:drivenc`, `cameras:scdot:511sc`; TTL 3600; `Cache-Control: private, max-age=3600`. Cache read/write errors are logged and non-fatal.
- Loader failure (upstream non-OK, non-array, thrown fetch) returns 502 `{ "error": "Failed to fetch traffic cameras" }`. Missing key returns 500 `{ "error": "DriveNC API key not configured" }`.
- An empty result is not cached.

- [ ] **Step 1: Write failing tests** in `src/utils/cameraTransforms.test.ts`. Use a `ncRecord(overrides)` and `scFeature(overrides)` factory; stub `fetch` with `vi.stubGlobal`.

```ts
it('keeps only Mecklenburg cameras with an enabled view')      // ' MECKLENBURG ' kept; 'Alamance' and Status 'Disabled' dropped
it('builds label, detail and prefixed id')                     // { id: 'ncdot-4022', label: 'I-77 Southbound', detail: 'CCTV10-I77-6.5S' }
it('omits Unknown or empty direction from the label')          // label 'I-77'
it('drops bad records without throwing')                       // Views missing; Latitude null; 0,0; null in the array
it('labels a camera with null Roadway as Traffic camera')
it('drops snapshot URLs that are not https')                   // 'http://...' and '/map/Cctv/1'
it('filters SC by active flag and bounding box')               // active false; lat 35.3; lng -80.5 dropped; 34.7,-81.3 kept
it('expands SC direction and uses description as label')       // direction 'Southbound', label 'I-77 S @ MM 77'
it('returns the cached body without calling the loader')
it('caches a non-empty result for 3600 seconds')
it('does not cache an empty result')
it('returns 502 without leaking the key when upstream fails')  // load = () => loadNcdotCameras('SECRET'); status 502; body lacks 'SECRET'
it('returns 502 when the upstream body is not an array')
it('returns 500 when the key is missing')
```

- [ ] **Step 2:** `npx vitest run src/utils/cameraTransforms.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** the types and `functions/_lib/cameras.ts` to the interfaces above.
- [ ] **Step 4:** Add the two Functions as thin `onRequestGet: PagesFunction<Env>` wrappers: NC over `ncdotCamerasResponse(context.env.CACHE, context.env.DRIVENC_API_KEY)`, SC over `cachedCameraResponse`.
- [ ] **Step 5:** In `vite.config.ts`, add a `trafficCameraPlugin(env)` (same shape as `dukeOutagePlugin`) serving `/api/ncdot-cameras` and `/api/scdot-cameras` from the loaders, with the same status codes, no cache. The client therefore uses the same URL in dev and production.
- [ ] **Step 6:** `npx vitest run src/utils/cameraTransforms.test.ts && npm run type-check && npm run type-check:functions` — expect PASS.

### Task 2: Client API and query keys

**Files:**
- Create: `src/utils/camerasApi.ts`, `src/utils/camerasApi.test.ts`
- Modify: `src/utils/queryKeys.ts`

**Interfaces:**
- Consumes: `TrafficCamera`, `CameraSource` from Task 1.
- Produces: `fetchCameras(source: CameraSource, signal?: AbortSignal): Promise<TrafficCamera[]>`; `queryKeys.cameras.bySource(source)` returning `['cameras', source] as const`.

- [ ] **Step 1: Failing tests:** `'requests /api/ncdot-cameras for NCDOT'`, `'requests /api/scdot-cameras for SCDOT'`, `'throws on a non-OK response'`, `'throws when the body is not an array'`.
- [ ] **Step 2:** `npx vitest run src/utils/camerasApi.test.ts` — FAIL.
- [ ] **Step 3: Implement** both.
- [ ] **Step 4:** Rerun — PASS.

### Task 3: Snapshot dialog

**Files:**
- Create: `src/components/widgets/CameraDialog.tsx`, `CameraDialog.styles.ts`, `CameraDialog.test.tsx`

**Interfaces (Produces):** `CameraDialog({ camera, onClose }: { camera: TrafficCamera | null; onClose: () => void })`; `cameraName(camera: TrafficCamera): string` returning `label` or `label, detail`, exported from `src/components/widgets/cameraUtils.ts`.

Follow `AlertDetailModal.tsx` (Radix Dialog with `AnimatedDialogOverlay` / `AnimatedDialogContent`). Title is the label; `detail` below it. Image `src` is `<imageUrl>?t=<Math.floor(Date.now() / 60000)>`, advanced by a 60000ms interval that runs only while the dialog is open and not paused. Buttons: "Pause refresh" / "Resume refresh" (pause.svg / play.svg), and Close (close.svg, `aria-label="Close"`). Fallback text: `Snapshot unavailable`. No `aria-live`.

- [ ] **Step 1: Failing tests** (`afterEach(cleanup)`, `lightTheme`, `vi.useFakeTimers()`):

```ts
it('shows label, detail, Snapshot and the source credit')
it('gives the image the alt text "Traffic camera snapshot, I-77 Southbound, CCTV10-I77-6.5S"')
it('refreshes the image URL every 60 seconds')          // ?t changes after advancing 60000
it('keeps the URL while paused and resumes')
it('shows Snapshot unavailable on error and retries on the next refresh')
it('starts unpaused when a different camera is opened')
it('calls onClose on Escape')
```

- [ ] **Step 2:** `npx vitest run src/components/widgets/CameraDialog.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** Key the body by `camera.id` so pause and error state reset; store the failed URL rather than a boolean so a new URL clears the fallback.
- [ ] **Step 4:** Rerun — PASS.

### Task 4: Camera layer and toggle on the map

**Files:**
- Create: `src/components/widgets/CameraLayer.tsx`, `AlertsMapTab.test.tsx`
- Modify: `src/components/widgets/AlertsMapTab.tsx`, `AlertsMapTab.styles.ts`, `cameraUtils.ts`

**Interfaces:**
- Consumes: `fetchCameras`, `queryKeys.cameras.bySource`, `CameraDialog`, `cameraName`.
- Produces: `CameraLayer({ cameras, onSelect }: { cameras: TrafficCamera[]; onSelect: (camera: TrafficCamera) => void })`; `createCameraMarkerIcon(): L.DivIcon` (class `camera-marker`, `iconSize [44, 44]`, `iconAnchor [22, 22]`, a small square inside, unlike the alert pin).

Behavior:
- Toggle button bottom-left, text "Show cameras", `aria-pressed`, min 44x44px, off by default. Two `useQuery`s with `enabled: showCameras`, `staleTime` and `refetchInterval` of one hour.
- Markers: `zIndexOffset={-1000}`, `title={cameraName(camera)}`, open on `click` and on `keydown` Enter or Space (Leaflet does not turn Enter into a click); `preventDefault` on Space.
- `.camera-marker:focus-visible` gets a visible outline using the theme.
- Failed source notice (`role="status"`): `NCDOT cameras unavailable` / `SCDOT cameras unavailable`.
- Remove the `geoAlerts.length === 0` early return and `NoGeoAlertsContainer` (grep `e2e/` and tests for "No geo-located alerts" first and update them). `allPositions` stays alerts-only.

- [ ] **Step 1: Failing tests** (mock `camerasApi`, wrap in `QueryClientProvider` and theme; mock `BaseMapTileLayer` if tiles break happy-dom):

```ts
it('renders the map when there are no geo-located alerts')
it('does not fetch cameras until Show cameras is pressed')
it('shows markers named by label and detail, and removes them when toggled off')
it('opens the snapshot dialog on click')
it('opens the snapshot dialog on Enter and on Space')
it('keeps the other source when one fails and names the failed one')
it('shows both notices and keeps the map when both fail')
```

- [ ] **Step 2:** `npx vitest run src/components/widgets/AlertsMapTab.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** If `AlertsWidget.test.tsx` then fails for lack of a `QueryClientProvider`, add it there.
- [ ] **Step 4:** Rerun, then `npm test` — PASS.

### Task 5: CSP, docs and verification

**Files:**
- Modify: `public/_headers`, `docs/CSP_AND_HEADERS.md`

- [ ] **Step 1:** Append `https://www.drivenc.gov https://scdotsnap.us-east-1.skyvdn.com` to `img-src`; mirror it wherever `docs/CSP_AND_HEADERS.md` lists image hosts.
- [ ] **Step 2:** `npm run check:fix && npm test` — both pass.
- [ ] **Step 3:** `npm run dev`; `curl` both `/api/*-cameras` endpoints (expect roughly 142 NC and 44 SC records, no key in the output). In a browser, check the toggle, marker focus, dialog, and that focus returns to the marker on close. Report anything not checked. Stop the dev server by its process id.
