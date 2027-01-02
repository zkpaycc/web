import { vi, type Mock } from 'vitest';
import { keyOf } from './bytes.ts';

interface Question {
  readonly url: string;
  readonly query: string;
  readonly variables: Readonly<Record<string, string | null>>;
}

export interface SuiTestNode {
  readonly fetchFn: Mock<typeof fetch>;
  readonly questions: readonly Question[];
}

export function suiTestNodes(answer: (question: Question) => unknown): SuiTestNode {
  const questions: Question[] = [];
  const fetchFn = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const question = { url, ...(JSON.parse(init?.body as string) as Omit<Question, 'url'>) };
    questions.push(question);
    return new Promise((resolve) => {
      const said = answer(question);
      resolve(said instanceof Response ? said : Response.json(said));
    });
  });
  return { fetchFn, questions };
}

const COINS_PER_PAGE = 2;
const LARGEST_PAGE = 50;

function encodeCoinBcs(idHex: string, balance: bigint): string {
  const clean = idHex.replace(/^0x/, '');
  const bytes = new Uint8Array(40);
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  new DataView(bytes.buffer).setBigUint64(32, balance, true);
  return Buffer.from(bytes).toString('base64');
}

export function payerHolds(coins: readonly bigint[], addressBalance = 0n, partyCoins: readonly bigint[] = []) {
  const coinBalance =
    coins.reduce((sum, balance) => sum + balance, 0n) +
    partyCoins.reduce((sum, balance) => sum + balance, 0n);
  const normalNodes = coins.map((balance, index) => ({
    address: coinId(index),
    version: 7,
    digest: keyOf(index + 1),
    owner: { __typename: 'AddressOwner' },
    contents: { bcs: encodeCoinBcs(coinId(index), balance) },
  }));
  const partyNodes = partyCoins.map((balance, offset) => {
    const index = coins.length + offset;
    return {
      address: coinId(index),
      version: 7,
      digest: keyOf(index + 1),
      owner: { __typename: 'ConsensusAddressOwner' },
      contents: { bcs: encodeCoinBcs(coinId(index), balance) },
    };
  });
  const nodes = [...partyNodes, ...normalNodes];
  return ({ query, variables }: Question): object => {
    const pageSize = /first: (\d+)/.exec(query)?.[1];
    if (pageSize === undefined) {
      const totalBalance = String(coinBalance + addressBalance);
      const balance = {
        totalBalance,
        coinBalance: String(coinBalance),
        addressBalance: String(addressBalance),
      };
      return { data: { address: { balance } } };
    }
    if (Number(pageSize) > LARGEST_PAGE)
      return { errors: [{ message: `Page size of ${pageSize} is too large` }] };
    const start = Number(variables['cursor'] ?? 0);
    const end = start + COINS_PER_PAGE;
    const pageInfo = { hasNextPage: end < nodes.length, endCursor: String(end) };
    return { data: { address: { objects: { pageInfo, nodes: nodes.slice(start, end) } } } };
  };
}

export function coinId(index: number): string {
  return `0x${String(index + 1).padStart(64, '0')}`;
}
