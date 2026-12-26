import type { AnchorCheck, Deposit, Eip155Reader, VerifiedAnchor } from '@zkpay/core';
import { bytesToHex, decodeFunctionResult, encodeFunctionData, hexToBytes, type Address } from 'viem';
import { firstAnswer, type NetworkSource } from './network-sources.ts';
import { createStore, type Store } from './store.ts';
import type { PaymentTerms } from './terms.ts';
import { answerInTime } from './timer.ts';

const DEPOSIT_ADDRESS_VIEW = {
  abi: [
    {
      type: 'function',
      name: 'depositAddress',
      stateMutability: 'view',
      inputs: [
        { name: 'destination', type: 'address' },
        { name: 'digest', type: 'bytes32' },
      ],
      outputs: [{ name: '', type: 'address' }],
    },
  ],
  functionName: 'depositAddress',
} as const;

interface Pending {
  readonly kind: 'pending';
}

interface Silent {
  readonly kind: 'silent';
}

export type NetworkOpinion =
  | Pending
  | Silent
  | { readonly kind: 'agrees' }
  | { readonly kind: 'disagrees'; readonly hosts: readonly string[] }
  | { readonly kind: 'not_deployed' };

interface DerivedAddress {
  readonly kind: 'derived';
  readonly anchor: VerifiedAnchor;
  readonly deposit: Deposit;
  readonly network: NetworkOpinion;
}

/** Without a source that knows the contract to be the real one, this page computes no address. */
export type AddressEvidence = Pending | Silent | { readonly kind: 'refused'; readonly reason: string } | DerivedAddress;

const PENDING: Pending = { kind: 'pending' };
const SILENT: Silent = { kind: 'silent' };

/** Solana and Sui have no contract that could be asked for an address. */
export function canLookUpAddress({ family }: PaymentTerms): boolean {
  return family === 'eip155';
}

export function isSameAddress(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

export function createAddressEvidence(terms: PaymentTerms, sources: readonly NetworkSource[]): Store<AddressEvidence> {
  return createStore<AddressEvidence>(PENDING, ({ set, fail }) => {
    const left = new AbortController();
    gather(terms, sources, left.signal, set).catch(fail);
    return () => {
      left.abort();
    };
  });
}

async function gather(
  terms: PaymentTerms,
  sources: readonly NetworkSource[],
  left: AbortSignal,
  report: (evidence: AddressEvidence) => void,
): Promise<void> {
  const reading = findAnchor(terms, sources);
  const address = reading.then((anchor) => anchor && deriveAddress(terms, anchor.answer));
  await answerInTime(address, left, (evidence) => {
    report(evidence ?? SILENT);
  });

  const derived = await address;
  if (left.aborted || derived?.kind !== 'derived') return;
  const opinion = canLookUpAddress(terms)
    ? askFactory(terms, sources, derived)
    : askSecondSource(terms, sources, derived, (await reading)?.source);
  await answerInTime(opinion, left, (network) => {
    report({ ...derived, network: network ?? SILENT });
  });
}

type KnownAnchor = Exclude<AnchorCheck, { readonly status: 'unchecked' }>;

interface AnchorReading {
  readonly answer: KnownAnchor;
  readonly source?: NetworkSource;
}

async function findAnchor(terms: PaymentTerms, sources: readonly NetworkSource[]): Promise<AnchorReading | undefined> {
  const { adapter, decoded } = terms;
  const answer = await adapter.checkAnchor(decoded);
  return answer.status === 'unchecked' ? firstAnswer(sources, (source) => readAnchor(terms, source)) : { answer };
}

async function readAnchor({ adapter, decoded }: PaymentTerms, { reader }: NetworkSource): Promise<KnownAnchor> {
  const check = await adapter.checkAnchor(decoded, { reader });
  if (check.status === 'unchecked') throw new Error(`The contract could not be read: ${check.reason}`);
  return check;
}

async function deriveAddress({ adapter, decoded }: PaymentTerms, check: KnownAnchor): Promise<AddressEvidence> {
  if (check.status === 'unsupported') return { kind: 'refused', reason: check.reason };
  const { anchor } = check;
  return { kind: 'derived', anchor, deposit: await adapter.deriveDeposit(decoded, anchor), network: PENDING };
}

/** What else the page reads comes from the first source, so another one leads here. */
async function askFactory(
  { adapter, decoded, destination, digestHex }: PaymentTerms,
  sources: readonly NetworkSource[],
  { anchor, deposit }: DerivedAddress,
): Promise<NetworkOpinion> {
  const factory = adapter.formatAddress(anchor.anchor, decoded.fields.networkRef);
  const [first, second, ...others] = sources;
  const witnesses = [second, first, ...others].filter((source) => source !== undefined);
  const reading = await firstAnswer(witnesses, ({ reader }) =>
    readDepositAddress(reader as Eip155Reader, factory, destination, digestHex),
  );
  if (reading === undefined) return SILENT;
  if (reading.answer === 'not_deployed') return { kind: 'not_deployed' };
  return isSameAddress(reading.answer, deposit.raw) ? { kind: 'agrees' } : { kind: 'disagrees', hosts: [reading.source.host] };
}

async function readDepositAddress(
  reader: Eip155Reader,
  factory: string,
  destination: string,
  digestHex: string,
): Promise<Uint8Array | 'not_deployed'> {
  const code = await reader.getCode(factory);
  if (code.length === 0) return 'not_deployed';
  const call = encodeFunctionData({ ...DEPOSIT_ADDRESS_VIEW, args: [destination as Address, `0x${digestHex}`] });
  const answer = await reader.call({ to: factory, data: hexToBytes(call) });
  return hexToBytes(decodeFunctionResult({ ...DEPOSIT_ADDRESS_VIEW, data: bytesToHex(answer) }));
}

async function askSecondSource(
  terms: PaymentTerms,
  sources: readonly NetworkSource[],
  { deposit }: DerivedAddress,
  first: NetworkSource | undefined,
): Promise<NetworkOpinion> {
  const index = first === undefined ? -1 : sources.indexOf(first);
  if (first === undefined || index === -1) return SILENT;
  const reading = await firstAnswer([...sources.slice(index + 1), ...sources.slice(0, index)], (source) => readAnchor(terms, source));
  if (reading === undefined) return SILENT;
  const seen = await deriveAddress(terms, reading.answer);
  const agrees = seen.kind === 'derived' && isSameAddress(seen.deposit.raw, deposit.raw);
  return agrees ? { kind: 'agrees' } : { kind: 'disagrees', hosts: [first.host, reading.source.host] };
}
