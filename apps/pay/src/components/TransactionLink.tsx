import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink } from '@zkpay/ui/components/link';
import { transactionUrl } from '../registry.ts';

export function shorten(hashOrAddress: string): string {
  return hashOrAddress.length > 14 ? `${hashOrAddress.slice(0, 6)}...${hashOrAddress.slice(-4)}` : hashOrAddress;
}

export function shortenAddress(address: string): string {
  if (address.startsWith('0x') && address.length > 14) {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }
  return address.length > 14 ? `${address.slice(0, 5)}...${address.slice(-5)}` : address;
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
