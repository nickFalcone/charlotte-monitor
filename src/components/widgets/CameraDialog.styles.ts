import styled from 'styled-components';
import { ModalClose } from '../common';

export const CameraClose = styled(ModalClose)`
  width: 44px;
  height: 44px;
  flex-shrink: 0;

  &:focus-visible {
    outline: 2px solid ${props => props.theme.colors.primary};
    outline-offset: 2px;
  }
`;

export const SnapshotImage = styled.img`
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
`;

export const SnapshotVideo = styled.video`
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  background: #000;
`;

export const FooterActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

export const SnapshotFallback = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 4 / 3;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 8px;
  color: ${props => props.theme.colors.text};
  font-size: 14px;
`;

export const SnapshotFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
  font-size: 13px;
  color: ${props => props.theme.colors.text};
`;

export const RefreshButton = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 14px;
  background: ${props => props.theme.colors.backgroundSecondary};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 6px;
  color: ${props => props.theme.colors.text};
  cursor: pointer;

  img {
    width: 16px;
    height: 16px;
    /* pause.svg and play.svg are light grey: darken them on the light theme */
    filter: ${props => (props.theme.iconFilter === 'none' ? 'brightness(0)' : 'none')};
  }

  &:focus-visible {
    outline: 2px solid ${props => props.theme.colors.primary};
    outline-offset: 2px;
  }
`;
