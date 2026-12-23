import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchCameras } from './camerasApi';

const stubFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe('fetchCameras', () => {
  it.each([
    ['NCDOT', '/api/ncdot-cameras'],
    ['SCDOT', '/api/scdot-cameras'],
  ] as const)('requests the %s endpoint', async (source, url) => {
    const fetchMock = stubFetch(new Response('[]'));
    await expect(fetchCameras(source)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(url, { signal: undefined });
  });

  it('throws on a non-OK response', async () => {
    stubFetch(new Response('', { status: 502 }));
    await expect(fetchCameras('NCDOT')).rejects.toThrow('502');
  });

  it('throws when the body is not an array', async () => {
    stubFetch(new Response('{}'));
    await expect(fetchCameras('SCDOT')).rejects.toThrow('Unexpected');
  });
});
