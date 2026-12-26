import type { Env } from '../_lib/env';
import {
  ALLOWED_IN,
  ALLOWED_LOCATION_REFERENCING,
  ALLOWED_MIN_JAM_FACTOR,
  hereFlowResponse,
} from '../_lib/hereFlow';

/**
 * HERE Traffic Flow API (standard Traffic, not Advanced Traffic)
 *
 * Uses the standard Traffic API (5,000 free transactions/month). We intentionally
 * avoid Advanced Traffic (2,500/month) by NOT using: advancedFeatures (e.g.
 * deepCoverage), useRefReplacements, or in=corridor with those options.
 *
 * Read-only: the cache-warmer Worker (workers/cache-warmer.ts) calls HERE on a cron
 * schedule and writes to KV. This route must never call HERE itself, or anonymous
 * requests could use up the quota.
 *
 * Query params are allowlisted: only the geometry and filters needed by the app are
 * accepted, because the stored data covers nothing else. See ALLOWED_* in _lib/hereFlow.ts.
 */

function badRequest(message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const onRequestGet: PagesFunction<Env> = async context => {
  const requestUrl = new URL(context.request.url);
  const inParam = requestUrl.searchParams.get('in');
  const locationReferencingParam = requestUrl.searchParams.get('locationReferencing');
  const minJamFactorParam = requestUrl.searchParams.get('minJamFactor');

  // Allowlist: reject values not used by the app
  if (inParam != null && inParam !== '' && inParam !== ALLOWED_IN) {
    return badRequest(`Invalid parameter: in must be omitted or "${ALLOWED_IN}"`);
  }
  if (
    locationReferencingParam != null &&
    locationReferencingParam !== '' &&
    locationReferencingParam !== ALLOWED_LOCATION_REFERENCING
  ) {
    return badRequest(
      `Invalid parameter: locationReferencing must be omitted or "${ALLOWED_LOCATION_REFERENCING}"`
    );
  }
  if (
    minJamFactorParam != null &&
    minJamFactorParam !== '' &&
    minJamFactorParam !== ALLOWED_MIN_JAM_FACTOR
  ) {
    return badRequest(
      `Invalid parameter: minJamFactor must be omitted or "${ALLOWED_MIN_JAM_FACTOR}"`
    );
  }
  // maxJamFactor: do not read; fixed server-side behavior only

  return hereFlowResponse(context.env.CACHE);
};
