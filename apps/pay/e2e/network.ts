import { Buffer } from 'node:buffer';
import type { BrowserContext, Page, Request, WebSocketRoute } from '@playwright/test';
import type { Network, SchemeDeployment } from '@zkpay/registry';
import type { Payment } from '@zkpay/sdk';
import { ZKPAY_DEPOSIT_FACTORY_ABI, schemeConstants } from '@zkpay/chains/evm';
import { concatHex, decodeFunctionData, getCreate2Address, hexToBigInt, type Address, type Hex } from 'viem';
import { PAY_REGISTRY } from '../src/registry.ts';
import { getRpcUrlsForNetwork } from '../src/rpc.ts';
import { SANCTIONS_CONTRACT } from '../src/sanctions-check.ts';
import {
  SOL_DEVNET_GENESIS,
  SUI_TESTNET_CHAIN_ID,
  publishedSolanaElf,
  solanaProgramAccounts,
  suiGraphqlData,
  suiPublish,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { SOLANA_DEVNET, SUI_TESTNET } from '../test/payments.ts';
import { answerPayer } from '../test/solana-rpc.ts';
import { isZkpayHost } from './zkpay-hosts.ts';

export const ZKPAY_API = 'https://api.zkpay.invalid';
export const ZKPAY_REALTIME = 'https://rt.zkpay.invalid';

export const NEWEST_BLOCK = 37;

export interface MockedTransaction {
  readonly network: string;
  readonly to: string;
  readonly hasFailed?: boolean;
  readonly block?: number;
  readonly logs?: readonly { readonly address: string; readonly topics: readonly string[]; readonly data: string }[];
}

export interface NetworkOptions {
  readonly mode?: 'healthy' | 'silent' | 'disagreeing' | 'other-code';
  /** A source that the payer enters. It answers even when the network is silent. */
  readonly ownSource?: { readonly url: string; readonly caip2: string };
  readonly balance?: bigint;
  readonly sweptLogs?: readonly {
    readonly address: string;
    readonly topics: readonly string[];
    readonly data: string;
  }[];
  readonly tokenAccount?: string;
  readonly transactions?: Readonly<Record<string, MockedTransaction>>;
  readonly isContractBusy?: boolean;
  readonly registered?: Payment;
  readonly isZkpayDown?: boolean;
}

export interface MockedNetworks {
  readonly zkpayRequests: readonly string[];
  readonly announce: (payment: Payment) => Promise<void>;
}

export function contractOn(caip2: string): SchemeDeployment {
  const deployment = PAY_REGISTRY.getSnapshot().schemeDeployments.find((candidate) => candidate.caip2 === caip2);
  if (deployment === undefined) throw new Error(`The registry lists no contract on ${caip2}`);
  return deployment;
}

const word = (value: bigint): string => `0x${value.toString(16).padStart(64, '0')}`;
const quantity = (value: bigint | number): string => `0x${value.toString(16)}`;

const { factory, implementation } = schemeConstants();

const depositBytecode = (destination: Address): Hex =>
  concatHex([
    '0x61004780600c6000396000f3',
    '0x36600557005b363d3d373d3d3d363d73',
    implementation as Address,
    '0x5af43d82803e903d91603157fd5bf3',
    destination,
  ]);

function depositAddress(data: Hex): bigint {
  const decoded = decodeFunctionData({ abi: ZKPAY_DEPOSIT_FACTORY_ABI, data });
  if (decoded.functionName !== 'depositAddress') {
    throw new Error(`Expected depositAddress call, got ${decoded.functionName}`);
  }
  const [destination, digest] = decoded.args;
  return hexToBigInt(getCreate2Address({ from: factory as Address, salt: digest, bytecode: depositBytecode(destination) }));
}

interface RpcCall {
  readonly id: number;
  readonly method: string;
  readonly params: readonly unknown[];
}

function isNetworkUrl(url: string, caip2: string): boolean {
  return getRpcUrlsForNetwork(caip2).some((listed) => new URL(listed).href === url);
}

function networkAt(url: string, { ownSource }: NetworkOptions): Network | undefined {
  const { networks } = PAY_REGISTRY.getSnapshot();
  if (url === ownSource?.url) return networks.find(({ caip2 }) => caip2 === ownSource.caip2);
  return networks.find(({ caip2 }) => isNetworkUrl(url, caip2));
}

function finalityDepth(network: Network | undefined): number {
  const finality = network?.finality;
  return finality?.kind === 'depth' && typeof finality.value === 'number' ? finality.value : 0;
}

function evmAnswer({ method, params }: RpcCall, url: string, host: string, options: NetworkOptions): unknown {
  const { mode, balance = 0n, transactions = {} } = options;
  const isFactory = (address: unknown): boolean => String(address).toLowerCase() === factory.toLowerCase();
  const known = transactions[String(params[0]).toLowerCase()];
  const transaction = known !== undefined && isNetworkUrl(url, known.network) ? known : undefined;

  switch (method) {
    case 'eth_chainId':
      return quantity(BigInt(networkAt(url, options)?.networkRef ?? 0));
    case 'eth_getCode':
      return isFactory(params[0]) ? '0x6080' : '0x';
    case 'eth_getBalance':
      return quantity(balance);
    case 'eth_call': {
      const { to, data } = params[0] as { readonly to: string; readonly data: Hex };
      const isRecipientTest = params.length > 2;
      if (isRecipientTest) return '0x01';
      if (to === SANCTIONS_CONTRACT) return word(0n);
      if (!isFactory(to)) return word(balance);
      const isWrong = mode === 'disagreeing' && host.includes('publicnode');
      return word(isWrong ? 0xdeadn : depositAddress(data));
    }
    case 'eth_getTransactionByHash':
      if (transaction === undefined) return null;
      return { to: transaction.to, value: '0x100', blockNumber: quantity(transaction.block ?? 1) };
    case 'eth_getTransactionReceipt':
      if (transaction === undefined) return null;
      return {
        status: transaction.hasFailed === true ? '0x0' : '0x1',
        blockNumber: quantity(transaction.block ?? 1),
        logs: transaction.logs ?? [],
      };
    case 'eth_getLogs':
      return options.sweptLogs ?? [];
    case 'eth_blockNumber':
      return quantity(NEWEST_BLOCK + finalityDepth(networkAt(url, options)));
    case 'eth_getBlockByNumber':
      return { number: quantity(NEWEST_BLOCK) };
    default:
      return '0x0';
  }
}

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const RENT_PER_BYTE = 2_575;

function tokenAccountWith(balance: bigint): object {
  const data = Buffer.alloc(165);
  data.writeBigUInt64LE(balance, 64);
  data.writeUInt8(1, 108);
  return { lamports: 2_039_280, owner: TOKEN_PROGRAM, executable: false, data: [data.toString('base64'), 'base64'] };
}

function solanaAnswer(call: RpcCall, { mode, balance = 0n, tokenAccount }: NetworkOptions): unknown {
  const { method, params } = call;
  switch (method) {
    case 'getGenesisHash':
      return SOL_DEVNET_GENESIS;
    case 'getAccountInfo': {
      if (params[0] === tokenAccount) return { value: tokenAccountWith(balance) };
      const elf = publishedSolanaElf();
      const accounts = solanaProgramAccounts({
        programId: contractOn(SOLANA_DEVNET).anchor,
        elf: mode === 'other-code' ? withLastByteChanged(elf) : elf,
      });
      const account = accounts.get(String(params[0]));
      if (account === undefined) return { value: null };
      const data = [Buffer.from(account.data).toString('base64'), 'base64'];
      return { value: { ...account, lamports: Number(account.lamports), data } };
    }
    case 'getTokenAccountBalance':
      return { value: { amount: String(balance), decimals: 6 } };
    case 'getMinimumBalanceForRentExemption':
      return (128 + Number(params[0])) * RENT_PER_BYTE;
    case 'sendTransaction':
      return '1'.repeat(64);
    case 'getSignaturesForAddress':
      return [];
    default:
      return answerPayer(call) ?? { value: Number(balance) };
  }
}

function suiAnswer(query: string, { mode, balance = 0n, isContractBusy = false }: NetworkOptions): unknown {
  const { anchor: registryId, packageId } = contractOn(SUI_TESTNET);
  if (packageId === undefined) throw new Error('The registry lists no package on Sui Testnet');
  const publish = suiPublish();
  return suiGraphqlData(query, {
    chainIdentifier: SUI_TESTNET_CHAIN_ID,
    registryId,
    packageId,
    publish: mode === 'other-code' ? withLastByteChanged(publish) : publish,
    isContractBusy,
    balance,
  });
}

function networkAnswer(request: Request, options: NetworkOptions): unknown {
  const url = request.url();
  const { hostname } = new URL(url);
  const body = request.postData() ?? '{}';
  if (hostname.includes('sui.io')) return { data: suiAnswer(body, options) };
  const call = JSON.parse(body) as RpcCall;
  const result = hostname.includes('solana') ? solanaAnswer(call, options) : evmAnswer(call, url, hostname, options);
  return { jsonrpc: '2.0', id: call.id, result };
}

const isLocal = ({ protocol, hostname }: URL): boolean => protocol === 'file:' || hostname === '127.0.0.1';

export async function mockNetworks(page: Page | BrowserContext, options: NetworkOptions = {}): Promise<MockedNetworks> {
  const zkpayRequests: string[] = [];
  const socket = Promise.withResolvers<WebSocketRoute>();

  await page.routeWebSocket('**/*', (opened) => {
    if (isZkpayHost(new URL(opened.url()).hostname)) zkpayRequests.push(opened.url());
    socket.resolve(opened);
  });
  await page.route(
    (url) => !isLocal(url),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (isZkpayHost(url.hostname)) {
        zkpayRequests.push(request.url());
        return route.abort('blockedbyclient');
      }
      if (url.origin === ZKPAY_API) {
        if (options.isZkpayDown === true) return route.abort('connectionrefused');
        return options.registered === undefined
          ? route.fulfill({ status: 404, json: { error: { code: 'not_found', message: 'No such payment' } } })
          : route.fulfill({ json: options.registered });
      }
      if (options.mode === 'silent' && request.url() !== options.ownSource?.url) {
        return route.fulfill({ status: 503, json: { error: 'down' } });
      }
      return route.fulfill({ json: networkAnswer(request, options) });
    },
  );

  return {
    zkpayRequests,
    announce: async (payment) => {
      (await socket.promise).send(JSON.stringify({ payment }));
    },
  };
}
