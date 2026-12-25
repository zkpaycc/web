import type { Network } from '@zkpay/registry';
import { PAY_REGISTRY } from './rpc.ts';
import { normalizeAddress, normalizeAsset, type Credit, type TxFacts, type TxLookupFamily } from './tx-readers.ts';

export type TxLookupStatus =
  | 'matched'
  | 'pending'
  | 'failed'
  | 'wrong_network'
  | 'wrong_asset'
  | 'wrong_account'
  | 'not_seen'
  | 'not_found'
  | 'search_incomplete'
  | 'rpc_error'
  | 'invalid_hash';

export interface Verdict {
  readonly status: TxLookupStatus;
  readonly headline: string;
  readonly explanation: string;
}

export interface TxLookupExpectedContext {
  readonly family: TxLookupFamily;
  readonly caip2: string;
  readonly networkName: string;
  readonly testnet: boolean;
  readonly depositAddress: string;
  /** The one token account of the payment address that zkpay counts on Solana. */
  readonly depositAta?: string;
  /** Undefined for the native coin of the network. */
  readonly expectedAssetContract?: string;
  readonly expectedSymbol: string;
}

const LOOKS_LIKE: Readonly<Record<TxLookupFamily, string>> = {
  eip155: 'a transaction on an EVM network, such as Ethereum, or a Sui address',
  solana: 'a Solana transaction',
  sui: 'a Sui transaction or a Solana address',
};

function list(names: Iterable<string>, type: 'conjunction' | 'disjunction' = 'conjunction'): string {
  return new Intl.ListFormat('en-GB', { type }).format(names);
}

function confirmed({ name }: Network, explanation: string): Verdict {
  return { status: 'matched', headline: `Confirmed on ${name}`, explanation };
}

function pending({ name }: Network, seen: string): Verdict {
  return { status: 'pending', headline: `Pending on ${name}`, explanation: `${seen} Check again in a few minutes.` };
}

function failed({ name }: Network, isConfirmed: boolean): Verdict {
  const outcome = 'This transaction failed, so it moved no money, apart from the network fee.';
  const caution = `${name} hasn't confirmed that yet, so check again in a few minutes before you pay again.`;
  return { status: 'failed', headline: `Failed on ${name}`, explanation: isConfirmed ? outcome : `${outcome} ${caution}` };
}

function unreadable({ name }: Network): Verdict {
  return {
    status: 'not_seen',
    headline: `Found on ${name}`,
    explanation: "The network sources we asked don't show what this transaction did, so check it in the block explorer.",
  };
}

/** Never says what a node calls a coin that the registry doesn't list, because a node can put any text there. */
function coinName(asset: Credit['asset'], { caip2, family }: Network): string {
  const { assets } = PAY_REGISTRY.getSnapshot();
  const listed = assets.find(
    ({ network, contract }) => network === caip2 && normalizeAsset(family as TxLookupFamily, contract ?? undefined) === asset,
  );
  return listed?.symbol ?? "a coin we don't know";
}

function coinNames(credits: readonly Credit[], network: Network): string {
  return list(new Set(credits.map(({ asset }) => coinName(asset, network))));
}

function notSeen(network: Network, { depositAddress }: TxLookupExpectedContext): Verdict {
  const seen = `We see no money in it going to the payment address ${depositAddress}.`;
  const blindSpot = `${coinName(undefined, network)} sent through a contract, as a Safe and some exchanges do it, doesn't show here.`;
  const advice = "Open it in the block explorer to see where the money went. If it went to another address, zkpay can't move it.";
  const hidesTransfers = network.family === 'eip155' && !network.capabilities.eip7708Logs;
  return {
    status: 'not_seen',
    headline: "We don't see your payment in this transaction",
    explanation: hidesTransfers ? `${seen} ${blindSpot} ${advice}` : `${seen} ${advice}`,
  };
}

function contractOn(network: string): string | undefined {
  const { schemeDeployments } = PAY_REGISTRY.getSnapshot();
  return schemeDeployments.find(({ caip2, status }) => caip2 === network && status !== 'planned')?.anchor;
}

function canBeForwardedOn({ caip2 }: Network, payment: TxLookupExpectedContext): boolean {
  const contract = contractOn(caip2);
  return contract !== undefined && contract === contractOn(payment.caip2);
}

function wrongNetwork(network: Network, arrived: readonly Credit[], expected: TxLookupExpectedContext): Verdict {
  const { name } = network;
  const next = canBeForwardedOn(network, expected)
    ? `There it can only go to the recipient's address, and zkpay doesn't send it on. Contact the seller: they can send it on themselves if they control that address on ${name}.`
    : "zkpay can't move it there, and the recipient may not be able to either. Contact the seller.";
  return {
    status: 'wrong_network',
    headline: `Sent on ${name} instead of ${expected.networkName}`,
    explanation: `We found ${coinNames(arrived, network)} at the payment address on ${name}. ${next}`,
  };
}

function wrongAsset(network: Network, arrived: readonly Credit[], { expectedSymbol }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_asset',
    headline: 'Different asset received',
    explanation: `We found ${coinNames(arrived, network)} at the payment address on ${network.name}, but this payment asks for ${expectedSymbol}. It can only go to the recipient, who decides how to credit it. Contact the seller.`,
  };
}

function wrongTokenAccount({ expectedSymbol }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_account',
    headline: 'Sent to another token account',
    explanation: `This ${expectedSymbol} is in another token account of the payment address, and zkpay only counts the main one. It can only go to the recipient. Contact the seller, who can collect it.`,
  };
}

function problemWith(credits: readonly Credit[], network: Network, expected: TxLookupExpectedContext): Verdict | undefined {
  const { family, caip2, depositAddress, depositAta, expectedAssetContract } = expected;
  const deposit = normalizeAddress(family, depositAddress);
  const arrived = credits.filter(({ to }) => to === deposit);
  if (arrived.length === 0) return notSeen(network, expected);
  if (network.caip2 !== caip2) return wrongNetwork(network, arrived, expected);
  const asset = normalizeAsset(family, expectedAssetContract);
  const payments = arrived.filter((credit) => credit.asset === asset);
  if (payments.length === 0) return wrongAsset(network, arrived, expected);
  const isCounted = depositAta === undefined || payments.some(({ tokenAccount }) => tokenAccount === depositAta);
  return isCounted ? undefined : wrongTokenAccount(expected);
}

function judgeFacts(facts: TxFacts, network: Network, expected: TxLookupExpectedContext | undefined): Verdict {
  const { isConfirmed } = facts;
  if (facts.outcome === 'failed') return failed(network, isConfirmed);
  if (facts.outcome === 'unknown') return isConfirmed ? unreadable(network) : pending(network, 'We see no confirmation yet.');
  if (expected === undefined) {
    return isConfirmed
      ? confirmed(network, 'Open it in the block explorer to see what it did.')
      : pending(network, 'We see no confirmation yet.');
  }

  const problem = problemWith(facts.credits, network, expected);
  if (problem !== undefined) {
    const caution = isConfirmed ? '' : ` ${network.name} hasn't confirmed this transaction yet.`;
    return { ...problem, explanation: `${problem.explanation}${caution}` };
  }
  const { expectedSymbol } = expected;
  return isConfirmed
    ? confirmed(network, `Your ${expectedSymbol} reached the payment address on ${network.name}. It can only go to the recipient.`)
    : pending(network, `We see your ${expectedSymbol} going to the payment address on ${network.name}, but no confirmation yet.`);
}

/** Says only what the nodes show, because a wrong guess about lost money is worse than a link to the block explorer. */
export function judge(facts: TxFacts, network: Network, expected?: TxLookupExpectedContext): Verdict {
  const verdict = judgeFacts(facts, network, expected);
  if (expected === undefined || network.caip2 === expected.caip2 || verdict.status === 'wrong_network') return verdict;
  const mismatch = `This transaction is on ${network.name}, but the payment is on ${expected.networkName}.`;
  return { ...verdict, explanation: `${mismatch} ${verdict.explanation}` };
}

export interface FruitlessSearch {
  readonly unaware: readonly string[];
  readonly silent: readonly string[];
}

export function judgeFruitlessSearch({ unaware, silent }: FruitlessSearch, expected?: TxLookupExpectedContext): Verdict {
  if (expected !== undefined && silent.includes(expected.networkName)) {
    return {
      status: 'rpc_error',
      headline: `Can't reach ${expected.networkName} right now`,
      explanation: "We can't tell whether it knows this transaction. Try again in a moment, or choose another network source.",
    };
  }
  if (unaware.length === 0) {
    return {
      status: 'rpc_error',
      headline: "Can't reach the networks right now",
      explanation: 'None of them answered. Check your connection and try again in a moment.',
    };
  }
  const missing = silent.length === 0 ? '' : `, and ${list(silent)} didn't answer`;
  const sources = "An old one may only be in a block explorer, because our network sources don't keep them all.";
  return {
    status: silent.length === 0 ? 'not_found' : 'search_incomplete',
    headline: 'Transaction not found',
    explanation: `We can't find this transaction on ${list(unaware, 'disjunction')}${missing}. If your wallet or exchange hasn't sent it yet, wait a few minutes and check again. ${sources}`,
  };
}

export const UNRECOGNISED_HASH: Verdict = {
  status: 'invalid_hash',
  headline: 'Not a recognised transaction hash',
  explanation: 'Paste a valid EVM (0x + 64 hex), Solana (base58 signature), or Sui (base58 digest) transaction hash.',
};

export function hashOfAnotherFamily(family: TxLookupFamily, { networkName }: TxLookupExpectedContext): Verdict {
  return {
    status: 'invalid_hash',
    headline: `Not a transaction on ${networkName}`,
    explanation: `It looks like ${LOOKS_LIKE[family]}. If you sent money on another kind of network, zkpay can't find or move it.`,
  };
}
