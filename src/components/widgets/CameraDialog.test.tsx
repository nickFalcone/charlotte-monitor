import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { lightTheme } from '../../theme/theme';
import type { TrafficCamera } from '../../types/cameras';
import { CameraDialog } from './CameraDialog';

const hls = vi.hoisted(() => ({
  supported: true,
  instances: [] as {
    source?: string;
    destroyed: boolean;
    emitError: (fatal: boolean) => void;
  }[],
}));

vi.mock('hls.js', () => ({
  default: class {
    static Events = { ERROR: 'hlsError' };
    static isSupported = () => hls.supported;
    source?: string;
    destroyed = false;
    private onError?: (event: string, data: { fatal: boolean }) => void;
    constructor() {
      hls.instances.push(this);
    }
    on(_event: string, handler: (event: string, data: { fatal: boolean }) => void) {
      this.onError = handler;
    }
    loadSource(url: string) {
      this.source = url;
    }
    attachMedia() {}
    destroy() {
      this.destroyed = true;
    }
    emitError(fatal: boolean) {
      this.onError?.('hlsError', { fatal });
    }
  },
}));

const camera: TrafficCamera = {
  id: 'ncdot-4022',
  source: 'NCDOT',
  label: 'I-77 Southbound',
  detail: 'CCTV10-I77-6.5S',
  roadway: 'I-77',
  direction: 'Southbound',
  lat: 35.19151,
  lng: -80.88594,
  imageUrl: 'https://www.drivenc.gov/map/Cctv/4022',
};

const other: TrafficCamera = { ...camera, id: 'ncdot-4023', label: 'I-85 Northbound' };

const ui = (shown: TrafficCamera | null, onClose = () => {}) => (
  <ThemeProvider theme={lightTheme}>
    <CameraDialog camera={shown} onClose={onClose} />
  </ThemeProvider>
);

const image = () => screen.getByRole('img') as HTMLImageElement;
const tick = () => act(() => vi.advanceTimersByTime(60000));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CameraDialog', () => {
  it('shows label, detail, Snapshot and the source credit', () => {
    render(ui(camera));
    expect(screen.getByRole('dialog', { name: 'I-77 Southbound' })).toBeInTheDocument();
    expect(screen.getByText('CCTV10-I77-6.5S')).toBeInTheDocument();
    expect(screen.getByText('Snapshot')).toBeInTheDocument();
    expect(screen.getByText('Source: NCDOT')).toBeInTheDocument();
  });

  it('gives the image descriptive alt text', () => {
    render(ui(camera));
    expect(image()).toHaveAttribute(
      'alt',
      'Traffic camera snapshot, I-77 Southbound, CCTV10-I77-6.5S'
    );
  });

  it('refreshes the image URL every 60 seconds', () => {
    render(ui(camera));
    const first = image().src;
    expect(first).toContain('/map/Cctv/4022?t=');
    tick();
    expect(image().src).not.toBe(first);
  });

  it('keeps the URL while paused and resumes', () => {
    render(ui(camera));
    press('Pause refresh');
    const paused = image().src;
    tick();
    expect(image().src).toBe(paused);
    press('Resume refresh');
    expect(image().src).not.toBe(paused);
  });

  it('shows a fallback on error and retries on the next refresh', () => {
    render(ui(camera));
    fireEvent.error(image());
    expect(screen.getByText('Snapshot unavailable')).toBeInTheDocument();
    tick();
    expect(screen.queryByText('Snapshot unavailable')).not.toBeInTheDocument();
    expect(image()).toBeInTheDocument();
  });

  it('starts unpaused when a different camera is opened', () => {
    const { rerender } = render(ui(camera));
    press('Pause refresh');
    rerender(ui(other));
    expect(screen.getByRole('button', { name: 'Pause refresh' })).toBeInTheDocument();
  });

  it('calls onClose on Escape', () => {
    const onClose = vi.fn();
    render(ui(camera, onClose));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

const streaming: TrafficCamera = {
  ...camera,
  id: 'scdot-40002',
  source: 'SCDOT',
  videoUrl: 'https://s18.us-east-1.skyvdn.com/rtplive/40002/playlist.m3u8',
};

describe('CameraDialog live video', () => {
  beforeEach(() => {
    vi.useRealTimers();
    hls.supported = true;
    hls.instances.length = 0;
  });

  const video = () => document.querySelector('video');
  const play = async () => {
    press('Play live video');
    await waitFor(() => expect(hls.instances).toHaveLength(1));
  };

  it('offers no video button for a camera without a stream', () => {
    render(ui(camera));
    expect(screen.queryByRole('button', { name: 'Play live video' })).not.toBeInTheDocument();
  });

  it('shows the snapshot and loads nothing until Play is pressed', () => {
    render(ui(streaming));
    expect(image()).toBeInTheDocument();
    expect(video()).toBeNull();
    expect(hls.instances).toHaveLength(0);
  });

  it('plays the stream, muted with controls, in place of the snapshot', async () => {
    render(ui(streaming));
    await play();
    expect(hls.instances[0].source).toBe(streaming.videoUrl);
    expect(video()).toHaveAttribute('controls');
    expect(video()!.muted).toBe(true);
    expect(video()).toHaveAccessibleName(
      'Live traffic camera video, I-77 Southbound, CCTV10-I77-6.5S'
    );
    expect(screen.getByText('Live video')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pause refresh' })).not.toBeInTheDocument();
  });

  it('returns to the snapshot and stops the stream on request', async () => {
    render(ui(streaming));
    await play();
    press('Show snapshot');
    expect(image()).toBeInTheDocument();
    expect(hls.instances[0].destroyed).toBe(true);
  });

  it('stops the stream when the dialog closes', async () => {
    const { rerender } = render(ui(streaming));
    await play();
    rerender(ui(null));
    await waitFor(() => expect(hls.instances[0].destroyed).toBe(true));
  });

  it('ignores a recoverable stream error', async () => {
    render(ui(streaming));
    await play();
    act(() => hls.instances[0].emitError(false));
    expect(video()).not.toBeNull();
  });

  it('falls back to the snapshot on a fatal stream error', async () => {
    render(ui(streaming));
    await play();
    act(() => hls.instances[0].emitError(true));
    expect(image()).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Live video unavailable');
  });

  it('falls back when the browser cannot play the stream at all', async () => {
    hls.supported = false;
    render(ui(streaming));
    press('Play live video');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Live video unavailable')
    );
    expect(image()).toBeInTheDocument();
  });
});
