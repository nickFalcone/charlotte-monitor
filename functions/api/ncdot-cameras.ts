import type { Env } from '../_lib/env';
import { ncdotCamerasResponse } from '../_lib/cameras';

export const onRequestGet: PagesFunction<Env> = async context =>
  ncdotCamerasResponse(context.env.CACHE, context.env.DRIVENC_API_KEY);
