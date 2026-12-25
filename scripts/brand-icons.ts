import fs from 'node:fs';
import path from 'node:path';
import type { HtmlTagDescriptor, Plugin } from 'vite';

export const ICONS_DIR = path.join(import.meta.dirname, '../packages/ui/src/brand/icons');

const ICON_FILES = [
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
];

const HEAD_LINKS: HtmlTagDescriptor[] = [
  { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
  { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'manifest', href: '/site.webmanifest' },
].map((attrs) => ({ tag: 'link', attrs, injectTo: 'head' }));

function manifest(name: string): string {
  return JSON.stringify({
    name,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    display: 'browser',
  });
}

interface BrandIconsOptions {
  readonly name: string;
  readonly shareImage?: boolean;
}

export function brandIcons({ name, shareImage = false }: BrandIconsOptions): Plugin {
  const files = shareImage ? [...ICON_FILES, 'share.png'] : ICON_FILES;
  return {
    name: 'zkpay-brand-icons',
    apply: 'build',
    transformIndexHtml: () => HEAD_LINKS,
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'site.webmanifest', source: manifest(name) });
      for (const fileName of files) {
        const source = fs.readFileSync(path.join(ICONS_DIR, fileName));
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
