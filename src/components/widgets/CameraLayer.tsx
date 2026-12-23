import { useMemo } from 'react';
import { Marker, Pane } from 'react-leaflet';
import type { TrafficCamera } from '../../types/cameras';
import { cameraName, createCameraMarkerIcon } from './cameraUtils';

interface CameraLayerProps {
  cameras: TrafficCamera[];
  onSelect: (camera: TrafficCamera) => void;
}

export function CameraLayer({ cameras, onSelect }: CameraLayerProps) {
  const icon = useMemo(() => createCameraMarkerIcon(), []);

  return (
    // Below alert lines and areas (400) as well as alert markers (600), so the
    // 44px hit areas never take a click meant for an alert
    <Pane name="cameras" style={{ zIndex: 350 }}>
      {cameras.map(camera => (
        <Marker
          key={camera.id}
          position={[camera.lat, camera.lng]}
          icon={icon}
          title={cameraName(camera)}
          eventHandlers={{
            click: () => onSelect(camera),
            // Leaflet does not turn Enter or Space on a marker into a click
            keydown: ({ originalEvent }) => {
              if (originalEvent.key !== 'Enter' && originalEvent.key !== ' ') return;
              originalEvent.preventDefault();
              onSelect(camera);
            },
          }}
        />
      ))}
    </Pane>
  );
}
