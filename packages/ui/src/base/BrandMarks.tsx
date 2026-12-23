import type { ReactElement } from 'react';

export function ZkpayLogo({ className }: { readonly className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={['zk-brand-svg', className ?? ''].filter(Boolean).join(' ')}
    >
      <rect width="28" height="28" rx="8" fill="var(--zk-accent)" />
      <path
        d="M8.5 9.5h11l-8.5 9h8.5"
        stroke="var(--zk-on-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="9.5" r="1.4" fill="var(--zk-on-accent)" />
    </svg>
  );
}

type ChainKind = 'ethereum' | 'base' | 'bsc' | 'solana' | 'sui' | 'generic';

function detectChainKind(networkName: string): ChainKind {
  const lower = networkName.toLowerCase();
  if (lower.includes('base') || lower.startsWith('eip155:8453')) return 'base';
  if (lower.includes('bnb') || lower.includes('bsc') || lower === 'eip155:56' || lower === 'eip155:97') {
    return 'bsc';
  }
  if (lower.includes('solana') || lower.startsWith('solana:')) return 'solana';
  if (lower.includes('sui') || lower.startsWith('sui:')) return 'sui';
  if (
    lower.includes('ethereum') ||
    lower.includes('sepolia') ||
    lower === 'eip155:1' ||
    lower === 'eip155:11155111'
  ) {
    return 'ethereum';
  }
  return 'generic';
}

export function ChainMark({
  networkName,
  className,
}: {
  readonly networkName: string;
  readonly className?: string | undefined;
}): ReactElement {
  const kind = detectChainKind(networkName);
  const cls = ['zk-mark-svg', `zk-mark--${kind}`, className ?? ''].filter(Boolean).join(' ');

  if (kind === 'ethereum') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#627eea" />
        <path d="M12 4.5L7.5 12.1L12 14.7L16.5 12.1L12 4.5Z" fill="#ffffff" fillOpacity="0.92" />
        <path d="M12 15.8L7.5 13.2L12 19.5L16.5 13.2L12 15.8Z" fill="#ffffff" fillOpacity="0.72" />
      </svg>
    );
  }
  if (kind === 'base') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#0052ff" />
        <path
          d="M12 6.5a5.5 5.5 0 1 1-5.4 4.5h5.9v2h-5.9A5.5 5.5 0 0 0 12 17.5a5.5 5.5 0 0 0 0-11Z"
          fill="#ffffff"
        />
      </svg>
    );
  }
  if (kind === 'bsc') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#f3ba2f" />
        <path
          d="M12 6.5l2.2 2.2-1.2 1.2-1-1-1 1-1.2-1.2L12 6.5zm4.3 4.3l1.2 1.2-1.2 1.2-1.2-1.2 1.2-1.2zm-8.6 0l1.2 1.2-1.2 1.2-1.2-1.2 1.2-1.2zM12 10.2l1.8 1.8-1.8 1.8-1.8-1.8 1.8-1.8zm0 7.3l-2.2-2.2 1.2-1.2 1 1 1-1 1.2 1.2L12 17.5z"
          fill="#111111"
        />
      </svg>
    );
  }
  if (kind === 'solana') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#141418" />
        <path d="M7.2 8.7h8.2l1.4-1.7H8.6L7.2 8.7z" fill="#14f195" />
        <path d="M8.6 12.8h8.2l-1.4-1.7H7.2l1.4 1.7z" fill="#63d3d4" />
        <path d="M7.2 17h8.2l1.4-1.7H8.6L7.2 17z" fill="#9945ff" />
      </svg>
    );
  }
  if (kind === 'sui') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#4da2ff" />
        <path
          d="M12 5.4c2.7 3.4 4.7 6 4.7 8.4a4.7 4.7 0 1 1-9.4 0c0-2.4 2-5 4.7-8.4zm0 3.2c-1.5 2-2.6 3.7-2.6 5.1a2.6 2.6 0 0 0 5.2 0c0-1.4-1.1-3.1-2.6-5.1z"
          fill="#ffffff"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
      <circle cx="12" cy="12" r="10.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="4" fill="currentColor" />
    </svg>
  );
}

export function AssetMark({
  symbol,
  className,
}: {
  readonly symbol?: string | undefined;
  readonly className?: string | undefined;
}): ReactElement {
  const upper = (symbol ?? '').toUpperCase();
  const cls = ['zk-mark-svg', className ?? ''].filter(Boolean).join(' ');

  if (upper === 'USDC') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#2775ca" />
        <path
          d="M12 6.8v10.4M14.3 9.7c-.2-1-1.1-1.6-2.3-1.6-1.3 0-2.2.7-2.2 1.7 0 1 .7 1.4 2.2 1.8 1.6.4 2.5.9 2.5 2.1 0 1.2-1 2-2.5 2-1.4 0-2.3-.7-2.5-1.8"
          stroke="#ffffff"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (upper === 'USDT') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
        <circle cx="12" cy="12" r="11" fill="#26a17b" />
        <path
          d="M7.5 8h9M12 8v8.8M8.3 12c0 .9 1.7 1.5 3.7 1.5s3.7-.6 3.7-1.5"
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (upper === 'ETH') return <ChainMark networkName="ethereum" className={className} />;
  if (upper === 'BNB' || upper === 'TBNB') return <ChainMark networkName="bsc" className={className} />;
  if (upper === 'SOL') return <ChainMark networkName="solana" className={className} />;
  if (upper === 'SUI') return <ChainMark networkName="sui" className={className} />;

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cls}>
      <circle cx="12" cy="12" r="10.5" fill="var(--zk-surface-raised)" stroke="var(--zk-border-strong)" strokeWidth="1.4" />
      <path d="M9 12h6M12 9v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
