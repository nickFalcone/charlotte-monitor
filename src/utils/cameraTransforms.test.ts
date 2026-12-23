import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  transformNcdotCameras,
  transformScdotCameras,
  loadNcdotCameras,
  cachedCameraResponse,
  ncdotCamerasResponse,
  type CameraCache,
} from '../../functions/_lib/cameras';

const ncRecord = (overrides: Record<string, unknown> = {}) => ({
  Id: 4022,
  Roadway: 'I-77',
  Direction: 'Southbound',
  Latitude: 35.19151,
  Longitude: -80.88594,
  Location: 'CCTV10-I77-6.5S',
  Views: [{ Url: 'https://www.drivenc.gov/map/Cctv/4022', Status: 'Enabled' }],
  County: 'Mecklenburg',
  ...overrides,
});

const scFeature = (props: Record<string, unknown> = {}, coords = [-80.982656, 34.913641]) => ({
  geometry: { coordinates: coords },
  properties: {
    name: '40002',
    description: 'I-77 S @ MM 77',
    route: 'I-77',
    direction: 'SB',
    jurisdiction: 'Rock Hill',
    image_url: 'https://scdotsnap.us-east-1.skyvdn.com/thumbs/40002.flv.png',
    https_url: 'https://s18.us-east-1.skyvdn.com/rtplive/40002/playlist.m3u8',
    active: true,
    ...props,
  },
});

const memoryCache = (initial: string | null = null) => ({
  get: vi.fn<CameraCache['get']>().mockResolvedValue(initial),
  put: vi.fn<CameraCache['put']>().mockResolvedValue(undefined),
});

const camera = () => transformNcdotCameras([ncRecord()])[0];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('transformNcdotCameras', () => {
  it('keeps only Mecklenburg cameras with an enabled view', () => {
    const result = transformNcdotCameras([
      ncRecord({ Id: 1, County: ' MECKLENBURG ' }),
      ncRecord({ Id: 2, County: 'Alamance' }),
      ncRecord({ Id: 3, Views: [{ Url: 'https://www.drivenc.gov/x', Status: 'Disabled' }] }),
    ]);
    expect(result.map(c => c.id)).toEqual(['ncdot-1']);
  });

  it('builds label, detail and prefixed id', () => {
    expect(camera()).toEqual({
      id: 'ncdot-4022',
      source: 'NCDOT',
      label: 'I-77 Southbound',
      detail: 'CCTV10-I77-6.5S',
      roadway: 'I-77',
      direction: 'Southbound',
      lat: 35.19151,
      lng: -80.88594,
      imageUrl: 'https://www.drivenc.gov/map/Cctv/4022',
    });
  });

  it('omits Unknown or empty direction from the label', () => {
    const result = transformNcdotCameras([
      ncRecord({ Direction: 'Unknown' }),
      ncRecord({ Direction: '' }),
    ]);
    expect(result.map(c => c.label)).toEqual(['I-77', 'I-77']);
  });

  it('drops bad records without throwing', () => {
    const result = transformNcdotCameras([
      null,
      ncRecord({ Views: undefined }),
      ncRecord({ Latitude: null }),
      ncRecord({ Latitude: 0, Longitude: 0 }),
    ]);
    expect(result).toEqual([]);
  });

  it('labels a camera with null Roadway as Traffic camera', () => {
    const [result] = transformNcdotCameras([ncRecord({ Roadway: null, Direction: null })]);
    expect(result.label).toBe('Traffic camera');
  });

  it('drops snapshot URLs that are not https', () => {
    const view = (Url: string) => ncRecord({ Views: [{ Url, Status: 'Enabled' }] });
    expect(transformNcdotCameras([view('http://www.drivenc.gov/x'), view('/map/Cctv/1')])).toEqual(
      []
    );
  });
});

describe('transformScdotCameras', () => {
  it('filters by active flag and bounding box', () => {
    const result = transformScdotCameras([
      scFeature({ name: 'edge' }, [-81.3, 34.7]),
      scFeature({ active: false }),
      scFeature({}, [-80.9, 35.3]),
      scFeature({}, [-80.5, 34.9]),
      null,
    ]);
    expect(result.map(c => c.id)).toEqual(['scdot-edge']);
  });

  it('expands direction and uses description as label', () => {
    expect(transformScdotCameras([scFeature()])[0]).toMatchObject({
      source: 'SCDOT',
      label: 'I-77 S @ MM 77',
      detail: 'Rock Hill',
      roadway: 'I-77',
      direction: 'Southbound',
      lat: 34.913641,
      lng: -80.982656,
    });
  });
});

describe('live video URLs', () => {
  it('passes through the SC https stream', () => {
    expect(transformScdotCameras([scFeature()])[0].videoUrl).toBe(
      'https://s18.us-east-1.skyvdn.com/rtplive/40002/playlist.m3u8'
    );
  });

  it('omits a missing or non-https SC stream but keeps the camera', () => {
    const result = transformScdotCameras([
      scFeature({ https_url: undefined }),
      scFeature({ https_url: 'rtmp://s18.us-east-1.skyvdn.com/rtplive/40002' }),
    ]);
    expect(result.map(c => c.videoUrl)).toEqual([undefined, undefined]);
  });

  it('never offers NC streams, which refuse outside requests', () => {
    const view = { Url: 'https://www.drivenc.gov/x', Status: 'Enabled', VideoUrl: 'https://a/b' };
    expect(transformNcdotCameras([ncRecord({ Views: [view] })])[0].videoUrl).toBeUndefined();
  });
});

describe('camera responses', () => {
  it('returns the cached body without calling the loader', async () => {
    const load = vi.fn();
    const response = await cachedCameraResponse(memoryCache('[1]'), 'k', load);
    expect(await response.text()).toBe('[1]');
    expect(load).not.toHaveBeenCalled();
  });

  it('caches a non-empty result for 3600 seconds', async () => {
    const cache = memoryCache();
    const response = await cachedCameraResponse(cache, 'k', async () => [camera()]);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=3600');
    expect(cache.put).toHaveBeenCalledWith('k', JSON.stringify([camera()]), {
      expirationTtl: 3600,
    });
  });

  it('does not cache an empty result', async () => {
    const cache = memoryCache();
    await cachedCameraResponse(cache, 'k', async () => []);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('returns 502 without leaking the key when upstream fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('failed for key=SECRET')));
    const response = await cachedCameraResponse(memoryCache(), 'k', () =>
      loadNcdotCameras('SECRET')
    );
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('SECRET');
  });

  it('returns 502 on a non-OK upstream status or a non-array body', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const upstream of [new Response('', { status: 429 }), new Response('{}')]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(upstream));
      const response = await ncdotCamerasResponse(memoryCache(), 'k');
      expect(response.status).toBe(502);
    }
  });

  it('returns 500 when the key is missing', async () => {
    const response = await ncdotCamerasResponse(memoryCache(), undefined);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'DriveNC API key not configured' });
  });
});
