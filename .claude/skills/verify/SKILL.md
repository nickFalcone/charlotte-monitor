---
name: verify
description: Check that a change to the dashboard works in a browser. Use before committing a change to src/, functions/, workers/ or vite.config.ts, or when asked to verify, test or try the dashboard.
---

# Verify the dashboard

Run `npm run check:fix` first, because it rewrites files. Then run these in parallel; all must pass:

```bash
npm test
npm run build
npx playwright test --project=chromium   # about 35 seconds; CI runs only Chromium
```

If Playwright has no browser, run `npx playwright install chromium`.

## Look at what you changed

For a visible change, write a throwaway spec such as `e2e/zz-look.spec.ts`, run it with `npx playwright test zz-look --project=chromium`, read the screenshot, then delete the spec:

```ts
import { test } from '@playwright/test';
import { mockApiRoutes, ONE_NWS_HEAT_ADVISORY } from './helpers/mock-routes';
test('look', async ({ page }) => {
  await mockApiRoutes(page, { nwsAlerts: ONE_NWS_HEAT_ADVISORY });
  await page.addInitScript(() => localStorage.setItem('charlotte-onboarding-seen', 'true'));
  await page.goto('/');
  await page.getByText('Heat Advisory', { exact: true }).first().waitFor();
  await page.screenshot({ path: '<your scratchpad>/dashboard.png' });
});
```

`mockApiRoutes` replaces every external API, so this is free and repeatable. Take the screenshot in light and dark themes and at a phone width when layout or color changed, and tab through new controls to check focus.

## What this does not cover

- **`functions/` and `workers/`:** the dev server has its own copies of several endpoints in `vite.config.ts`, so a passing browser test does not exercise the deployed code. There are no tests beside the functions either; only the shared prompt and API helpers in `src/utils/` have them. Change both copies when behavior changes, and check the endpoint on the PR's preview deployment.
- **Live upstream data and AI summaries:** these need real keys and cost money. Say in your report that they are untested.
- **CSP:** `public/_headers` applies only on Cloudflare. A new external origin works locally and can still be blocked in production, so check it on the PR's preview deployment.
