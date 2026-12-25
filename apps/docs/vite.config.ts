import react from '@vitejs/plugin-react';
import { brandIcons } from '@zkpay/ui/icons-plugin';
import { defineConfig } from 'vite';
import { guidesPlugin } from './guides.ts';

export default defineConfig({
  plugins: [react(), guidesPlugin(), brandIcons({ name: 'zkpay docs' })],
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
