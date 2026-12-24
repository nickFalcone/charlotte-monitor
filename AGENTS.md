# AGENTS.md

Real-time Charlotte, NC dashboard (weather, traffic, alerts) built with React, TypeScript, and TanStack Query.

## About This File

This file provides instructions for AI coding agents working on the Charlotte Monitor dashboard.

`CLAUDE.md` is a symlink to this file, so make edits in `AGENTS.md`. Keep it accurate: if a change makes something here wrong, fix it in the same change.

## Critical Rules

### 1. Query Keys Are Centralized
**Always use `src/utils/queryKeys.ts`, never inline strings**

```typescript
// Bad
useQuery(['weather'], fetchWeather)

// Good (TanStack Query v5 object syntax)
useQuery({ queryKey: queryKeys.weather.current(lat, lng), queryFn: () => fetchWeather(lat, lng) })
```

### 2. API Keys Stay Server-Side
**Use Cloudflare Functions for authenticated APIs, never expose keys in client code**

All API keys must be in Cloudflare environment variables and accessed through serverless functions in `functions/`. Never put API keys in client-side code, even in `.env` files.

### 3. Ask Before Adding Dependencies
**Prefer existing packages; use caret versions (e.g., `^1.2.3`)**

- **Adding new packages:** Always ask the user first
- **Updating existing packages:** Minor/patch updates are OK, ask before major version bumps
- **Version format:** Always use caret (`^1.2.3`) not exact versions

### 4. Ask Before Editing CSP
**When adding a new external origin (API or image host), `public/_headers` may need updating**

Before modifying `public/_headers`, **always ask the user**. Adding any new external origin (API endpoint, image host, script source, tile server) requires CSP changes. See [CSP and security headers](./docs/CSP_AND_HEADERS.md).

### 5. No Emojis in Code or UI
**Use SVG icons or plain text instead**

Never write emojis in:
- Code (comments, strings, JSX)
- Markdown files
- UI text or labels
- Accessibility labels

For visual elements, use SVG icons from `src/assets/icons/`. For accessibility labels, use plain text descriptions (e.g., "Warning" instead of a warning-sign emoji).

### 6. Do Not Create or Modify SVG Files
**Unless the user explicitly instructs you to**

Do not create, edit, or alter any `.svg` files in `src/assets/icons/`. Use existing SVGs as-is. If an icon is needed, ask the user or suggest they add one. See [Icons](./docs/ICONS.md).

### 7. Accessibility (WCAG 2.2 AAA)
**New or changed UI must meet WCAG 2.2 AAA standards**

All UI changes must include:
- Text alternatives for images/icons (alt text, aria-label)
- Named controls (descriptive button/link text, not "click here")
- Keyboard access (tab navigation, enter/space activation)
- Visible focus indicators
- Adequate target size (44×44px minimum)
- No emojis in UI text

See [Accessibility](./docs/ACCESSIBILITY.md) for full requirements.

## Development Workflow

### Before You Code

Read the relevant guide first:

| Task | Read First |
|------|------------|
| Accessibility (WCAG 2.2 AAA) | [Accessibility](./docs/ACCESSIBILITY.md) |
| Adding/modifying React components | [React Conventions](./docs/CONVENTIONS_REACT.md) |
| Working with API data | [Data Fetching Patterns](./docs/CONVENTIONS_DATA_FETCHING.md) |
| Creating a new widget | [Widget Guide](./docs/GUIDE_WIDGETS.md) |
| Adding a new alert source | [Alert Sources Guide](./docs/ADDING_ALERT_SOURCES.md) |
| Integrating a new external API | [API Integration Guide](./docs/GUIDE_API_INTEGRATION.md) |
| Deploying or configuring env vars | [Deployment](./README.md#deployment) |
| Map/tile layer changes | [Map Tiles](./docs/MAP_TILES.md) |
| Using or adding icons | [Icons](./docs/ICONS.md) |
| Adding external origins or changing CSP | [CSP and security headers](./docs/CSP_AND_HEADERS.md) |
| Writing or modifying tests | [Testing](./docs/TESTING.md) |

See [Development Guide](./docs/DEVELOPMENT.md) for quality checks and testing.

### After Making Changes

**Required after every code change:**

```bash
npm run check:fix
```

```bash
npm test
```

If tests fail, fix them before marking your work complete. Do not ignore test failures. See [Testing](./docs/TESTING.md) for conventions.

## What to Ask vs. What to Do

### Always Ask First

- Adding new npm packages
- Modifying `public/_headers` (CSP)
- Adding new external API integrations
- Changing build configuration
- Modifying SVG files
- Adding new environment variables

### You Can Proceed Autonomously

- Bug fixes in existing code
- Updating existing dependencies (minor/patch versions)
- Adding tests for existing code
- Refactoring that keeps the same functionality
- Fixing TypeScript/ESLint errors
- Updating documentation

### When in Doubt

Make the reasonable choice, carry on, and say what you assumed. Stop to ask only when the answer would change what gets built and the code or docs don't settle it.

## Common Patterns

### Handling Errors

- Never expose API keys or sensitive data in error messages

## Known Gotchas

### React Grid Layout animations

Never use `transform` in CSS animations on `.react-grid-item`. RGL uses transforms for drag and resize; a competing animation transform causes layout glitches.

---

**Remember:** This is a production dashboard. Prioritize stability, accessibility, and security over new features.
