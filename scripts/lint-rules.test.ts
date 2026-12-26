import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { THIS_REPO } from './test-repo.ts';

const WALLET_CODE = 'packages/wallets/src/index.ts';

describe('the lint rules', { timeout: 30_000 }, () => {
  const eslint = new ESLint({ cwd: THIS_REPO });

  async function listBrokenRules(code: string): Promise<(string | null)[] | undefined> {
    const [result] = await eslint.lintText(code, { filePath: WALLET_CODE });
    return result?.messages.map(({ ruleId }) => ruleId);
  }

  it.each(['ethers', 'ethers/providers', 'siwe'])('refuse %s, because viem does the same', async (name) => {
    expect(await listBrokenRules(`import '${name}';`)).toEqual(['no-restricted-imports']);
  });

  it.each(['viem', 'viem/siwe'])('let in %s', async (name) => {
    expect(await listBrokenRules(`import '${name}';`)).toEqual([]);
  });
});
