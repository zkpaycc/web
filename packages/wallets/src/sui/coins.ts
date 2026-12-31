import type { ClientWithCoreApi, CoreClient } from '@mysten/sui/client';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { NotSentError, messageOf } from '../errors.ts';
import { nodesOf, postJson, type RpcNode, type RpcNodeList, type RpcNodes } from '../rpc-nodes.ts';

const BALANCE_QUERY = `query ($owner: SuiAddress!, $coinType: String!) {
  address(address: $owner) {
    balance(coinType: $coinType) { totalBalance coinBalance addressBalance }
  }
}`;

const COINS_QUERY = `query ($owner: SuiAddress!, $type: String!, $cursor: String) {
  address(address: $owner) {
    objects(filter: { type: $type }, first: 50, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes { address version digest owner { __typename } contents { json } }
    }
  }
}`;

interface BalanceAnswer {
  readonly address: {
    readonly balance: {
      readonly totalBalance: string;
      readonly coinBalance: string;
      readonly addressBalance: string;
    };
  };
}

interface CoinsAnswer {
  readonly address: {
    readonly objects: {
      readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
      readonly nodes: readonly {
        readonly address: string;
        readonly version: number;
        readonly digest: string;
        readonly owner?: { readonly __typename?: string | null } | null;
        readonly contents: { readonly json: { readonly balance: string } };
      }[];
    };
  };
}

export function suiNodesOf(chain: string, { rpcUrl, ...nodes }: Partial<RpcNodes>): RpcNodeList {
  if (rpcUrl !== undefined) return nodesOf({ rpcUrl, ...nodes });
  const [publicUrl, ...fallbackRpcUrls] = getPublicRpcs(chain).filter((url) => url.endsWith('/graphql'));
  if (publicUrl === undefined) throw new NotSentError('no-node', `There is no public node for ${chain}`);
  return nodesOf({ ...nodes, rpcUrl: publicUrl, fallbackRpcUrls });
}

/** The Sui SDK's own client would add 50 kB to the page, and picking coins needs only these two facts. */
export function coinClient(nodes: RpcNodeList): ClientWithCoreApi {
  const core: Pick<CoreClient, 'getBalance' | 'listCoins'> = {
    getBalance: async ({ owner, coinType = '0x2::sui::SUI' }) => {
      const { address } = await ask<BalanceAnswer>(nodes, BALANCE_QUERY, { owner, coinType });
      const { totalBalance: balance, coinBalance, addressBalance } = address.balance;
      return { balance: { coinType, balance, coinBalance, addressBalance } };
    },
    listCoins: async ({ owner, coinType = '0x2::sui::SUI', cursor = null }) => {
      const type = `0x2::coin::Coin<${coinType}>`;
      const { address } = await ask<CoinsAnswer>(nodes, COINS_QUERY, { owner, type, cursor });
      const { pageInfo, nodes: coins } = address.objects;
      const objects = coins
        .filter(({ owner: coinOwner }) => coinOwner?.__typename === 'AddressOwner')
        .map(({ address: objectId, version, digest, contents }) => ({
          objectId,
          version: String(version),
          digest,
          balance: contents.json.balance,
          type,
          owner: { $kind: 'AddressOwner' as const, AddressOwner: owner },
        }));
      return { objects, hasNextPage: pageInfo.hasNextPage, cursor: pageInfo.endCursor };
    },
  };
  return { core } as unknown as ClientWithCoreApi;
}

interface GraphqlAnswer<Data> {
  readonly data?: Data | null;
  readonly errors?: readonly { readonly message: string }[];
}

async function ask<Data>([node, ...others]: RpcNodeList, query: string, variables: object): Promise<Data> {
  try {
    return await askNode<Data>(node, query, variables);
  } catch (error: unknown) {
    const [next, ...rest] = others;
    if (next === undefined) throw new NotSentError('no-node', messageOf(error), { cause: error });
    return ask([next, ...rest], query, variables);
  }
}

async function askNode<Data>(node: RpcNode, query: string, variables: object): Promise<Data> {
  const response = await postJson(node, { query, variables });
  if (!response.ok) throw new Error(`Sui GraphQL HTTP ${String(response.status)}`);
  const { data, errors = [] } = (await response.json()) as GraphqlAnswer<Data>;
  const [problem] = errors;
  if (problem !== undefined) throw new Error(`Sui GraphQL: ${problem.message}`);
  if (data === undefined || data === null) throw new Error('Sui GraphQL response missing data');
  return data;
}
