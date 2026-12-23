import L from 'leaflet';
import type { TrafficCamera } from '../../types/cameras';

/** Name that tells cameras with the same label apart. */
export function cameraName(camera: TrafficCamera): string {
  return camera.detail ? `${camera.label}, ${camera.detail}` : camera.label;
}

/** Square marker, unlike the alert pin, inside a 44px hit area. */
export function createCameraMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'camera-marker',
    html: '<span aria-hidden="true"></span>',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}
