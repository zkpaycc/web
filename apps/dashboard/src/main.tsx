import '@zkpay/ui/styles.css';
import { getSnapshot } from '@zkpay/registry';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DashboardApp } from './App.tsx';

const { VITE_API_URL: apiUrl = 'https://api.zkpay.cc', VITE_PAY_HOST: payHost = 'pay.zkpay.cc' } =
  import.meta.env;

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <DashboardApp config={{ apiUrl, payHost, registry: getSnapshot() }} />
    </StrictMode>,
  );
}
