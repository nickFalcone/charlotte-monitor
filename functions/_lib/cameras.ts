// Traffic camera transforms and responses, shared by the Pages Functions and the Vite dev
// server. Keep this file free of Cloudflare-specific types so both (and tests) can import it.
import type { TrafficCamera } from '../../src/types/cameras';

const DRIVENC_CAMERAS_URL = 'https://www.drivenc.gov/api/v2/get/cameras';
// Public GeoJSON loaded by SCDOT's own 511 map (https://www.511sc.org).
const SCDOT_CAMERAS_URL =
  'https://sc.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson';

const NC_COUNTY = 'mecklenburg';
// York and Lancaster counties; the SC feed has no county field.
const SC_BOUNDS = { minLat: 34.7, maxLat: 35.2, minLng: -81.3, maxLng: -80.6 };
const SC_DIRECTIONS: Record<string, string> = {
  NB: 'Northbound',
  SB: 'Southbound',
  EB: 'Eastbound',
  WB: 'Westbound',
};
const CACHE_TTL_SECONDS = 3600;

export const NCDOT_CAMERAS_CACHE_KEY = 'cameras:ncdot:drivenc';
export const SCDOT_CAMERAS_CACHE_KEY = 'cameras:scdot:511sc:v2';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isHttpsUrl(value: string): boolean {
  return value.startsWith('https://');
}

function isCoordinate(lat: unknown, lng: unknown): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

export function transformNcdotCameras(raw: unknown[]): TrafficCamera[] {
  return raw.flatMap(record => {
    if (!isRecord(record) || text(record.County).toLowerCase() !== NC_COUNTY) return [];
    const views = Array.isArray(record.Views) ? record.Views.filter(isRecord) : [];
    const imageUrl = text(views.find(view => view.Status === 'Enabled')?.Url);
    const { Latitude: lat, Longitude: lng } = record;
    if (!isHttpsUrl(imageUrl) || !isCoordinate(lat, lng)) return [];

    const roadway = text(record.Roadway);
    const direction = text(record.Direction) === 'Unknown' ? '' : text(record.Direction);
    return [
      {
        id: `ncdot-${record.Id}`,
        source: 'NCDOT' as const,
        label: [roadway, direction].filter(Boolean).join(' ') || 'Traffic camera',
        detail: text(record.Location),
        roadway,
        direction,
        lat: lat as number,
        lng: lng as number,
        imageUrl,
      },
    ];
  });
}

export function transformScdotCameras(features: unknown[]): TrafficCamera[] {
  return features.flatMap(feature => {
    if (!isRecord(feature) || !isRecord(feature.properties) || !isRecord(feature.geometry)) {
      return [];
    }
    const { properties, geometry } = feature;
    const [lng, lat] = Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
    const imageUrl = text(properties.image_url);
    if (properties.active !== true || !isHttpsUrl(imageUrl) || !isCoordinate(lat, lng)) return [];
    if (
      lat < SC_BOUNDS.minLat ||
      lat > SC_BOUNDS.maxLat ||
      lng < SC_BOUNDS.minLng ||
      lng > SC_BOUNDS.maxLng
    ) {
      return [];
    }

    const direction = text(properties.direction);
    const videoUrl = text(properties.https_url);
    return [
      {
        id: `scdot-${properties.name}`,
        source: 'SCDOT' as const,
        label: text(properties.description) || 'Traffic camera',
        detail: text(properties.jurisdiction),
        roadway: text(properties.route),
        direction: SC_DIRECTIONS[direction] ?? direction,
        lat: lat as number,
        lng: lng as number,
        imageUrl,
        ...(isHttpsUrl(videoUrl) && { videoUrl }),
      },
    ];
  });
}

// Errors thrown here never include the request URL, which carries the DriveNC key.
async function fetchJson(url: string, name: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error(`${name} request failed`);
  }
  if (!response.ok) throw new Error(`${name} returned ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${name} returned invalid JSON`);
  }
}

export async function loadNcdotCameras(apiKey: string): Promise<TrafficCamera[]> {
  const url = `${DRIVENC_CAMERAS_URL}?key=${encodeURIComponent(apiKey)}&format=json`;
  const data = await fetchJson(url, 'DriveNC');
  if (!Array.isArray(data)) throw new Error('Unexpected DriveNC response');
  return transformNcdotCameras(data);
}

export async function loadScdotCameras(): Promise<TrafficCamera[]> {
  const data = await fetchJson(SCDOT_CAMERAS_URL, '511SC');
  if (!isRecord(data) || !Array.isArray(data.features)) {
    throw new Error('Unexpected 511SC response');
  }
  return transformScdotCameras(data.features);
}

export interface CameraCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

function errorResponse(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function cameraResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': `private, max-age=${CACHE_TTL_SECONDS}`,
    },
  });
}

export async function cachedCameraResponse(
  cache: CameraCache,
  key: string,
  load: () => Promise<TrafficCamera[]>
): Promise<Response> {
  try {
    const cached = await cache.get(key);
    if (cached) return cameraResponse(cached);
  } catch (e) {
    console.error('KV cache read error:', e);
  }

  let cameras: TrafficCamera[];
  try {
    cameras = await load();
  } catch (e) {
    console.error('Traffic camera fetch error:', e);
    return errorResponse(502, 'Failed to fetch traffic cameras');
  }

  const body = JSON.stringify(cameras);
  if (cameras.length > 0) {
    try {
      await cache.put(key, body, { expirationTtl: CACHE_TTL_SECONDS });
    } catch (e) {
      console.error('KV cache write error:', e);
    }
  }
  return cameraResponse(body);
}

export async function ncdotCamerasResponse(
  cache: CameraCache,
  apiKey: string | undefined
): Promise<Response> {
  if (!apiKey) return errorResponse(500, 'DriveNC API key not configured');
  return cachedCameraResponse(cache, NCDOT_CAMERAS_CACHE_KEY, () => loadNcdotCameras(apiKey));
}
