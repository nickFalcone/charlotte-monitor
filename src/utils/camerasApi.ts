import type { CameraSource, TrafficCamera } from '../types/cameras';

// The same paths in dev (Vite middleware) and production (Pages Functions).
const CAMERA_URLS: Record<CameraSource, string> = {
  NCDOT: '/api/ncdot-cameras',
  SCDOT: '/api/scdot-cameras',
};

export async function fetchCameras(
  source: CameraSource,
  signal?: AbortSignal
): Promise<TrafficCamera[]> {
  const response = await fetch(CAMERA_URLS[source], { signal });
  if (!response.ok) throw new Error(`${source} cameras request failed: ${response.status}`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error(`Unexpected ${source} cameras response`);
  return data as TrafficCamera[];
}
