import type { Env } from '../_lib/env';
import { cachedCameraResponse, loadScdotCameras, SCDOT_CAMERAS_CACHE_KEY } from '../_lib/cameras';

export const onRequestGet: PagesFunction<Env> = async context =>
  cachedCameraResponse(context.env.CACHE, SCDOT_CAMERAS_CACHE_KEY, loadScdotCameras);
