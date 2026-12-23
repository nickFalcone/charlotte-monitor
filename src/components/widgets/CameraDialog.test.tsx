import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { lightTheme } from '../../theme/theme';
import type { TrafficCamera } from '../../types/cameras';
import { CameraDialog } from './CameraDialog';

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
