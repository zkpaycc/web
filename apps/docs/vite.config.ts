import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { guidesPlugin } from './guides.ts';
import { brandIcons } from '../../scripts/brand-icons.ts';

export default defineConfig({
  plugins: [react(), guidesPlugin(), brandIcons({ name: 'zkpay docs' })],
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
