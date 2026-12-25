import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
} as const;

export default defineConfig({
  root: 'gallery',
  plugins: [react(), tailwindcss()],
  server: { port: 5177 },
  preview: { port: 4177, headers: HEADERS },
  build: { target: 'es2024', outDir: '../dist', emptyOutDir: true },
});
