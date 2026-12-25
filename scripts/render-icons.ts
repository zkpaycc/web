import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { SHARE_HEIGHT, SHARE_PICTURE, SHARE_WIDTH } from '../packages/site/src/share-picture.ts';
import { ICONS_DIR } from './brand-icons.ts';
import { faviconSvg, homeScreenSvg, shareSvg } from './icon-drawings.ts';

const FAVICON_SIZES = [16, 32, 48];
const HOME_SCREEN_FILES = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

const ICO_HEADER_BYTES = 6;
const ICO_ENTRY_BYTES = 16;

interface Png {
  readonly size: number;
  readonly data: Buffer;
}

function toIco(images: readonly Png[]): Buffer {
  const header = Buffer.alloc(ICO_HEADER_BYTES);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = ICO_HEADER_BYTES + images.length * ICO_ENTRY_BYTES;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(ICO_ENTRY_BYTES);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.byteLength, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.byteLength;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();

  const toPng = async (svg: string, width: number, height = width): Promise<Buffer> => {
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`,
    );
    return page.screenshot({ omitBackground: true });
  };

  fs.writeFileSync(path.join(ICONS_DIR, 'favicon.svg'), faviconSvg());
  fs.writeFileSync(path.join(ICONS_DIR, 'home-screen.svg'), homeScreenSvg());
  fs.writeFileSync(path.join(ICONS_DIR, 'share.svg'), shareSvg());

  const faviconImages: Png[] = [];
  for (const size of FAVICON_SIZES) {
    faviconImages.push({ size, data: await toPng(faviconSvg(), size) });
  }
  fs.writeFileSync(path.join(ICONS_DIR, 'favicon.ico'), toIco(faviconImages));

  for (const [file, size] of Object.entries(HOME_SCREEN_FILES)) {
    fs.writeFileSync(path.join(ICONS_DIR, file), await toPng(homeScreenSvg(), size));
  }

  fs.writeFileSync(SHARE_PICTURE, await toPng(shareSvg(), SHARE_WIDTH, SHARE_HEIGHT));
} finally {
  await browser.close();
}
