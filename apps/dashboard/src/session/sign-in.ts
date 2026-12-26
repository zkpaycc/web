import type { Snapshot } from '@zkpay/registry';
import { buildEvmSiweMessage } from '@zkpay/wallets';
import { getAddress } from 'viem';
import type { ApiClient } from '../api/client.ts';
import type { Family } from '../families.ts';
import { allOpenNetworks } from '../payments/registry.ts';
import { evmChainId, type Wallet, type WalletAccount } from '../wallets.ts';
import type { Session } from './session.ts';
import { signInText, valuesIn } from './sign-in-text.ts';

type Proof = Omit<
  NonNullable<Parameters<typeof ApiClient.prototype.post<'/v2/auth/session'>>[1]>['body'],
  'family'
>;

interface ProvenAccount extends Pick<Session, 'address' | 'chainId'> {
  readonly proof: Proof;
}

const PROOFS: Readonly<
  Record<Family, (client: ApiClient, wallet: Wallet, registry: Snapshot) => Promise<ProvenAccount>>
> = {
  eip155: proveEvmAccount,
  solana: proveSolanaAccount,
  sui: proveSuiAccount,
};

export async function signIn(
  client: ApiClient,
  wallet: Wallet,
  registry: Snapshot,
): Promise<Session> {
  const { family, key: walletKey } = wallet;
  const { proof, ...account } = await PROOFS[family](client, wallet, registry);
  const { token } = await client.post('/v2/auth/session', { body: { family, ...proof } });
  return { token, family, walletKey, ...account };
}

async function proveEvmAccount(
  client: ApiClient,
  wallet: Wallet,
  registry: Snapshot,
): Promise<ProvenAccount> {
  const { address, chainId, sign } = await connectOnOpenNetwork(wallet, registry);
  const { nonce } = await client.get('/v2/auth/nonce', { query: { family: 'eip155' } });
  const message = buildEvmSiweMessage({
    domain: window.location.host,
    uri: window.location.origin,
    address: getAddress(address),
    chainId,
    nonce,
    statement: 'Sign in to zkpay.',
  });
  return { address, chainId, proof: { message, signature: await sign(message) } };
}

/** zkpay asks a contract wallet about its signature on the network that the text names. */
async function connectOnOpenNetwork(
  wallet: Wallet,
  registry: Snapshot,
): Promise<WalletAccount & { readonly chainId: number }> {
  const open = allOpenNetworks(registry).filter(({ family }) => family === wallet.family);
  const account = await wallet.connect();
  const current = open.find(({ caip2 }) => evmChainId(caip2) === account.chainId);
  if (current !== undefined) return { ...account, chainId: evmChainId(current.caip2) };
  const [suggested] = open;
  if (suggested === undefined) {
    throw new Error('No EVM network is open for sign-in. Use a Solana or Sui wallet.');
  }
  await wallet.switchNetwork?.(suggested.caip2, registry);
  return { ...(await wallet.connect()), chainId: evmChainId(suggested.caip2) };
}

async function proveSolanaAccount(client: ApiClient, wallet: Wallet): Promise<ProvenAccount> {
  const { address, sign } = await wallet.connect();
  const { nonce, input } = await client.get('/v2/auth/nonce', {
    query: { family: 'solana', address },
  });
  const text = signInText('Solana', address, {
    chainId: input?.chainId ?? '',
    nonce,
    issuedAt: input?.issuedAt ?? '',
  });
  const signature = await sign(text);
  return { address, proof: { nonce, signed_message: btoa(text), signature } };
}

async function proveSuiAccount(client: ApiClient, wallet: Wallet): Promise<ProvenAccount> {
  const { address, sign } = await wallet.connect();
  const { nonce, text: offered = '' } = await client.get('/v2/auth/nonce', {
    query: { family: 'sui', address },
  });
  const text = signInText('Sui', address, { ...valuesIn(offered), nonce });
  if (text !== offered) {
    throw new Error('zkpay sent a sign-in text that is not right. Nothing was signed.');
  }
  return { address, proof: { nonce, signature: await sign(text) } };
}
