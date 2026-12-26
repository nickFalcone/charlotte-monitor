/**
 * HERE Traffic Flow refresh (cache-warmer Worker) and read (Pages Function).
 *
 * Every refreshHereFlow() call spends one metered HERE transaction, so it may only run on the
 * Worker's schedule. Never call it while handling a visitor's request.
 *
 * Keep this file free of Cloudflare-specific types so tests can import it.
 */

/** Only geometry used by CHARLOTTE_PRIORITY_ROUTES (20 km around Charlotte). */
export const ALLOWED_IN = 'circle:35.22,-80.86;r=20000';

/** locationReferencing: only 'shape' is used by the app. */
export const ALLOWED_LOCATION_REFERENCING = 'shape';

/** minJamFactor: only 8 is used (jam 8+ for congestion alerts). */
export const ALLOWED_MIN_JAM_FACTOR = '8';

const CACHE_KEY = 'alerts:here';

/** Two 15-minute refresh intervals, so one failed refresh does not blank the alerts. */
const CACHE_TTL_SECONDS = 1800;

export interface HereFlowCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

/** Fetch the traffic flow once and store it. Errors never include the URL, which has the key. */
export async function refreshHereFlow(
  cache: Pick<HereFlowCache, 'put'>,
  apiKey: string
): Promise<void> {
  const url = new URL('https://data.traffic.hereapi.com/v7/flow');
  url.searchParams.set('in', ALLOWED_IN);
  url.searchParams.set('locationReferencing', ALLOWED_LOCATION_REFERENCING);
  url.searchParams.set('minJamFactor', ALLOWED_MIN_JAM_FACTOR);
  url.searchParams.set('apiKey', apiKey);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error('HERE API request failed');
  }
  if (!response.ok) throw new Error(`HERE API error: ${response.status}`);

  const data = await response.json();
  await cache.put(CACHE_KEY, JSON.stringify(data), { expirationTtl: CACHE_TTL_SECONDS });
}

/** Serve the stored traffic flow. A miss is an error response, never an upstream call. */
export async function hereFlowResponse(cache: Pick<HereFlowCache, 'get'>): Promise<Response> {
  try {
    const cached = await cache.get(CACHE_KEY);
    if (cached) {
      return new Response(cached, {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, max-age=900',
        },
      });
    }
  } catch (e) {
    console.error('KV cache read error:', e);
  }

  return new Response(JSON.stringify({ error: 'HERE traffic flow data is not available' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}
