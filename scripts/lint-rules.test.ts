import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { THIS_REPO } from './test-repo.ts';

const WALLET_CODE = 'packages/wallets/src/index.ts';

describe('the lint rules', { timeout: 30_000 }, () => {
  const eslint = new ESLint({ cwd: THIS_REPO });

  async function listBrokenRules(code: string, filePath = WALLET_CODE): Promise<(string | null)[] | undefined> {
    const [result] = await eslint.lintText(code, { filePath });
    return result?.messages.map(({ ruleId }) => ruleId);
  }

  it.each(['ethers', 'ethers/providers', 'siwe'])('refuse %s, because viem does the same', async (name) => {
    expect(await listBrokenRules(`import '${name}';`)).toEqual(['no-restricted-imports']);
  });

  it.each(['viem', 'viem/siwe'])('let in %s', async (name) => {
    expect(await listBrokenRules(`import '${name}';`)).toEqual([]);
  });

  it.each([
    "export const base = 'eip155:8453';",
    "export const usdc = 'eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';",
    "export const devnet = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';",
    "export const testnet = 'sui:testnet';",
    'export const base = `eip155:8453`;',
    "import { NETWORKS } from '@zkpay/registry'; export const base = NETWORKS.BASE;",
    "import * as registry from '@zkpay/registry'; export const base = registry.NETWORKS.BASE;",
    "export { NETWORKS } from '@zkpay/registry';",
  ])('refuse %s, because the registry says which networks there are', async (code) => {
    expect(await listBrokenRules(code)).toEqual(['no-restricted-syntax']);
  });

  it('let in what Wallet Standard calls the features of a wallet', async () => {
    expect(await listBrokenRules("export const feature = 'solana:signMessage';")).toEqual([]);
  });

  it.each([
    'packages/ui/src/lib/suggested-networks.ts',
    'apps/pay/src/sanctions-check.ts',
    'packages/wallets/src/verified.ts',
  ])(
    'let %s choose networks, but only by their names',
    async (file) => {
      const byName = "import { NETWORKS } from '@zkpay/registry'; export const chosen = [NETWORKS.BASE];";

      expect(await listBrokenRules(byName, file)).toEqual([]);
      expect(await listBrokenRules("export const chosen = ['eip155:8453'];", file)).toEqual(['no-restricted-syntax']);
    },
  );

  it.each([
    'export const msgs = { sent: (address: string) => `Sent to ${address}` };',
    'export const msgs = { paid: (txHash: string) => `Tx ${txHash}` };',
    'export const msgs = { found: (paymentRef: string) => `Ref ${paymentRef}` };',
    'export const msgs = { signed: (signature: string) => `Sig ${signature}` };',
    'export const msgs = { link: (id: string) => `Id ${id}` };',
  ])('refuse a message that takes an address, an id or a hash: %s', async (code) => {
    expect(await listBrokenRules(code, 'packages/i18n/src/pay.en.ts')).toEqual([
      'zkpay/no-bare-exact-values-in-messages',
    ]);
  });

  it('let a message take an amount and a network', async () => {
    const ok = 'export const msgs = { pay: (amount: string, network: string) => `Pay ${amount} on ${network}` };';
    expect(await listBrokenRules(ok, 'packages/i18n/src/pay.en.ts')).toEqual([]);
  });

  it.each([
    'export function View({ address }: { address: string }) { return <p>{address}</p>; }',
    'export function View({ txHash }: { txHash: string }) { return <span>{txHash}</span>; }',
    'export function View({ payment }: { payment: { ref: string } }) { return <p>{`Ref ${payment.ref}`}</p>; }',
  ])('refuse a bare address, hash or ref in JSX: %s', async (code) => {
    expect(await listBrokenRules(code, 'apps/pay/src/App.tsx')).toEqual([
      'zkpay/no-bare-exact-values-in-jsx',
    ]);
  });

  it.each([
    'import { CopyValue } from "@zkpay/ui/components/copy-value"; export function View({ address }: { address: string }) { return <p><CopyValue>{address}</CopyValue></p>; }',
    'export function View({ address }: { address: string }) { return <p><bdi dir="ltr">{address}</bdi></p>; }',
  ])('let an address stand inside CopyValue or bdi: %s', async (code) => {
    expect(await listBrokenRules(code, 'apps/pay/src/App.tsx')).toEqual([]);
  });
});
