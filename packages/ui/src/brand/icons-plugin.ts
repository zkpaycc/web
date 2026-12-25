import fs from 'node:fs';
import path from 'node:path';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { DARK_TOKENS, LIGHT_TOKENS } from '../tokens/tokens.ts';
import { faviconSvg } from './mark.ts';

/** `pnpm icons` draws these files. */
export const ICONS_DIR = path.join(import.meta.dirname, 'icons');

const PNG_AND_ICO_FILES = ['favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

function headTag(tag: 'link' | 'meta', attrs: Record<string, string>): HtmlTagDescriptor {
  return { tag, attrs, injectTo: 'head' };
}

const HEAD_TAGS = [
  headTag('link', { rel: 'icon', href: '/favicon.ico', sizes: '32x32' }),
  headTag('link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }),
  headTag('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }),
  headTag('link', { rel: 'manifest', href: '/site.webmanifest' }),
  headTag('meta', {
    name: 'theme-color',
    content: LIGHT_TOKENS.bg,
    media: '(prefers-color-scheme: light)',
  }),
  headTag('meta', {
    name: 'theme-color',
    content: DARK_TOKENS.bg,
    media: '(prefers-color-scheme: dark)',
  }),
];

function manifest(name: string): string {
  return JSON.stringify({
    name,
    short_name: 'zkpay',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: LIGHT_TOKENS.bg,
    background_color: LIGHT_TOKENS.bg,
    display: 'browser',
  });
}

export function brandIcons({ name }: { readonly name: string }): Plugin {
  return {
    name: 'zkpay-brand-icons',
    apply: 'build',
    transformIndexHtml: () => HEAD_TAGS,
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'favicon.svg', source: faviconSvg() });
      this.emitFile({ type: 'asset', fileName: 'site.webmanifest', source: manifest(name) });
      for (const fileName of PNG_AND_ICO_FILES) {
        const source = fs.readFileSync(path.join(ICONS_DIR, fileName));
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
