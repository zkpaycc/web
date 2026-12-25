import { describe, expect, it, vi } from 'vitest';
import {
  GOPLUS_CLEAN,
  GOPLUS_PARAM_ERROR,
  GOPLUS_SANCTIONED_THIEF,
  GOPLUS_SOLANA_DOUBT_ONLY,
} from '../test/goplus-answers.ts';
import { findScamReports, isScamCheckAvailable } from './scam-check.ts';

const EVM_ADDRESS = '0x098B716B8Aaf21512996dC57EB0615e2383E2f96';
const SOLANA_ADDRESS = 'CEzN7mqP9xoxn2HdyW6fjEJ73t7qaX9Rp2zyS6hb3iEu';
const SOLANA_MAINNET = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';

function answering(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
}

function withFlag(flag: string) {
  return { ...GOPLUS_CLEAN, result: { ...GOPLUS_CLEAN.result, [flag]: '1' } };
}

describe('findScamReports', () => {
  it('says in plain words why a listed address is listed', async () => {
    const reports = await findScamReports('eip155:1', EVM_ADDRESS, answering(GOPLUS_SANCTIONED_THIEF));
    expect(reports).toEqual(['sanctions', 'stolen funds']);
  });

  it.each([
    'sanctioned',
    'phishing_activities',
    'stealing_attack',
    'cybercrime',
    'blackmail_activities',
    'money_laundering',
    'financial_crime',
    'darkweb_transactions',
    'honeypot_related_address',
  ])('reports an address flagged for %s', async (flag) => {
    expect(await findScamReports('eip155:1', EVM_ADDRESS, answering(withFlag(flag)))).toHaveLength(1);
  });

  it.each(['mixer', 'blacklist_doubt', 'contract_address', 'fake_token', 'gas_abuse'])(
    'stays silent about an address flagged only for %s',
    async (flag) => {
      expect(await findScamReports('eip155:1', EVM_ADDRESS, answering(withFlag(flag)))).toEqual([]);
    },
  );

  it.each([
    ['a clean EVM address', 'eip155:8453', EVM_ADDRESS, GOPLUS_CLEAN],
    ['a Solana address with only a doubt mark', SOLANA_MAINNET, SOLANA_ADDRESS, GOPLUS_SOLANA_DOUBT_ONLY],
  ])('reports nothing for %s', async (_name, caip2, address, answer) => {
    expect(await findScamReports(caip2, address, answering(answer))).toEqual([]);
  });

  it.each([
    ['eip155:1', EVM_ADDRESS, '1'],
    ['eip155:56', EVM_ADDRESS, '56'],
    ['eip155:8453', EVM_ADDRESS, '8453'],
    ['eip155:11155111', EVM_ADDRESS, '1'],
    ['eip155:97', EVM_ADDRESS, '56'],
    ['eip155:84532', EVM_ADDRESS, '8453'],
    [SOLANA_MAINNET, SOLANA_ADDRESS, 'solana'],
    [SOLANA_DEVNET, SOLANA_ADDRESS, 'solana'],
  ])('asks about %s with a mainnet chain id, without cookies or a referrer', async (caip2, address, chainId) => {
    const fetchFn = answering(GOPLUS_CLEAN);
    await findScamReports(caip2, address, fetchFn);

    expect(fetchFn).toHaveBeenCalledExactlyOnceWith(
      `https://api.gopluslabs.io/api/v1/address_security/${address}?chain_id=${chainId}`,
      expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer' }),
    );
  });

  it('sends no request for a network GoPlus does not cover', async () => {
    const fetchFn = answering(GOPLUS_SANCTIONED_THIEF);
    expect(await findScamReports('sui:mainnet', '0xabc', fetchFn)).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(isScamCheckAvailable('sui:mainnet')).toBe(false);
    expect(isScamCheckAvailable('eip155:1')).toBe(true);
  });

  it.each([
    ['the lookup is refused', answering(GOPLUS_PARAM_ERROR)],
    ['the server fails', answering(GOPLUS_SANCTIONED_THIEF, 500)],
    ['the answer is not an object', answering(null)],
    ['the answer is not JSON', vi.fn<typeof fetch>(() => Promise.resolve(new Response('<html>')))],
    ['the network is down', vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch')))],
  ])('reports nothing when %s', async (_name, fetchFn) => {
    expect(await findScamReports('eip155:1', EVM_ADDRESS, fetchFn)).toEqual([]);
  });

  it('gives up after two seconds', async () => {
    const hanging = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Timed out', 'TimeoutError'));
          });
        }),
    );
    const startedAt = performance.now();
    expect(await findScamReports('eip155:1', EVM_ADDRESS, hanging)).toEqual([]);
    expect(performance.now() - startedAt).toBeGreaterThan(1_900);
    expect(performance.now() - startedAt).toBeLessThan(3_000);
  });
});
