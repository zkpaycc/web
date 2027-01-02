import { SUI_NATIVE_COIN_TYPE, createSuiGraphqlReader } from '@zkpay/chains/sui';
import type { ClientWithCoreApi, CoreClient } from '@mysten/sui/client';
import { NotSentError, messageOf } from '../errors.ts';
import { nodesOf, type RpcNodeList, type RpcNodes } from '../rpc-nodes.ts';

export function suiNodesOf(chain: string, { rpcUrl, ...nodes }: Partial<RpcNodes>): RpcNodeList {
  if (rpcUrl === undefined) throw new NotSentError('no-node', `There is no public node for ${chain}`);
  return nodesOf({ rpcUrl, ...nodes });
}

type CoreCoin = Awaited<ReturnType<CoreClient['listCoins']>>['objects'][number];

/** The Sui SDK's own client would add 50 kB to the page, and picking coins needs only these two facts. */
export function coinClient(nodes: RpcNodeList): ClientWithCoreApi {
  const reader = createSuiGraphqlReader(
    nodes.map(({ rpcUrl }) => rpcUrl),
    { fetch: nodes[0].fetchFn },
  );
  const coinPages = new Map<string, readonly CoreCoin[]>();
  const core: Pick<CoreClient, 'getBalance' | 'listCoins'> = {
    getBalance: async ({ owner, coinType = SUI_NATIVE_COIN_TYPE }) => {
      try {
        const { totalBalance, coinObjectsBalance, addressBalance } = await reader.getBalance(
          owner,
          coinType,
        );
        return {
          balance: {
            coinType,
            balance: String(totalBalance),
            coinBalance: String(coinObjectsBalance),
            addressBalance: String(addressBalance),
          },
        };
      } catch (error: unknown) {
        throw new NotSentError('no-node', messageOf(error), { cause: error });
      }
    },
    listCoins: async ({ owner, coinType = SUI_NATIVE_COIN_TYPE, cursor = null }) => {
      const key = `${owner}|${coinType}`;
      let coins = cursor === null ? undefined : coinPages.get(key);
      if (coins === undefined) {
        const type = `0x2::coin::Coin<${coinType}>`;
        try {
          const loaded = await reader.listCoins(owner, coinType);
          coins = loaded.map(({ coinObjectId, version, digest, balance }) => ({
            objectId: coinObjectId,
            version,
            digest,
            balance: String(balance),
            type,
            owner: { $kind: 'AddressOwner' as const, AddressOwner: owner },
          }));
          coinPages.set(key, coins);
        } catch (error: unknown) {
          throw new NotSentError('no-node', messageOf(error), { cause: error });
        }
      }
      const start = cursor === null ? 0 : Number(cursor);
      const next = start + 1;
      const hasNextPage = next < coins.length;
      if (!hasNextPage) coinPages.delete(key);
      return {
        objects: coins.slice(start, next),
        hasNextPage,
        cursor: hasNextPage ? String(next) : null,
      };
    },
  };
  return { core } as unknown as ClientWithCoreApi;
}
