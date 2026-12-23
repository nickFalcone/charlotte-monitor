import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { TrafficCamera } from '../../types/cameras';
import {
  AnimatedDialogContent,
  AnimatedDialogOverlay,
  ModalBody,
  ModalCloseIcon,
  ModalHeader,
  ModalTitleText,
  ModalText,
} from '../common';
import closeIcon from '../../assets/icons/close.svg';
import pauseIcon from '../../assets/icons/pause.svg';
import playIcon from '../../assets/icons/play.svg';
import { cameraName } from './cameraUtils';
import { LiveVideo } from './LiveVideo';
import {
  CameraClose,
  FooterActions,
  RefreshButton,
  SnapshotFallback,
  SnapshotFooter,
  SnapshotImage,
} from './CameraDialog.styles';

const REFRESH_MS = 60_000;
const currentMinute = () => Math.floor(Date.now() / REFRESH_MS);

function Snapshot({ camera }: { camera: TrafficCamera }) {
  const [paused, setPaused] = useState(false);
  const [minute, setMinute] = useState(currentMinute);
  // Remember which URL failed, so the next refresh tries again
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = `${camera.imageUrl}?t=${minute}`;
  const [live, setLive] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    if (paused || live) return;
    const timer = setInterval(() => setMinute(currentMinute()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [paused, live]);

  const togglePaused = () => {
    if (paused) setMinute(currentMinute());
    setPaused(!paused);
  };

  const toggleLive = () => {
    if (live) setMinute(currentMinute());
    setVideoFailed(false);
    setLive(!live);
  };

  const handleVideoError = () => {
    setMinute(currentMinute());
    setVideoFailed(true);
    setLive(false);
  };

  return (
    <>
      {live && camera.videoUrl ? (
        <LiveVideo
          src={camera.videoUrl}
          label={`Live traffic camera video, ${cameraName(camera)}`}
          onError={handleVideoError}
        />
      ) : failedSrc === src ? (
        <SnapshotFallback>Snapshot unavailable</SnapshotFallback>
      ) : (
        <SnapshotImage
          src={src}
          alt={`Traffic camera snapshot, ${cameraName(camera)}`}
          onError={() => setFailedSrc(src)}
        />
      )}
      <SnapshotFooter>
        <Dialog.Description asChild>
          <div>
            <div>{live ? 'Live video' : 'Snapshot'}</div>
            <div>Source: {camera.source}</div>
          </div>
        </Dialog.Description>
        <FooterActions>
          {camera.videoUrl && (
            <RefreshButton type="button" onClick={toggleLive}>
              {!live && <img src={playIcon} alt="" aria-hidden />}
              {live ? 'Show snapshot' : 'Play live video'}
            </RefreshButton>
          )}
          {!live && (
            <RefreshButton type="button" onClick={togglePaused}>
              <img src={paused ? playIcon : pauseIcon} alt="" aria-hidden />
              {paused ? 'Resume refresh' : 'Pause refresh'}
            </RefreshButton>
          )}
        </FooterActions>
      </SnapshotFooter>
      <ModalText role="status">{videoFailed && 'Live video unavailable'}</ModalText>
    </>
  );
}

interface CameraDialogProps {
  camera: TrafficCamera | null;
  onClose: () => void;
}

export function CameraDialog({ camera, onClose }: CameraDialogProps) {
  // There is no Dialog.Trigger, so Radix cannot know which marker to give focus back to
  const openerRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog.Root
      open={camera !== null}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <AnimatedDialogOverlay>
          <AnimatedDialogContent
            onOpenAutoFocus={() => {
              openerRef.current = document.activeElement as HTMLElement | null;
            }}
            onCloseAutoFocus={event => {
              event.preventDefault();
              openerRef.current?.focus();
            }}
          >
            {camera && (
              <>
                <ModalHeader $color="transparent">
                  <div>
                    <Dialog.Title asChild>
                      <ModalTitleText>{camera.label}</ModalTitleText>
                    </Dialog.Title>
                    {camera.detail && <ModalText>{camera.detail}</ModalText>}
                  </div>
                  <Dialog.Close asChild>
                    <CameraClose aria-label="Close">
                      <ModalCloseIcon src={closeIcon} alt="" aria-hidden />
                    </CameraClose>
                  </Dialog.Close>
                </ModalHeader>
                <ModalBody>
                  <Snapshot key={camera.id} camera={camera} />
                </ModalBody>
              </>
            )}
          </AnimatedDialogContent>
        </AnimatedDialogOverlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
