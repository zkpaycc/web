import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { guidesPlugin } from './guides.ts';

export default defineConfig({
  plugins: [react(), guidesPlugin()],
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
