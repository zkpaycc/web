import '@zkpay/ui/styles.css';
import './docs.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import guides from 'virtual:guides';
import { DocsApp } from './App.tsx';

const API_URL = import.meta.env.VITE_API_URL ?? 'https://api.zkpay.cc';

const rootEl = document.getElementById('root');
if (rootEl !== null) {
  createRoot(rootEl).render(
    <StrictMode>
      <DocsApp
        guides={guides}
        pathname={window.location.pathname}
        openApiUrl={`${API_URL}/v2/openapi.json`}
      />
    </StrictMode>,
  );
}
