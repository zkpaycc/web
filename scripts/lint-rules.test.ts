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
    "import { NETWORKS } from '@zkpay/registry'; export const base = NETWORKS.BASE;",
  ])('refuse %s, because the registry says which networks there are', async (code) => {
    expect(await listBrokenRules(code)).toEqual(['no-restricted-syntax']);
  });

  it('let in what Wallet Standard calls the features of a wallet', async () => {
    expect(await listBrokenRules("export const feature = 'solana:signMessage';")).toEqual([]);
  });

  it('let one file say which networks we suggest', async () => {
    const code = "import { NETWORKS } from '@zkpay/registry'; export const suggested = [NETWORKS.BASE];";

    expect(await listBrokenRules(code, 'packages/ui/src/lib/suggested-networks.ts')).toEqual([]);
  });
});
