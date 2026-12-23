import styled from 'styled-components';
import { leafletControlTheme } from '../common';

export const AlertsFullMapContainer = styled.div`
  height: 100%;
  width: 100%;
  border-radius: 8px;
  overflow: hidden;
  position: relative;
  ${leafletControlTheme}

  .camera-marker {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
  }

  .camera-marker span {
    width: 14px;
    height: 14px;
    background: ${props => props.theme.colors.text};
    border: 2px solid ${props => props.theme.colors.widgetBackground};
    border-radius: 2px;
  }

  /* Raise the focused marker above its neighbours; Leaflet sets z-index inline */
  .camera-marker:focus-visible {
    z-index: 10000 !important;
    outline: 3px solid ${props => props.theme.colors.primary};
  }
`;

export const MapControlsOverlay = styled.div`
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 1000;
`;

export const CameraControlsOverlay = styled.div`
  position: absolute;
  bottom: 10px;
  left: 10px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
`;

export const CameraStatus = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
`;

export const CameraNotice = styled.div`
  padding: 4px 8px;
  background: ${props => props.theme.colors.widgetBackground};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 4px;
  color: ${props => props.theme.colors.text};
  font-size: 12px;
`;

export const CameraToggle = styled.button`
  min-width: 44px;
  min-height: 44px;
  padding: 0 14px;
  background: ${props => props.theme.colors.widgetBackground};
  border: 2px solid ${props => props.theme.colors.border};
  border-radius: 6px;
  color: ${props => props.theme.colors.text};
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &[aria-pressed='true'] {
    background: ${props => props.theme.colors.text};
    border-color: ${props => props.theme.colors.text};
    color: ${props => props.theme.colors.widgetBackground};
  }

  &:focus-visible {
    outline: 2px solid ${props => props.theme.colors.primary};
    outline-offset: 2px;
  }
`;
