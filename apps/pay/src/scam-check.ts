export const SCAM_LIST_SOURCE = {
  label: 'Powered by GoPlus Security',
  href: 'https://gopluslabs.io',
} as const;

const TIMEOUT_MS = 2_000;

/** GoPlus lists mainnet addresses only, so a testnet address is looked up on its mainnet. */
const GOPLUS_EVM_CHAIN_IDS: Readonly<Record<string, string>> = {
  'eip155:1': '1',
  'eip155:56': '56',
  'eip155:8453': '8453',
  'eip155:11155111': '1',
  'eip155:97': '56',
  'eip155:84532': '8453',
};

const REPORTS: Readonly<Record<string, string>> = {
  sanctioned: 'sanctions',
  phishing_activities: 'phishing',
  stealing_attack: 'stolen funds',
  cybercrime: 'cybercrime',
  blackmail_activities: 'blackmail',
  money_laundering: 'money laundering',
  financial_crime: 'financial crime',
  darkweb_transactions: 'dark web payments',
  honeypot_related_address: 'scam tokens',
};

function goplusChainId(caip2: string): string | undefined {
  return caip2.startsWith('solana:') ? 'solana' : GOPLUS_EVM_CHAIN_IDS[caip2];
}

export function isScamCheckAvailable(caip2: string): boolean {
  return goplusChainId(caip2) !== undefined;
}

/**
 * Why public scam lists name this address, in plain words. Empty when it is not listed and also
 * when the lookup fails, because the check must never get in the way of a payment.
 */
export async function findScamReports(
  caip2: string,
  address: string,
  fetchFn: typeof fetch,
): Promise<readonly string[]> {
  const chainId = goplusChainId(caip2);
  if (chainId === undefined) return [];
  try {
    const response = await fetchFn(
      `https://api.gopluslabs.io/api/v1/address_security/${encodeURIComponent(address)}?chain_id=${chainId}`,
      {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) return [];
    const { result } = (await response.json()) as { result: Readonly<Record<string, string>> };
    return Object.entries(REPORTS)
      .filter(([flag]) => result[flag] === '1')
      .map(([, report]) => report);
  } catch {
    return [];
  }
}
