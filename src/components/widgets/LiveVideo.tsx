import { useEffect, useRef } from 'react';
import { SnapshotVideo } from './CameraDialog.styles';

interface LiveVideoProps {
  src: string;
  label: string;
  onError: () => void;
}

/** HLS stream player. Uses hls.js where it can, and native playback otherwise. */
export function LiveVideo({ src, label, onError }: LiveVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Keeps a new callback identity from restarting the stream
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    // Loaded on demand so the player is only downloaded when someone presses play
    import('hls.js')
      .then(({ default: Hls }) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          const hls = new Hls();
          destroy = () => hls.destroy();
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) onErrorRef.current();
          });
          hls.loadSource(src);
          hls.attachMedia(video);
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = src;
        } else {
          onErrorRef.current();
        }
      })
      .catch(() => {
        if (!cancelled) onErrorRef.current();
      });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [src]);

  return (
    <SnapshotVideo
      ref={videoRef}
      aria-label={label}
      controls
      autoPlay
      muted
      playsInline
      // Native playback reports failures here
      onError={() => onErrorRef.current()}
    />
  );
}
