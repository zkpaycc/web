import { NETWORKS, type Snapshot } from '@zkpay/registry';
import { buildEvmSiweMessage } from '@zkpay/wallets';
import { getAddress } from 'viem';
import { ApiError, type ApiClient } from '../api/client.ts';
import type { Family } from '../families.ts';
import type { Wallet, WalletAccount } from '../wallets.ts';
import type { Session } from './session.ts';
import { signInText, valuesIn } from './sign-in-text.ts';

type Proof = Omit<
  NonNullable<Parameters<typeof ApiClient.prototype.post<'/v2/auth/session'>>[1]>['body'],
  'family'
>;

const PROOFS: Readonly<
  Record<Family, (client: ApiClient, account: WalletAccount) => Promise<Proof>>
> = {
  eip155: proveEvmAccount,
  solana: proveSolanaAccount,
  sui: proveSuiAccount,
};

const SIGN_IN_NETWORK = NETWORKS.BASE;

export async function signIn(
  client: ApiClient,
  wallet: Wallet,
  registry: Snapshot,
): Promise<Session> {
  try {
    return await signInOnce(client, wallet);
  } catch (error) {
    if (!isUnsupportedNetwork(error) || wallet.switchNetwork === undefined) throw error;
    await wallet.switchNetwork(SIGN_IN_NETWORK, registry);
    return signInOnce(client, wallet);
  }
}

function isUnsupportedNetwork(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'siwe_chain_unsupported';
}

async function signInOnce(client: ApiClient, wallet: Wallet): Promise<Session> {
  const { family, key: walletKey } = wallet;
  const account = await wallet.connect();
  const proof = await PROOFS[family](client, account);
  const { token } = await client.post('/v2/auth/session', { body: { family, ...proof } });
  const { address, chainId } = account;
  return { token, family, address, walletKey, ...(chainId === undefined ? {} : { chainId }) };
}

async function proveEvmAccount(
  client: ApiClient,
  { address, chainId = 1, sign }: WalletAccount,
): Promise<Proof> {
  const { nonce } = await client.get('/v2/auth/nonce', { query: { family: 'eip155' } });
  const message = buildEvmSiweMessage({
    domain: window.location.host,
    uri: window.location.origin,
    address: getAddress(address),
    chainId,
    nonce,
    statement: 'Sign in to zkpay.',
  });
  return { message, signature: await sign(message) };
}

async function proveSolanaAccount(
  client: ApiClient,
  { address, sign }: WalletAccount,
): Promise<Proof> {
  const { nonce, input } = await client.get('/v2/auth/nonce', {
    query: { family: 'solana', address },
  });
  const text = signInText('Solana', address, {
    chainId: input?.chainId ?? '',
    nonce,
    issuedAt: input?.issuedAt ?? '',
  });
  const signature = await sign(text);
  return { nonce, signed_message: btoa(text), signature };
}

async function proveSuiAccount(
  client: ApiClient,
  { address, sign }: WalletAccount,
): Promise<Proof> {
  const { nonce, text: offered = '' } = await client.get('/v2/auth/nonce', {
    query: { family: 'sui', address },
  });
  const text = signInText('Sui', address, { ...valuesIn(offered), nonce });
  if (text !== offered) {
    throw new Error('zkpay sent a sign-in text that is not right. Nothing was signed.');
  }
  return { nonce, signature: await sign(text) };
}
