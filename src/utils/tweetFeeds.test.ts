import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isTweetRefreshDue,
  refreshTweetFeeds,
  type TweetCache,
} from '../../functions/_lib/tweetFeeds';

type Route = (context: { env: Record<string, unknown> }) => Promise<Response>;
interface CacheWarmer {
  scheduled(
    event: { scheduledTime: number },
    env: Record<string, unknown>,
    ctx: unknown
  ): Promise<void>;
}

// Loaded by glob so the app type-check does not pull in Cloudflare-specific types
const routes = import.meta.glob<Route>('../../functions/api/{cats,cfd,cms}-twitter.ts', {
  import: 'onRequestGet',
  eager: true,
});
const [cacheWarmer] = Object.values(
  import.meta.glob<CacheWarmer>('../../workers/cache-warmer.ts', { import: 'default', eager: true })
);

const ACCOUNTS = [
  { key: 'alerts:cats-twitter', userId: '868028628', text: 'Blue Line delays at CTC station' },
  { key: 'alerts:cfd-twitter', userId: '23398654', text: 'Structure fire; 100 block of Main St' },
  { key: 'alerts:cms-twitter', userId: '199341683', text: 'Schools on a two-hour delay today' },
];
const KEYS = { RAPIDAPI_KEY: 'test-rapidapi-key' };
const NOW = Date.UTC(2026, 0, 15, 12);

const fetchMock = vi.fn<(url: string) => Promise<Response>>();

const timeline = (userId: string, text: string) => ({
  result: {
    timeline: {
      instructions: [
        {
          entries: [
            {
              content: {
                __typename: 'TimelineTimelineItem',
                itemContent: {
                  __typename: 'TimelineTweet',
                  tweet_results: {
                    result: {
                      rest_id: `tweet-${userId}`,
                      legacy: {
                        full_text: text,
                        created_at: new Date(NOW - 60_000).toISOString(),
                        user_id_str: userId,
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    },
  },
});

const respondWithTimelines = async (url: string) => {
  const account = ACCOUNTS.find(a => url.includes(`user=${a.userId}&`));
  if (!account) throw new Error('Unexpected request');
  return new Response(JSON.stringify(timeline(account.userId, account.text)));
};

const memoryCache = () => {
  const entries = new Map<string, string>();
  return {
    entries,
    get: vi.fn(async (key: string) => entries.get(key) ?? null),
    put: vi.fn<TweetCache['put']>(async (key, value) => void entries.set(key, value)),
  };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  fetchMock.mockReset().mockImplementation(respondWithTimelines);
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('tweet routes', () => {
  it('covers all three routes', () => {
    expect(Object.keys(routes)).toHaveLength(3);
  });

  it.each(Object.entries(routes))('%s never calls upstream on a cache miss', async (_, route) => {
    const env = { ...KEYS, CACHE: memoryCache() };

    const responses = await Promise.all(Array.from({ length: 50 }, () => route({ env })));

    expect(responses.every(r => r.status === 503)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(Object.entries(routes))('%s never calls upstream when KV fails', async (_, route) => {
    const CACHE = { get: vi.fn().mockRejectedValue(new Error('KV down')) };

    const response = await route({ env: { ...KEYS, CACHE } });

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serve what the scheduled refresh wrote', async () => {
    const cache = memoryCache();
    await refreshTweetFeeds(cache, KEYS);

    const bodies = await Promise.all(
      Object.values(routes).map(async route => {
        const response = await route({ env: { CACHE: cache } });
        expect(response.status).toBe(200);
        return response.json();
      })
    );

    expect(bodies.map(body => body.data.map((t: { text: string }) => t.text)).sort()).toEqual(
      ACCOUNTS.map(a => [a.text]).sort()
    );
  });
});

describe('refreshTweetFeeds', () => {
  it('spends one upstream request per feed and outlives one missed refresh', async () => {
    const cache = memoryCache();

    await refreshTweetFeeds(cache, KEYS);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(cache.put).toHaveBeenCalledTimes(3);
    for (const [, , options] of cache.put.mock.calls) {
      expect(options.expirationTtl).toBeGreaterThan(12 * 60 * 60);
    }
  });

  it('keeps the previous copy of a feed that fails and still updates the others', async () => {
    const cache = memoryCache();
    cache.entries.set('alerts:cats-twitter', 'previous');
    fetchMock.mockImplementation(async url =>
      url.includes(`user=${ACCOUNTS[0].userId}&`)
        ? new Response('Too many requests', { status: 429 })
        : respondWithTimelines(url)
    );

    await refreshTweetFeeds(cache, KEYS);

    expect(cache.entries.get('alerts:cats-twitter')).toBe('previous');
    expect(cache.put.mock.calls.map(([key]) => key).sort()).toEqual([
      'alerts:cfd-twitter',
      'alerts:cms-twitter',
    ]);
  });

  it('does nothing without a RapidAPI key', async () => {
    const cache = memoryCache();

    await refreshTweetFeeds(cache, {});

    expect(fetchMock).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });
});

describe('cache warmer schedule', () => {
  it('is due on four of the 24 hourly runs', () => {
    const due = Array.from({ length: 24 }, (_, hour) => hour).filter(hour =>
      isTweetRefreshDue(Date.UTC(2026, 0, 15, hour))
    );
    expect(due).toEqual([0, 6, 12, 18]);
  });

  // Without an AI key the news refresh stops before it fetches, so only tweet requests are counted
  it.each([
    { hour: 12, requests: 3 },
    { hour: 13, requests: 0 },
  ])('makes $requests RapidAPI requests in the $hour:00 UTC run', async ({ hour, requests }) => {
    const env = { ...KEYS, CACHE: memoryCache() };

    await cacheWarmer.scheduled({ scheduledTime: Date.UTC(2026, 0, 15, hour) }, env, {});

    expect(fetchMock).toHaveBeenCalledTimes(requests);
  });
});
