import type { Network } from '@zkpay/registry';
import type { Language } from './language.tsx';
import { coinName, type Coin } from './money.ts';
import type { VerifiedPayment } from './pipeline.ts';
import { PAY_ADAPTERS, PAY_REGISTRY, sharesContract } from './registry.ts';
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

type Sentence = (language: Language) => string;

export interface Verdict {
  readonly status: TxLookupStatus;
  readonly headline: Sentence;
  readonly explanation: readonly Sentence[];
  readonly paymentAddress?: string;
}

export interface TxLookupExpectedContext {
  readonly family: TxLookupFamily;
  readonly caip2: string;
  readonly networkName: string;
  readonly testnet: boolean;
  readonly depositAddress: string;
  readonly depositAta?: string;
  readonly expectedAssetContract?: string | undefined;
  readonly anchor?: string;
  readonly suiPackageId?: string;
  readonly coin: Coin;
}

export function expectedOf({ decoded, display, deposit, anchor, coin }: VerifiedPayment): TxLookupExpectedContext {
  const { depositAta } = deposit.extras;
  const { packageId } = anchor.constants;
  const adapter = decoded.familyName === undefined ? undefined : PAY_ADAPTERS.getByFamily(decoded.familyName);
  const formattedAnchor = adapter?.formatAddress(anchor.anchor, decoded.fields.networkRef);
  return {
    family: decoded.familyName as TxLookupFamily,
    caip2: display.caip2,
    networkName: display.networkName,
    testnet: display.testnet,
    depositAddress: deposit.address,
    ...(typeof depositAta === 'string' ? { depositAta } : {}),
    expectedAssetContract: display.contractAddress,
    ...(formattedAnchor !== undefined ? { anchor: formattedAnchor } : {}),
    ...(typeof packageId === 'string' ? { suiPackageId: packageId } : {}),
    coin,
  };
}

/** British English, because it has no comma before the last "and". */
function list(names: Iterable<string>, { locale }: Language, type: 'conjunction' | 'disjunction' = 'conjunction'): string {
  return new Intl.ListFormat(locale === 'en' ? 'en-GB' : locale, { type }).format(names);
}

function confirmed({ name }: Network, explanation: Sentence): Verdict {
  return { status: 'matched', headline: ({ text }) => text.lookup.confirmed(name), explanation: [explanation] };
}

function pending({ name }: Network, seen: Sentence): Verdict {
  return {
    status: 'pending',
    headline: ({ text }) => text.lookup.pending(name),
    explanation: [seen, ({ text }) => text.lookup.checkAgain],
  };
}

function failed({ name }: Network, isConfirmed: boolean): Verdict {
  const outcome: Sentence = ({ text }) => text.lookup.failedOutcome;
  const caution: Sentence = ({ text }) => text.lookup.failedCaution(name);
  return {
    status: 'failed',
    headline: ({ text }) => text.lookup.failed(name),
    explanation: isConfirmed ? [outcome] : [outcome, caution],
  };
}

function unreadable({ name }: Network): Verdict {
  return {
    status: 'not_seen',
    headline: ({ text }) => text.lookup.found(name),
    explanation: [({ text }) => text.lookup.foundOnly],
  };
}

/** Never says what a node calls a coin that the registry doesn't list, because a node can put any text there. */
function nameCoin(asset: Credit['asset'], { caip2, family }: Network, { text }: Language): string {
  const { assets } = PAY_REGISTRY.getSnapshot();
  const listed = assets.find(
    ({ network, contract }) => network === caip2 && normalizeAsset(family as TxLookupFamily, contract ?? undefined) === asset,
  );
  return listed?.symbol ?? text.lookup.unknownCoin;
}

function nameCoins(credits: readonly Credit[], network: Network, language: Language): string {
  return list(new Set(credits.map(({ asset }) => nameCoin(asset, network, language))), language);
}

function notSeen(network: Network, { depositAddress }: TxLookupExpectedContext): Verdict {
  const hidesTransfers = network.family === 'eip155' && !network.capabilities.eip7708Logs;
  const blindSpot: Sentence = (language) =>
    language.text.lookup.blindSpot(nameCoin(undefined, network, language));
  return {
    status: 'not_seen',
    headline: ({ text }) => text.lookup.notSeen,
    explanation: [
      ({ text }) => text.lookup.noCredit,
      ...(hidesTransfers ? [blindSpot] : []),
      ({ text }) => text.lookup.whereDidItGo,
    ],
    paymentAddress: depositAddress,
  };
}

function wrongNetwork(network: Network, arrived: readonly Credit[], expected: TxLookupExpectedContext): Verdict {
  const { name, caip2 } = network;
  const canMove = sharesContract(caip2, expected.caip2);
  return {
    status: 'wrong_network',
    headline: ({ text }) => text.lookup.wrongNetwork(name, expected.networkName),
    explanation: [
      (language) => language.text.lookup.wrongNetworkFound(nameCoins(arrived, network, language), name),
      ({ text }) => (canMove ? text.lookup.sellerCanMove(name) : text.lookup.nobodyMayMove),
    ],
  };
}

function wrongAsset(network: Network, arrived: readonly Credit[], { coin }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_asset',
    headline: ({ text }) => text.lookup.wrongAsset,
    explanation: [
      (language) =>
        language.text.lookup.wrongAssetFound(nameCoins(arrived, network, language), network.name, coinName(coin, language)),
    ],
  };
}

function wrongTokenAccount({ coin }: TxLookupExpectedContext): Verdict {
  return {
    status: 'wrong_account',
    headline: ({ text }) => text.lookup.wrongAccount,
    explanation: [(language) => language.text.lookup.wrongAccountFound(coinName(coin, language))],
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
  const { name } = network;
  if (facts.outcome === 'failed') return failed(network, isConfirmed);
  if (facts.outcome === 'unknown' && isConfirmed) return unreadable(network);
  if (facts.outcome === 'unknown' || expected === undefined) {
    return isConfirmed
      ? confirmed(network, ({ text }) => text.lookup.confirmedAny)
      : pending(network, ({ text }) => text.lookup.pendingAny);
  }

  const problem = problemWith(facts.credits, network, expected);
  if (problem !== undefined) {
    const caution: Sentence = ({ text }) => text.lookup.unconfirmed(name);
    return isConfirmed ? problem : { ...problem, explanation: [...problem.explanation, caution] };
  }
  const { coin } = expected;
  return isConfirmed
    ? confirmed(network, (language) => language.text.lookup.confirmedCoin(coinName(coin, language), name))
    : pending(network, (language) => language.text.lookup.pendingCoin(coinName(coin, language), name));
}

/** Says only what the nodes show, because a wrong guess about lost money is worse than a link to the block explorer. */
export function judge(facts: TxFacts, network: Network, expected?: TxLookupExpectedContext): Verdict {
  const verdict = judgeFacts(facts, network, expected);
  if (expected === undefined || network.caip2 === expected.caip2 || verdict.status === 'wrong_network') return verdict;
  const mismatch: Sentence = ({ text }) => text.lookup.otherNetwork(network.name, expected.networkName);
  return { ...verdict, explanation: [mismatch, ...verdict.explanation] };
}

export interface FruitlessSearch {
  readonly unaware: readonly string[];
  readonly silent: readonly string[];
}

export function judgeFruitlessSearch({ unaware, silent }: FruitlessSearch, expected?: TxLookupExpectedContext): Verdict {
  if (expected !== undefined && silent.includes(expected.networkName)) {
    return {
      status: 'rpc_error',
      headline: ({ text }) => text.lookup.networkSilent(expected.networkName),
      explanation: [({ text }) => text.lookup.networkSilentNext],
    };
  }
  if (unaware.length === 0) {
    return {
      status: 'rpc_error',
      headline: ({ text }) => text.lookup.allSilent,
      explanation: [({ text }) => text.lookup.allSilentNext],
    };
  }
  const missing: Sentence = (language) => {
    const { lookup } = language.text;
    const networks = list(unaware, language, 'disjunction');
    return silent.length === 0 ? lookup.notFoundOn(networks) : lookup.notFoundSilent(networks, list(silent, language));
  };
  return {
    status: silent.length === 0 ? 'not_found' : 'search_incomplete',
    headline: ({ text }) => text.lookup.notFound,
    explanation: [missing, ({ text }) => text.lookup.notFoundNext],
  };
}

export const UNRECOGNISED_HASH: Verdict = {
  status: 'invalid_hash',
  headline: ({ text }) => text.lookup.notAHash,
  explanation: [({ text }) => text.lookup.notAHashNext],
};

export function hashOfAnotherFamily(family: TxLookupFamily, { networkName }: TxLookupExpectedContext): Verdict {
  return {
    status: 'invalid_hash',
    headline: ({ text }) => text.lookup.notOn(networkName),
    explanation: [({ text }) => text.lookup.looksLike[family], ({ text }) => text.lookup.otherFamily],
  };
}
