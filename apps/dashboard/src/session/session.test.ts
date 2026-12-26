// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSession, storeSession, type Session } from './session.ts';

const SESSION: Session = {
  token: 'a-token',
  family: 'eip155',
  address: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
  walletKey: 'cc.zkpay.test',
};

function blocked(): never {
  throw new DOMException('Blocked', 'SecurityError');
}

describe('the stored session', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('is found again after the page is loaded again, and gone after it ended', () => {
    storeSession(SESSION);
    expect(readSession()).toEqual(SESSION);

    storeSession(undefined);
    expect(readSession()).toBeUndefined();
  });

  it.each([
    ['no JSON', '{'],
    ['nothing', 'null'],
    ['another family', JSON.stringify({ ...SESSION, family: 'other' })],
    ['no token', JSON.stringify({ ...SESSION, token: undefined })],
  ])('is not taken when it holds %s', (_, stored) => {
    storeSession(SESSION);
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(stored);

    expect(readSession()).toBeUndefined();
  });

  it('is not needed in a browser that blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    expect(() => {
      storeSession(SESSION);
    }).not.toThrow();
    expect(readSession()).toBeUndefined();
  });
});
