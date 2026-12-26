import type { Env } from '../_lib/env';
import { jsonResponse, errorResponse, getCached } from '../_lib/responseHelpers';

// Read-only: the cache-warmer Worker fetches the tweets and fills this key (_lib/tweetFeeds.ts).
// Do not fetch on a miss, or anonymous traffic can use up the shared RapidAPI quota.
const CACHE_KEY = 'alerts:cats-twitter';
const MAX_AGE_SECONDS = 21600;

export const onRequestGet: PagesFunction<Env> = async context => {
  const cached = await getCached(context.env.CACHE, CACHE_KEY);
  if (cached) {
    return jsonResponse(JSON.parse(cached), 200, MAX_AGE_SECONDS);
  }

  return errorResponse('CATS tweets are not available', 503);
};
