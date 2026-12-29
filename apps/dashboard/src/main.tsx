import './dashboard.css';
import { DEFAULT_ENDPOINTS, getSnapshot } from '@zkpay/registry';
import { applyDisplaySettings, readDisplaySettings } from '@zkpay/ui/lib/display-settings';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DashboardApp } from './App.tsx';

const {
  VITE_API_URL: apiUrl = DEFAULT_ENDPOINTS.api,
  VITE_PAY_HOST: payHost = new URL(DEFAULT_ENDPOINTS.pay).host,
} = import.meta.env;

applyDisplaySettings(readDisplaySettings());

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <DashboardApp config={{ apiUrl, payHost, registry: getSnapshot() }} />
    </StrictMode>,
  );
}
