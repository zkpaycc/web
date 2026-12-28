import { NETWORKS } from '@zkpay/registry';
import { getRpcUrlsForNetwork } from './rpc.ts';

/** RedStone's sanctions list. It exists on Ethereum only, and an EVM address is the same on every chain. */
export const SANCTIONS_CONTRACT = '0x574Ad490fE8087B580DB227a8Ca7EfB7C19Dc8C4';

const IS_SANCTIONED_SELECTOR = '0xdf592f7d';
const ABI_TRUE = `0x${'1'.padStart(64, '0')}`;
const TIMEOUT_MS = 2_000;

export function hasSanctionsList(caip2: string): boolean {
  return caip2.startsWith('eip155:');
}

/**
 * False also when the lookup fails or takes too long, because the check must never get in the way
 * of a payment.
 */
export async function isSanctioned(address: string, fetchFn: typeof fetch): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('Timed out', 'TimeoutError'));
  }, TIMEOUT_MS);
  const data = `${IS_SANCTIONED_SELECTOR}${address.slice(2).toLowerCase().padStart(64, '0')}`;
  const body = JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'eth_call',
    params: [{ to: SANCTIONS_CONTRACT, data }, 'latest'],
  });
  try {
    for (const url of getRpcUrlsForNetwork(NETWORKS.ETHEREUM)) {
      const answer = await askNode(url, body, controller.signal, fetchFn);
      if (answer !== undefined) return answer === ABI_TRUE;
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function askNode(
  url: string,
  body: string,
  signal: AbortSignal,
  fetchFn: typeof fetch,
): Promise<string | undefined> {
  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body,
      signal,
    });
    const { result } = (await response.json()) as { result?: unknown };
    return response.ok && typeof result === 'string' ? result : undefined;
  } catch {
    return undefined;
  }
}
