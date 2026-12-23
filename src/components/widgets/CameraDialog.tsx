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
import {
  CameraClose,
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

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setMinute(currentMinute()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [paused]);

  const togglePaused = () => {
    if (paused) setMinute(currentMinute());
    setPaused(!paused);
  };

  return (
    <>
      {failedSrc === src ? (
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
            <div>Snapshot</div>
            <div>Source: {camera.source}</div>
          </div>
        </Dialog.Description>
        <RefreshButton type="button" onClick={togglePaused}>
          <img src={paused ? playIcon : pauseIcon} alt="" aria-hidden />
          {paused ? 'Resume refresh' : 'Pause refresh'}
        </RefreshButton>
      </SnapshotFooter>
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
