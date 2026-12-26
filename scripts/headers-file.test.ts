import { describe, expect, it } from 'vitest';
import { parseCsp, parseHeadersFile } from './headers-file.ts';

describe('parseHeadersFile', () => {
  it('reads every route with its headers, whose names it writes in lower case', () => {
    const file = [
      '# The whole site',
      '/*',
      "  Content-Security-Policy: default-src 'self'; connect-src https://api.example",
      '  X-Frame-Options: DENY',
      '',
      '/share.png',
      '  ! X-Frame-Options',
      '  Cache-Control: no-store',
    ].join('\n');

    expect(Object.fromEntries(parseHeadersFile(file))).toEqual({
      '/*': {
        'content-security-policy': "default-src 'self'; connect-src https://api.example",
        'x-frame-options': 'DENY',
      },
      '/share.png': { 'cache-control': 'no-store' },
    });
  });
});

describe('parseCsp', () => {
  it('reads each directive with its sources', () => {
    const policy = "default-src 'self';  img-src 'self'  data: ; upgrade-insecure-requests;";

    expect(Object.fromEntries(parseCsp(policy))).toEqual({
      'default-src': "'self'",
      'img-src': "'self' data:",
      'upgrade-insecure-requests': '',
    });
  });

  it('takes the first of two with one name, however it is written, like a browser', () => {
    expect(Object.fromEntries(parseCsp("Script-Src *; script-src 'self'"))).toEqual({ 'script-src': '*' });
  });
});
