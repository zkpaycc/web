import { staticPages } from '@zkpay/site/plugin';
import { defineConfig } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';

export default defineConfig({
  plugins: [staticPages('/src/pages.tsx'), brandIcons({ name: 'zkpay' })],
  build: {
    target: 'es2024',
    sourcemap: false,
    modulePreload: false,
  },
});
