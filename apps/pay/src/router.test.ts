import { describe, expect, it } from 'vitest';
import { formatPayHref, parsePayLocation } from './router.ts';

const NO_STATE = { open: [] };

describe('parsePayLocation', () => {
  it.each([
    ['/', { kind: 'home', state: NO_STATE }],
    ['/anything-else', { kind: 'home', state: NO_STATE }],
    ['/p/zkpay1abc', { kind: 'pay', id: 'zkpay1abc', state: NO_STATE }],
    ['/p/zkpay1abc/', { kind: 'pay', id: 'zkpay1abc', state: NO_STATE }],
    ['/new', { kind: 'create', state: NO_STATE }],
    ['/create', { kind: 'create', state: NO_STATE }],
    ['/x', { kind: 'explorer_home', state: NO_STATE }],
    ['/x/', { kind: 'explorer_home', state: NO_STATE }],
    ['/X', { kind: 'explorer_home', state: NO_STATE }],
    ['/x/zkpay1abc', { kind: 'explorer_record', id: 'zkpay1abc', state: NO_STATE }],
    ['/x/addr/sui/0xab', { kind: 'explorer_address', family: 'sui', address: '0xab', state: NO_STATE }],
    ['/x/addr/near/a%2Fb/', { kind: 'explorer_address', family: 'near', address: 'a/b', state: NO_STATE }],
    ['/o', { kind: 'unsupported_order', state: NO_STATE }],
    ['/o/01H9X3Y5Z7K2', { kind: 'unsupported_order', state: NO_STATE }],
  ])('reads %s the same way from the path and from the fragment of a mirror', (path, route) => {
    expect(parsePayLocation(path, '')).toEqual({ route, isFragmentRoute: false });
    expect(parsePayLocation('/ipfs/bafy/', `#${path}`)).toEqual({ route, isFragmentRoute: true });
  });

  it.each([
    ['area=forward&row=eip155:137', { area: 'forward', row: 'eip155:137', open: [] }],
    ['view=export', { view: 'export', open: [] }],
    ['view=receipt', { view: 'receipt', open: [] }],
    ['open=anatomy,%20history,', { open: ['anatomy', 'history'] }],
    ['mode=merchant', { mode: 'merchant', open: [] }],
    ['mode=popup&opener=https%3A%2F%2Fshop.example', { mode: 'popup', opener: 'https://shop.example', open: [] }],
    ['mode=merchant&opener=https%3A%2F%2Fshop.example', { mode: 'merchant', open: [] }],
    ['area=admin&view=all&mode=root', { open: [] }],
  ])('reads the state "%s" of a page, and only what it knows', (query, state) => {
    const route = { kind: 'explorer_record', id: 'zkpay1abc', state };

    expect(parsePayLocation('/x/zkpay1abc', `#${query}`).route).toEqual(route);
    expect(parsePayLocation('/', `#/x/zkpay1abc?${query}`).route).toEqual(route);
  });

  it.each([
    ['/P/ZKPAY1ABC', '', '/p/zkpay1abc'],
    ['/X/ZKPAY1ABC/', '#area=forward', '/x/zkpay1abc#area=forward'],
    ['/x/zkpay1abc', '#forward', '/x/zkpay1abc#area=forward'],
    ['/', '#/P/ZKPAY1ABC', '#/p/zkpay1abc'],
  ])('puts the usual address in the place of %s%s, as a QR code or an old link has it', (pathname, hash, href) => {
    const { route, canonicalHref } = parsePayLocation(pathname, hash);

    expect(canonicalHref).toBe(href);
    expect(route).toMatchObject({ id: 'zkpay1abc' });
  });

  it('leaves an id in mixed case as it is, so that the page can refuse it', () => {
    expect(parsePayLocation('/P/ZKPAY1abc', '').route).toMatchObject({ kind: 'pay', id: 'ZKPAY1abc' });
  });

  it('takes broken percent encoding for a damaged id, and does not fail', () => {
    expect(parsePayLocation('/p/%ZZbad', '').route).toMatchObject({ kind: 'pay', id: '%ZZbad' });
  });
});

describe('formatPayHref', () => {
  it('writes a path for the hosted page, and only a fragment for a mirror, which can sit in any folder', () => {
    const state = { area: 'forward', open: [] } as const;

    expect(formatPayHref('/x/zkpay1abc', state, false)).toBe('/x/zkpay1abc#area=forward');
    expect(formatPayHref('/x/zkpay1abc', state, true)).toBe('#/x/zkpay1abc?area=forward');
    expect(formatPayHref('/x', undefined, false)).toBe('/x');
    expect(formatPayHref('/x', undefined, true)).toBe('#/x');
  });

  it.each([false, true])('writes what parsePayLocation reads (on a mirror: %s)', (isMirror) => {
    const state = { area: 'forward', view: 'export', row: 'eip155:1', open: ['anatomy', 'history'], mode: 'merchant' } as const;
    const { pathname, hash } = new URL(formatPayHref('/x/zkpay1abc', state, isMirror), 'https://pay.example.test/');

    expect(parsePayLocation(pathname, hash).route).toEqual({ kind: 'explorer_record', id: 'zkpay1abc', state });
  });
});
