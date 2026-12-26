import './pay.css';
import { applyDisplaySettings, readDisplaySettings } from '@zkpay/ui/lib/display-settings';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PayApp } from './App.tsx';
import { readSavedLanguage } from './language.tsx';

async function start(root: HTMLElement): Promise<void> {
  applyDisplaySettings(readDisplaySettings());
  const language = await readSavedLanguage();
  createRoot(root).render(
    <StrictMode>
      <PayApp language={language} />
    </StrictMode>,
  );
}

const root = document.getElementById('root');
if (root !== null) void start(root);
