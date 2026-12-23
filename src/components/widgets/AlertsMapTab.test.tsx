import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'styled-components';
import { lightTheme } from '../../theme/theme';
import type { CameraSource, TrafficCamera } from '../../types/cameras';
import { fetchCameras } from '../../utils/camerasApi';
import { AlertsMapTab } from './AlertsMapTab';

vi.mock('../../utils/camerasApi', () => ({ fetchCameras: vi.fn() }));
vi.mock('./BaseMapTileLayer', () => ({ BaseMapTileLayer: () => null }));

const camera = (source: CameraSource, label: string, detail: string): TrafficCamera => ({
  id: `${source}-${label}`,
  source,
  label,
  detail,
  roadway: 'I-77',
  direction: 'Southbound',
  lat: 35.19,
  lng: -80.88,
  imageUrl: 'https://www.drivenc.gov/map/Cctv/4022',
});

const bySource: Record<CameraSource, TrafficCamera[]> = {
  NCDOT: [camera('NCDOT', 'I-77 Southbound', 'CCTV10-I77-6.5S')],
  SCDOT: [camera('SCDOT', 'I-77 S @ MM 77', 'Rock Hill')],
};
const NC_NAME = 'I-77 Southbound, CCTV10-I77-6.5S';
const SC_NAME = 'I-77 S @ MM 77, Rock Hill';

const fetchMock = vi.mocked(fetchCameras);
const failFor = (...failing: CameraSource[]) =>
  fetchMock.mockImplementation(async source => {
    if (failing.includes(source)) throw new Error('down');
    return bySource[source];
  });

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={lightTheme}>
        <AlertsMapTab alerts={[]} onAlertSelect={() => {}} active />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const toggle = () => screen.getByRole('button', { name: 'Show cameras' });
const marker = (name: string) => screen.findByTitle(name);

beforeEach(() => {
  fetchMock.mockReset();
  failFor();
});

afterEach(cleanup);

describe('AlertsMapTab cameras', () => {
  it('renders the map when there are no geo-located alerts', () => {
    const { container } = renderTab();
    expect(container.querySelector('.leaflet-container')).not.toBeNull();
  });

  it('does not fetch cameras until Show cameras is pressed', () => {
    renderTab();
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows named markers and removes them when toggled off', async () => {
    renderTab();
    fireEvent.click(toggle());
    expect(await marker(NC_NAME)).toHaveAttribute('tabindex', '0');
    expect(await marker(SC_NAME)).toBeInTheDocument();
    fireEvent.click(toggle());
    expect(screen.queryByTitle(NC_NAME)).not.toBeInTheDocument();
  });

  it('opens the snapshot dialog on click', async () => {
    renderTab();
    fireEvent.click(toggle());
    fireEvent.click(await marker(NC_NAME));
    expect(screen.getByRole('dialog', { name: 'I-77 Southbound' })).toBeInTheDocument();
  });

  it.each(['Enter', ' '])('opens the snapshot dialog on the "%s" key', async key => {
    renderTab();
    fireEvent.click(toggle());
    fireEvent.keyDown(await marker(SC_NAME), { key });
    expect(screen.getByRole('dialog', { name: 'I-77 S @ MM 77' })).toBeInTheDocument();
  });

  it('returns focus to the marker when the dialog closes', async () => {
    renderTab();
    fireEvent.click(toggle());
    const opener = await marker(NC_NAME);
    opener.focus();
    fireEvent.keyDown(opener, { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('draws camera markers below alert lines and areas', async () => {
    renderTab();
    fireEvent.click(toggle());
    const pane = (await marker(NC_NAME)).closest<HTMLElement>('.leaflet-cameras-pane');
    // Leaflet draws lines and polygons at z-index 400 and tiles at 200
    expect(pane?.style.zIndex).toBe('350');
  });

  it('puts the toggle before the map in tab order', () => {
    const { container } = renderTab();
    const map = container.querySelector('.leaflet-container')!;
    expect(toggle().compareDocumentPosition(map)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('announces failures through a status region that already exists', async () => {
    failFor('SCDOT');
    renderTab();
    const status = screen.getByRole('status');
    fireEvent.click(toggle());
    await waitFor(() => expect(status).toHaveTextContent('SCDOT cameras unavailable'));
  });

  it('keeps the other source when one fails and names the failed one', async () => {
    failFor('SCDOT');
    renderTab();
    fireEvent.click(toggle());
    expect(await marker(NC_NAME)).toBeInTheDocument();
    expect(await screen.findByText('SCDOT cameras unavailable')).toBeInTheDocument();
    expect(screen.queryByText('NCDOT cameras unavailable')).not.toBeInTheDocument();
  });

  it('shows both notices and keeps the map when both fail', async () => {
    failFor('NCDOT', 'SCDOT');
    const { container } = renderTab();
    fireEvent.click(toggle());
    expect(await screen.findByText('NCDOT cameras unavailable')).toBeInTheDocument();
    expect(await screen.findByText('SCDOT cameras unavailable')).toBeInTheDocument();
    expect(container.querySelector('.leaflet-container')).not.toBeNull();
  });
});
