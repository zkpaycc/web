import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { staticPages } from '@zkpay/site/plugin';
import { defineConfig } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), staticPages('/src/pages.tsx'), brandIcons({ name: 'zkpay docs' })],
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
