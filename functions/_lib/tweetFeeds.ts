/**
 * WRITE path for the CATS, CFD and CMS tweet feeds, run by the cache-warmer Worker
 * (workers/cache-warmer.ts) on its cron schedule.
 *
 * The three feeds share one RapidAPI quota (500 requests/month). Never call this from a Pages
 * Function: anonymous traffic would then decide how much of the quota is spent. The routes in
 * functions/api/ only read the KV keys written here.
 *
 * Keep this file free of Cloudflare-specific types so tests can import it.
 */
import { isServiceAlertTweet } from '../../src/utils/catsFilters';
import { isCFDIncidentTweet } from '../../src/utils/cfdFilters';
import { isCMSAlertTweet } from '../../src/utils/cmsFilters';
import { isWithinLast24Hours } from '../../src/utils/twitterFilters';
import { extractLocationFromTweet } from '../../src/utils/cfdAddressParser';
import { geocodeAddress } from './hereGeocode';
import { fetchTwitter241Tweets, type TwitterTweet } from './twitter241';

const CATS_TWITTER_USER_ID = '868028628';
const CFD_TWITTER_USER_ID = '23398654';
const CMS_TWITTER_USER_ID = '199341683';

// 3 feeds x 4 runs/day = 12 requests/day, at most 372/month (quota: 500/month)
const REFRESH_INTERVAL_HOURS = 6;
// Two intervals plus slack, so one failed refresh keeps serving the previous copy
const KV_TTL_SECONDS = 13 * 60 * 60;

export interface TweetCache {
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

export interface TweetFeedKeys {
  RAPIDAPI_KEY?: string;
  HERE_API_KEY?: string;
}

interface CFDTweetEnriched {
  id: string;
  text: string;
  createdAt: string;
  author?: { id: string };
  type?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
}

/** True for the hourly cron runs that should refresh the tweets (00, 06, 12 and 18 UTC) */
export function isTweetRefreshDue(scheduledTime: number): boolean {
  return new Date(scheduledTime).getUTCHours() % REFRESH_INTERVAL_HOURS === 0;
}

/** Fetch one account's timeline and keep its own recent tweets that match the feed's filter */
async function loadAlertTweets(
  userId: string,
  apiKey: string,
  isAlertTweet: (text: string) => boolean
): Promise<TwitterTweet[]> {
  const allTweets = await fetchTwitter241Tweets({ userId, apiKey });
  return allTweets.filter(
    t =>
      t.author?.id === userId &&
      (t.type === 'tweet' || t.type === 'quote') &&
      isAlertTweet(t.text) &&
      isWithinLast24Hours(t.createdAt)
  );
}

/** Add the parsed location and, when a HERE key is set, its coordinates to each CFD tweet */
async function enrichCfdTweets(
  cfdTweets: TwitterTweet[],
  hereKey: string | undefined
): Promise<CFDTweetEnriched[]> {
  const results = await Promise.allSettled(
    cfdTweets.map(async t => {
      const location = extractLocationFromTweet(t.text);
      const result: CFDTweetEnriched = {
        id: t.id,
        text: t.text,
        createdAt: t.createdAt,
        author: t.author,
        type: t.type,
        location,
      };
      if (location && hereKey) {
        const coords = await geocodeAddress(location, hereKey);
        if (coords) {
          result.latitude = coords.latitude;
          result.longitude = coords.longitude;
        }
      }
      return result;
    })
  );

  return results.map((outcome, i) => {
    if (outcome.status === 'fulfilled') {
      return outcome.value;
    }
    const t = cfdTweets[i];
    console.error('CFD geocoding failed for tweet', t.id, outcome.reason);
    return {
      id: t.id,
      text: t.text,
      createdAt: t.createdAt,
      author: t.author,
      type: t.type,
      location: extractLocationFromTweet(t.text),
    };
  });
}

/**
 * Refresh all three feeds with one RapidAPI request each. A feed that fails is logged and keeps
 * its previous KV copy; it is not retried until the next scheduled refresh.
 */
export async function refreshTweetFeeds(cache: TweetCache, keys: TweetFeedKeys): Promise<void> {
  const apiKey = keys.RAPIDAPI_KEY;
  if (!apiKey) {
    console.error('Tweet refresh skipped: RAPIDAPI_KEY not configured');
    return;
  }

  const feeds: Array<{ cacheKey: string; load: () => Promise<unknown[]> }> = [
    {
      cacheKey: 'alerts:cats-twitter',
      load: () => loadAlertTweets(CATS_TWITTER_USER_ID, apiKey, isServiceAlertTweet),
    },
    {
      cacheKey: 'alerts:cfd-twitter',
      load: async () =>
        enrichCfdTweets(
          await loadAlertTweets(CFD_TWITTER_USER_ID, apiKey, isCFDIncidentTweet),
          keys.HERE_API_KEY
        ),
    },
    {
      cacheKey: 'alerts:cms-twitter',
      load: () => loadAlertTweets(CMS_TWITTER_USER_ID, apiKey, isCMSAlertTweet),
    },
  ];

  await Promise.all(
    feeds.map(async ({ cacheKey, load }) => {
      try {
        const body = JSON.stringify({ data: await load() });
        await cache.put(cacheKey, body, { expirationTtl: KV_TTL_SECONDS });
      } catch (error) {
        console.error(`Tweet refresh failed for ${cacheKey}:`, error);
      }
    })
  );
}
