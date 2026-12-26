import './gallery.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyDisplaySettings, readDisplaySettings } from '@zkpay/ui/lib/display-settings';
import { Gallery } from './Gallery.tsx';

applyDisplaySettings(readDisplaySettings());

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <Gallery />
    </StrictMode>,
  );
}
