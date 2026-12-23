import { decodeId, type DecodedId } from '@zkpay/core';
import { formatDisplayAmount, type SupportedLocale } from '@zkpay/i18n';
import { AssetMark, Banner, Button, Icon, NetworkBadge } from '@zkpay/ui';
import { useMemo, useState, type ReactElement } from 'react';
import type { PipelineOptions } from '../pipeline.ts';
import { PAY_ADAPTERS, resolvePaymentDisplay, type ResolvedPaymentAssetDisplay } from '../rpc.ts';
import { CheckoutScreen } from './CheckoutScreen.tsx';

export interface OrderScreenProps {
  readonly ids: readonly string[];
  readonly initialOpt?: number;
  readonly locale: SupportedLocale;
  readonly isMirrorFragment: boolean;
  readonly apiBaseUrl: string | null;
  readonly realtimeBaseUrl?: string | null;
  readonly pipelineOptions?: PipelineOptions;
  readonly onOpenRpcPicker?: (caip2: string, networkName: string) => void;
  readonly onNavigate?: (href: string) => void;
}

interface ParsedOption {
  readonly index: number;
  readonly id: string;
  readonly decoded: DecodedId;
  readonly display: ResolvedPaymentAssetDisplay;
  readonly symbol: string;
  readonly destination: string;
  readonly differentDestinationInFamily: boolean;
  readonly unsupportedReason?: string;
}

export function OrderScreen({
  ids,
  initialOpt,
  locale,
  isMirrorFragment,
  apiBaseUrl,
  realtimeBaseUrl = null,
  pipelineOptions,
  onOpenRpcPicker,
  onNavigate,
}: OrderScreenProps): ReactElement {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(
    initialOpt !== undefined && initialOpt >= 0 && initialOpt < ids.length ? initialOpt : null,
  );
  const [selectedCoin, setSelectedCoin] = useState<string>('ALL');

  const parsed = useMemo(() => {
    const raw: Array<{
      index: number;
      id: string;
      decoded: DecodedId;
      display: ResolvedPaymentAssetDisplay;
      symbol: string;
      destination: string;
      unsupportedReason?: string;
    }> = [];
    const invalid: string[] = [];

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i] ?? '';
      try {
        const decoded = decodeId(id);
        const display = resolvePaymentDisplay(decoded);
        const fam = decoded.familyName ?? 'unknown';
        const adapter = PAY_ADAPTERS.getByFamily(fam);
        let destination = Array.from(decoded.fields.destination, (b) =>
          b.toString(16).padStart(2, '0'),
        ).join('');
        if (adapter !== undefined && decoded.schemeKnown) {
          try {
            destination = adapter.formatAddress(
              decoded.fields.destination,
              decoded.fields.networkRef,
            );
          } catch {
            // Keep hex fallback
          }
        }
        const unsupportedReason = !decoded.payable
          ? 'Contains an unknown must-understand term; cannot be paid in this app version.'
          : !decoded.familyKnown || !decoded.schemeKnown || adapter === undefined
            ? `Unsupported scheme ${fam}/${String(decoded.fields.scheme)}.`
            : undefined;
        raw.push({
          index: i,
          id,
          decoded,
          display,
          symbol: display.symbol ?? (decoded.terms.asset !== undefined ? 'Custom token (base units)' : 'Native'),
          destination,
          ...(unsupportedReason !== undefined ? { unsupportedReason } : {}),
        });
      } catch {
        invalid.push(id);
      }
    }

    const firstByFamily = new Map<string, string>();
    const options: ParsedOption[] = raw.map((item) => {
      const fam = item.decoded.familyName ?? 'unknown';
      const first = firstByFamily.get(fam);
      if (first === undefined) {
        firstByFamily.set(fam, item.destination);
      }
      return {
        ...item,
        differentDestinationInFamily: first !== undefined && first !== item.destination,
      };
    });

    const coins = [...new Set(options.map((o) => o.symbol))];
    return { options, coins, invalid };
  }, [ids]);

  if (parsed.options.length === 1 && parsed.options[0] !== undefined) {
    return (
      <CheckoutScreen
        idText={parsed.options[0].id}
        locale={locale}
        isMirrorFragment={isMirrorFragment}
        apiBaseUrl={apiBaseUrl}
        realtimeBaseUrl={realtimeBaseUrl}
        {...(pipelineOptions !== undefined ? { pipelineOptions } : {})}
        {...(onOpenRpcPicker !== undefined ? { onOpenRpcPicker } : {})}
        {...(onNavigate !== undefined ? { onNavigate } : {})}
      />
    );
  }

  const activeOption =
    selectedIndex !== null ? parsed.options.find((o) => o.index === selectedIndex) : undefined;

  if (activeOption !== undefined) {
    return (
      <div className="zk-stack">
        <div className="zk-row">
          <Button
            variant="quiet"
            onClick={() => {
              setSelectedIndex(null);
            }}
          >
            <Icon name="chevron-start" className="zk-icon--sm" />
            <span>Choose another coin or network</span>
          </Button>
        </div>
        {activeOption.differentDestinationInFamily ? (
          <Banner tone="warning" icon="alert" surface="trust">
            This option pays a different recipient ({activeOption.destination.slice(0, 8)}...) than
            other options on {activeOption.decoded.familyName}.
          </Banner>
        ) : null}
        <CheckoutScreen
          idText={activeOption.id}
          locale={locale}
          isMirrorFragment={isMirrorFragment}
          apiBaseUrl={apiBaseUrl}
          realtimeBaseUrl={realtimeBaseUrl}
          {...(pipelineOptions !== undefined ? { pipelineOptions } : {})}
          {...(onOpenRpcPicker !== undefined ? { onOpenRpcPicker } : {})}
          {...(onNavigate !== undefined ? { onNavigate } : {})}
        />
      </div>
    );
  }

  const visibleOptions =
    selectedCoin === 'ALL'
      ? parsed.options
      : parsed.options.filter((o) => o.symbol === selectedCoin);

  return (
    <section className="zk-card zk-card--elevated zk-stack">
      <div className="zk-stack zk-stack--xs">
        <h1>Choose how to pay</h1>
        <p className="zk-field__hint">
          Pick one coin and network. You&apos;ll see a single dedicated payment address on the next
          screen.
        </p>
      </div>

      {parsed.invalid.length > 0 ? (
        <Banner tone="warning" icon="alert">
          {String(parsed.invalid.length)} damaged option(s) in this order link could not be decoded.
        </Banner>
      ) : null}

      {parsed.coins.length > 1 ? (
        <div className="zk-row">
          <Button
            variant={selectedCoin === 'ALL' ? 'primary' : 'secondary'}
            onClick={() => {
              setSelectedCoin('ALL');
            }}
          >
            All coins
          </Button>
          {parsed.coins.map((c) => (
            <Button
              key={c}
              variant={selectedCoin === c ? 'primary' : 'secondary'}
              onClick={() => {
                setSelectedCoin(c);
              }}
            >
              <AssetMark symbol={c} />
              <span>{c}</span>
            </Button>
          ))}
        </div>
      ) : null}

      <div role="radiogroup" aria-label="Payment options" className="zk-stack zk-stack--sm">
        {visibleOptions.map((opt, visibleIdx) => {
          const amt =
            opt.decoded.terms.amount !== undefined
              ? formatDisplayAmount(opt.decoded.terms.amount, opt.display.decimals, locale, 2).display
              : 'Any amount';
          const isUnavailable = opt.unsupportedReason !== undefined;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selectedIndex === opt.index}
              disabled={isUnavailable}
              className="zk-option-card"
              onClick={() => {
                if (!isUnavailable) setSelectedIndex(opt.index);
              }}
              onKeyDown={(e) => {
                if (
                  e.key !== 'ArrowDown' &&
                  e.key !== 'ArrowRight' &&
                  e.key !== 'ArrowUp' &&
                  e.key !== 'ArrowLeft'
                ) {
                  return;
                }
                e.preventDefault();
                const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
                const nextIdx = (visibleIdx + delta + visibleOptions.length) % visibleOptions.length;
                const group = e.currentTarget.parentElement;
                const radios = group?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
                radios?.[nextIdx]?.focus();
              }}
            >
              <span className="zk-option-card__lead">
                <span className="zk-logo-plate">
                  <AssetMark symbol={opt.display.symbol} />
                </span>
                <span className="zk-stack zk-stack--xs">
                  <span className="zk-row">
                    <strong>
                      {amt} {opt.symbol}
                    </strong>
                    <NetworkBadge
                      networkName={opt.display.networkName}
                      testnet={opt.display.testnet}
                    />
                  </span>
                  {opt.differentDestinationInFamily ? (
                    <span className="zk-field__error">
                      This option pays a different recipient ({opt.destination.slice(0, 6)}...
                      {opt.destination.slice(-4)})
                    </span>
                  ) : null}
                  {opt.unsupportedReason !== undefined ? (
                    <span className="zk-field__error">{opt.unsupportedReason}</span>
                  ) : null}
                </span>
              </span>
              <span className="zk-option-card__cta">
                <span>{isUnavailable ? 'Unavailable' : 'Pay'}</span>
                {!isUnavailable ? <Icon name="chevron-end" className="zk-icon--sm" /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
