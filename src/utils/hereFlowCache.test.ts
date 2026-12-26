import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  hereFlowResponse,
  refreshHereFlow,
  type HereFlowCache,
} from '../../functions/_lib/hereFlow';

const memoryCache = (initial: string | null = null) => ({
  get: vi.fn<HereFlowCache['get']>().mockResolvedValue(initial),
  put: vi.fn<HereFlowCache['put']>().mockResolvedValue(undefined),
});

const stubFetch = () => {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>();
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('hereFlowResponse', () => {
  it('serves the stored traffic flow', async () => {
    const fetchMock = stubFetch();
    const response = await hereFlowResponse(memoryCache('{"results":[]}'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=900');
    expect(await response.json()).toEqual({ results: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never calls upstream during a burst of requests on an empty cache', async () => {
    const fetchMock = stubFetch();
    const cache = memoryCache();
    const responses = await Promise.all(Array.from({ length: 200 }, () => hereFlowResponse(cache)));
    expect(responses.every(response => response.status === 503)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never calls upstream when the cache read fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = stubFetch();
    const cache = memoryCache();
    cache.get.mockRejectedValue(new Error('KV unavailable'));
    expect((await hereFlowResponse(cache)).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('refreshHereFlow', () => {
  it('makes one upstream call and stores the result for two refresh intervals', async () => {
    const fetchMock = stubFetch().mockResolvedValue(new Response('{"results":[]}'));
    const cache = memoryCache();
    await refreshHereFlow(cache, 'made-up-key');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { searchParams } = new URL(fetchMock.mock.calls[0][0]);
    expect(Object.fromEntries(searchParams)).toEqual({
      in: 'circle:35.22,-80.86;r=20000',
      locationReferencing: 'shape',
      minJamFactor: '8',
      apiKey: 'made-up-key',
    });
    expect(cache.put).toHaveBeenCalledWith('alerts:here', '{"results":[]}', {
      expirationTtl: 1800,
    });
  });

  it('keeps the stored result when upstream returns an error', async () => {
    const fetchMock = stubFetch().mockResolvedValue(new Response('', { status: 429 }));
    const cache = memoryCache();
    await expect(refreshHereFlow(cache, 'made-up-key')).rejects.toThrow('429');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not leak the key when the request fails', async () => {
    stubFetch().mockRejectedValue(new Error('failed for apiKey=made-up-key'));
    await expect(refreshHereFlow(memoryCache(), 'made-up-key')).rejects.toThrow(
      /^HERE API request failed$/
    );
  });
});
