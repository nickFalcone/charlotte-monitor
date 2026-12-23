export type CameraSource = 'NCDOT' | 'SCDOT';

/** Trimmed camera shape returned by the camera endpoints. */
export interface TrafficCamera {
  id: string;
  source: CameraSource;
  label: string;
  /** Tells apart cameras that share a label. */
  detail: string;
  roadway: string;
  direction: string;
  lat: number;
  lng: number;
  imageUrl: string;
  /** HLS stream, only for sources whose streams other sites can load (SCDOT). */
  videoUrl?: string;
}
