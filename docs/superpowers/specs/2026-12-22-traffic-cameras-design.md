# Traffic camera snapshots on the alerts map (issue #110)

## Intent

Commuters can check road conditions on both sides of the state line from the existing
alerts map, seeing where each camera sits relative to incidents.

## Goals and non-goals

- Goal: NCDOT (Mecklenburg) and SCDOT (York and Lancaster area) still snapshots as
  markers on the map in `AlertsMapTab.tsx`.
- Non-goals: video/HLS, object detection, other counties, a separate Cameras tab.
- Anti-goals: cameras burying alert markers; labelling stills as "Live"; scraping
  DriveNC internal endpoints.

## Approaches

1. Layer on the existing alerts map (chosen): location is visible next to incidents.
   Markers can crowd each other.
2. Cameras tab with a list grouped by road: simpler and less crowded, but no positions.
   Rejected because positioning on the map matters to the maintainer.

SCDOT's public GeoJSON feed is used, on the maintainer's decision. No public terms of
use for it were found.

## Data

- `functions/api/ncdot-cameras.ts`: DriveNC `/api/v2/get/cameras` with the existing
  `DRIVENC_API_KEY`. Keep Mecklenburg only. KV key `cameras:ncdot:drivenc`.
- `functions/api/scdot-cameras.ts`: the Iteris GeoJSON. Keep `active` features within
  34.7 to 35.2 N, -81.3 to -80.6 W. KV key `cameras:scdot:511sc`.
- Both use a 1 hour TTL and return
  `{ id, source, label, detail, roadway, direction, lat, lng, imageUrl }` (`detail` tells
  apart cameras that share a label). Ids are prefixed by
  source. Cameras with no enabled view or bad coordinates are dropped.
- Pure transforms live in `functions/_lib/cameras.ts` so the Functions and the Vite dev
  server share them.
- The client queries the two sources separately (keys in `queryKeys.ts`), so one
  failing still shows the other.

## UI

- A "Show cameras" toggle button on the map, off by default, with `aria-pressed`.
  Cameras are only fetched once it is on. The choice is not saved between visits.
- Camera markers look different in shape from alert markers, have a 44px hit area,
  and sit beneath alert markers, lines and areas. No clustering (it would need a new package). Markers
  will overlap when zoomed out; zooming in separates them.
- Activating a marker (click or Enter) opens a dialog, not a Leaflet popup, for
  reliable focus handling and Escape to close. It shows the label, the snapshot,
  "Snapshot", and "Source: NCDOT" or "Source: SCDOT".
- While the dialog is open the image refreshes every 60s (`?t=<minute>`), with a
  Pause button. No announcements or focus moves on refresh.
- A failed image shows a text fallback. A failed source shows a short notice.
- Alt text: "Traffic camera snapshot, <label>".
- The map now renders even when no alerts have locations, so cameras stay reachable.
- Cameras do not affect the map's fit-to-alerts bounds.

## Changes needing approval

- `public/_headers`: add `https://www.drivenc.gov` and
  `https://scdotsnap.us-east-1.skyvdn.com` to `img-src`.
- `vite.config.ts`: dev middleware for the two camera endpoints.
- No new npm packages, environment variables or SVG files.

## Open item

None. Checked on 2026-12-22 with the real key: field names match the DriveNC docs, all
Mecklenburg snapshot URLs are on `www.drivenc.gov`, 165 cameras of which 142 are
enabled. The SC area has 44 active cameras.

## Testing

Function tests (missing key, upstream errors, non-array, county filter, bounding box
and `active` filter, label building, KV hit) and UI tests (toggle, markers, alt text,
image error fallback, keyboard access). `npm run check:fix` and `npm test` pass.

## Follow-up: SCDOT live video

Supersedes the "video/HLS" non-goal for SCDOT only. NC streams refused outside requests
with 401, so NC stays on snapshots.

- The dialog opens on the snapshot; "Play live video" starts the HLS stream, muted, with
  controls. Nothing autoplays before that. A fatal error returns to the snapshot with
  "Live video unavailable".
- `hls.js` (`^1.7.5`) is imported only when play is pressed; native HLS is the fallback.
- CSP: `s18`, `s19`, `s20.us-east-1.skyvdn.com` in `connect-src` and `media-src`;
  `blob:` in `media-src` and `worker-src`.
