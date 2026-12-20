import '@zkpay/ui/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PayApp } from './App.tsx';

const rootEl = document.getElementById('root');
if (rootEl !== null) {
  createRoot(rootEl).render(
    <StrictMode>
      <PayApp />
    </StrictMode>,
  );
}
