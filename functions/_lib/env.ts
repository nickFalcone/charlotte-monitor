/**
 * Cloudflare Pages Functions environment bindings.
 *
 * These are set in Cloudflare Pages dashboard under:
 * Settings > Environment variables
 */
export interface Env {
  // Duke Energy outage API
  DUKE_OUTAGE_URL?: string;
  DUKE_OUTAGE_AUTH?: string;

  // DriveNC (NCDOT) traffic events API
  DRIVENC_API_KEY?: string;

  // Transit.land API for CATS alerts
  TRANSIT_LAND_API_KEY?: string;

  // HERE Maps API. No Pages route reads it: the cache-warmer Worker uses its own secret
  HERE_API_KEY?: string;

  // RapidAPI (tweets). No Pages route reads it: the cache-warmer Worker uses its own secret
  RAPIDAPI_KEY?: string;

  // AI Provider settings
  AI_PROVIDER?: 'openai' | 'anthropic';
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;

  // Google Air Quality + Pollen APIs
  GOOGLE_API_KEY?: string;

  // Cache warming secret for GitHub Actions workflow
  CACHE_WARMING_SECRET?: string;

  // Cloudflare KV
  CACHE: KVNamespace;
}
