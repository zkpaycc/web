import { markedGroup } from '@zkpay/core';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink } from '@zkpay/ui/components/link';
import { transactionUrl } from '../registry.ts';

export function shorten(hashOrAddress: string): string {
  return hashOrAddress.length > 14 ? `${hashOrAddress.slice(0, 6)}...${hashOrAddress.slice(-4)}` : hashOrAddress;
}

/** Keeps the marked group, because a lookalike address copies the ends of a real one. */
export function shortenAddress(address: string): string {
  const { groups, index } = markedGroup(address);
  return index < 0 ? address : [groups[0], groups[index], groups.at(-1)].join('...');
}

interface TransactionLinkProps {
  readonly caip2: string;
  readonly hash: string;
}

export function TransactionLink({ caip2, hash }: TransactionLinkProps) {
  const url = transactionUrl(caip2, hash);
  const shortHash = <CopyValue>{shorten(hash)}</CopyValue>;
  if (url === undefined) return shortHash;
  return (
    <ExternalLink standalone href={url}>
      {shortHash}
    </ExternalLink>
  );
}
