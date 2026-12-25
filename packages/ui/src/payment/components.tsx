import { markedGroup } from '@zkpay/core';
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { encode as encodeQr } from 'uqr';
import { AssetMark, ChainMark } from '../base/BrandMarks.tsx';
import { Icon } from '../base/Icon.tsx';
import {
  Banner,
  Button,
  CopyButton,
  Dialog,
  Disclosure,
  Link,
  TextField,
  Toggletip,
} from '../base/primitives.tsx';
import { useUiStrings } from '../context.tsx';
import { isRpcUrl } from './rpc-url.ts';
import { stateTone } from './status.ts';

export type AddressBlockProps = {
  readonly address: string;
  readonly networkName: string;
  readonly caseSensitive: boolean;
  readonly label?: string;
  readonly collapsible?: boolean;
  readonly note?: string;
  readonly showCopyButton?: boolean;
} & (
  | { readonly variant: 'checked' }
  | { readonly variant: 'unchecked'; readonly uncheckedNote: string }
  | { readonly variant: 'pending' }
);

export function AddressBlock(props: AddressBlockProps): ReactElement {
  const strings = useUiStrings();
  const [expanded, setExpanded] = useState(props.collapsible !== true);
  const [revealed, setRevealed] = useState(false);

  const { groups, index } = useMemo(() => markedGroup(props.address), [props.address]);
  const labelText = props.label ?? strings.addressLabel(props.networkName);

  if (props.variant === 'pending') {
    return (
      <div className="zk-address">
        <div className="zk-address__header">
          <span className="zk-address__label">{labelText}</span>
          <span className="zk-field__hint">{strings.pendingAddress}</span>
        </div>
        <div className="zk-address__box">
          <bdi
            dir="ltr"
            translate="no"
            aria-hidden="true"
            className="zk-address__groups zk-address__groups--pending"
          >
            {groups.map((g, idx) => (
              <span key={idx} className="g">
                {g}
              </span>
            ))}
          </bdi>
        </div>
      </div>
    );
  }

  if (props.variant === 'unchecked' && !revealed) {
    return (
      <div className="zk-address">
        <span className="zk-address__label">{labelText}</span>
        <Banner tone="warning" icon="alert" surface="trust">
          <div className="zk-stack zk-stack--sm">
            <span>{props.uncheckedNote}</span>
            <div>
              <Button
                variant="secondary"
                onClick={() => {
                  setRevealed(true);
                }}
              >
                {strings.revealAddress}
              </Button>
            </div>
          </div>
        </Banner>
      </div>
    );
  }

  const isCollapsed = props.collapsible === true && !expanded && props.address.length > 16;
  const collapsedText = `${props.address.slice(0, 6)}...${props.address.slice(-6)}`;
  const markedValue = index >= 0 ? (groups[index] ?? '') : '';
  const spoken =
    index >= 0
      ? `${labelText}: ${strings.spellAddress(groups, index, props.caseSensitive)}`
      : `${labelText}: ${props.address}`;

  return (
    <div className="zk-address">
      <div className="zk-address__header">
        <span className="zk-address__label">{labelText}</span>
        {markedValue.length > 0 && !isCollapsed ? (
          <span className="zk-address__check-hint">
            Check group <bdi dir="ltr" translate="no" className="zk-mono">{markedValue}</bdi>
          </span>
        ) : null}
      </div>

      {isCollapsed ? (
        <div className="zk-address__box zk-address__box--inline">
          <bdi dir="ltr" translate="no" className="zk-mono">
            {collapsedText}
          </bdi>
          <div className="zk-row">
            <Button
              variant="quiet"
              onClick={() => {
                setExpanded(true);
              }}
            >
              {strings.showAll}
            </Button>
            {props.showCopyButton !== false ? (
              <CopyButton
                value={props.address}
                label={strings.copyAddress(props.networkName)}
                announceAfter={
                  markedValue.length > 0
                    ? `${strings.copied}. Check that ${markedValue} appears in the middle of the address.`
                    : strings.copied
                }
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="zk-address__box">
          <bdi dir="ltr" translate="no" className="zk-address__groups" aria-hidden="true">
            {groups.map((g, idx) => (
              <span key={idx} className={idx === index ? 'g g--marked' : 'g'}>
                {g}
              </span>
            ))}
          </bdi>
          <span className="zk-sr-only" data-nocopy="true">
            {spoken}
          </span>
          {props.showCopyButton !== false || (props.collapsible === true && expanded && props.address.length > 16) ? (
            <div className="zk-address__actions">
              {props.showCopyButton !== false ? (
                <CopyButton
                  value={props.address}
                  label={strings.copyAddress(props.networkName)}
                  variant="secondary"
                  className="zk-address__copy-btn"
                  announceAfter={
                    markedValue.length > 0
                      ? `${strings.copied}. Check that ${markedValue} appears in the middle of the address.`
                      : strings.copied
                  }
                />
              ) : null}
              {props.collapsible === true && expanded && props.address.length > 16 ? (
                <Button
                  variant="quiet"
                  onClick={() => {
                    setExpanded(false);
                  }}
                >
                  {strings.showLess}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {props.variant === 'unchecked' ? (
        <Banner tone="warning" icon="alert" surface="trust">
          {props.uncheckedNote}
        </Banner>
      ) : null}
      {props.note !== undefined ? <span className="zk-field__hint">{props.note}</span> : null}
    </div>
  );
}

export interface IdTextProps {
  readonly id: string;
  readonly collapsible?: boolean;
}

export function IdText({ id, collapsible = true }: IdTextProps): ReactElement {
  const strings = useUiStrings();
  const [open, setOpen] = useState(!collapsible);
  const preview = id.length > 24 ? `${id.slice(0, 12)}...${id.slice(-8)} (${String(id.length)} chars)` : id;

  return (
    <div className="zk-id-box">
      <bdi dir="ltr" translate="no" className="zk-mono zk-id-box__text">
        {open ? id : preview}
      </bdi>
      <div className="zk-row">
        {collapsible && id.length > 24 ? (
          <Button
            variant="quiet"
            onClick={() => {
              setOpen((v) => !v);
            }}
          >
            {open ? strings.showLess : strings.showAll}
          </Button>
        ) : null}
        <CopyButton value={id} label={strings.copyValue} />
      </div>
    </div>
  );
}

export interface PaymentRefTextProps {
  readonly paymentRef: string;
  readonly searchHint?: boolean;
}

export function PaymentRefText({ paymentRef, searchHint = false }: PaymentRefTextProps): ReactElement {
  return (
    <span className="zk-ref">
      <bdi dir="ltr" translate="no" className="zk-mono">
        {paymentRef}
      </bdi>
      {searchHint ? (
        <span className="zk-field__hint">(finds a payment in zkpay; cannot recover funds alone)</span>
      ) : null}
    </span>
  );
}

export interface AmountBlockProps {
  readonly display: string;
  readonly copyValue: string;
  readonly symbol: string;
  readonly variant?: 'exact' | 'remaining';
  readonly size?: 'hero' | 'compact';
  readonly showCopyValueInline?: boolean;
}

export function AmountBlock({
  display,
  copyValue,
  symbol,
  variant = 'exact',
  size = 'compact',
  showCopyValueInline,
}: AmountBlockProps): ReactElement {
  const strings = useUiStrings();
  const showExactAside = showCopyValueInline ?? display !== copyValue;
  const fullPhrase = `${variant === 'remaining' ? 'Remaining: ' : 'Send '}${display} ${symbol}`;
  return (
    <div className={size === 'hero' ? 'zk-amount zk-amount--hero' : 'zk-amount'}>
      <div className="zk-amount__main">
        {size === 'hero' ? (
          <>
            <span className="zk-sr-only">{fullPhrase}</span>
            <span className="zk-amount__value" aria-hidden="true">
              <bdi dir="ltr" translate="no" className="zk-amount__num">
                {display}
              </bdi>{' '}
              <span className="zk-amount__symbol">{symbol}</span>
            </span>
          </>
        ) : (
          <strong className="zk-amount__value">{fullPhrase}</strong>
        )}
        {showExactAside ? (
          <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
            ({copyValue})
          </bdi>
        ) : null}
      </div>
      <CopyButton
        value={copyValue}
        label={strings.copyAmount}
        variant="quiet"
        className="zk-amount__copy"
      />
    </div>
  );
}

export interface NetworkBadgeProps {
  readonly networkName: string;
  readonly logoUrl?: string;
  readonly testnet?: boolean;
}

export function NetworkBadge({
  networkName,
  logoUrl,
  testnet = false,
}: NetworkBadgeProps): ReactElement {
  const strings = useUiStrings();
  return (
    <span className="zk-network-pill">
      <span className="zk-logo-plate">
        {logoUrl !== undefined ? (
          <img src={logoUrl} alt="" width={16} height={16} />
        ) : (
          <ChainMark networkName={networkName} />
        )}
      </span>
      <span className="zk-network-pill__name">{networkName}</span>
      {testnet ? <span className="zk-testnet-tag">{strings.testnetBadge}</span> : null}
    </span>
  );
}

export interface AssetLineProps {
  readonly registrySymbol?: string;
  readonly registryLogo?: string;
  readonly networkName: string;
  readonly contractAddress?: string;
  readonly explorerUrl?: string;
  readonly showContractInline?: boolean;
}

export function AssetLine({
  registrySymbol,
  registryLogo,
  networkName,
  contractAddress,
  explorerUrl,
  showContractInline = false,
}: AssetLineProps): ReactElement {
  const strings = useUiStrings();
  const shortContract =
    contractAddress !== undefined && contractAddress.length > 14
      ? `${contractAddress.slice(0, 6)}...${contractAddress.slice(-4)}`
      : contractAddress;

  const isListed = registrySymbol !== undefined;

  return (
    <span className="zk-asset-line">
      <span className="zk-logo-plate">
        {registryLogo !== undefined ? (
          <img src={registryLogo} alt="" width={16} height={16} />
        ) : (
          <AssetMark symbol={registrySymbol} />
        )}
      </span>
      <span>
        {isListed
          ? `${registrySymbol} on ${networkName}`
          : `${strings.unknownTokenPrefix} on ${networkName}`}
      </span>
      {(showContractInline || !isListed) && shortContract !== undefined ? (
        explorerUrl !== undefined ? (
          <Link href={explorerUrl} external>
            <bdi dir="ltr" translate="no" className="zk-mono">
              {shortContract}
            </bdi>
          </Link>
        ) : (
          <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
            {shortContract}
          </bdi>
        )
      ) : null}
    </span>
  );
}

export interface NetworkBandProps {
  readonly assetLabel: string;
  readonly networkName: string;
}

export function NetworkBand({ assetLabel, networkName }: NetworkBandProps): ReactElement {
  return (
    <span className="zk-network-band" data-surface="trust">
      <Icon name="shield-check" className="zk-icon--sm" />
      <span>
        {assetLabel} on {networkName} only
      </span>
    </span>
  );
}

export interface PaymentQRProps {
  readonly request: string;
  readonly kind: 'address' | 'uri';
  readonly fallbackAddress?: string;
  readonly caption: string;
  readonly networkName: string;
  readonly networkLogo?: string;
}

export function PaymentQR({
  request,
  kind,
  fallbackAddress,
  caption,
  networkName,
  networkLogo,
}: PaymentQRProps): ReactElement {
  const strings = useUiStrings();
  const [useAddressOnly, setUseAddressOnly] = useState(false);

  const canFallback = kind === 'uri' && fallbackAddress !== undefined && fallbackAddress !== request;
  const activeKind: 'address' | 'uri' = canFallback && useAddressOnly ? 'address' : kind;
  const activePayload = canFallback && useAddressOnly ? fallbackAddress : request;
  const ecc = activeKind === 'address' ? 'H' : 'M';

  const qr = useMemo(() => {
    try {
      return encodeQr(activePayload, { ecc, border: 4 });
    } catch {
      return null;
    }
  }, [activePayload, ecc]);

  const pathData = useMemo(() => {
    if (qr === null) return '';
    const parts: string[] = [];
    for (let y = 0; y < qr.data.length; y += 1) {
      const row = qr.data[y];
      if (row === undefined) continue;
      for (let x = 0; x < row.length; x += 1) {
        if (row[x] === true) {
          parts.push(`M${String(x)},${String(y)}h1v1h-1z`);
        }
      }
    }
    return parts.join('');
  }, [qr]);

  return (
    <div
      className="zk-qr-card"
      data-qr-version={qr !== null ? String(qr.version) : 'error'}
      data-qr-ecc={ecc}
    >
      <div className="zk-qr-card__head">
        <span className="zk-logo-plate">
          {networkLogo !== undefined ? (
            <img src={networkLogo} alt="" width={16} height={16} />
          ) : (
            <ChainMark networkName={networkName} />
          )}
        </span>
        <strong className="zk-qr-card__net">{networkName}</strong>
      </div>

      {qr !== null ? (
        <div className="zk-qr-card__frame">
          <svg
            viewBox={`0 0 ${String(qr.size)} ${String(qr.size)}`}
            role="img"
            aria-label={caption}
            shapeRendering="crispEdges"
          >
            <rect width={qr.size} height={qr.size} fill="var(--zk-qr-bg)" />
            <path d={pathData} fill="var(--zk-qr-fg)" />
          </svg>
        </div>
      ) : (
        <Banner tone="warning" icon="alert">
          Payload is too large to encode as a QR code. Copy the address or link directly instead.
        </Banner>
      )}

      <p className="zk-qr-card__caption">{caption}</p>

      {activeKind === 'address' ? (
        <bdi dir="ltr" translate="no" className="zk-mono zk-qr-card__raw">
          {activePayload}
        </bdi>
      ) : (
        <Disclosure label={strings.qrContents}>
          <bdi dir="ltr" translate="no" className="zk-mono zk-qr-card__raw">
            {activePayload}
          </bdi>
        </Disclosure>
      )}

      {canFallback ? (
        <Button
          variant="quiet"
          className="zk-qr-card__toggle"
          onClick={() => {
            setUseAddressOnly((v) => !v);
          }}
        >
          {useAddressOnly ? strings.qrRestoreUriToggle : strings.qrFallbackToggle}
        </Button>
      ) : null}
    </div>
  );
}

export function RouteBadge(): ReactElement {
  const strings = useUiStrings();
  return (
    <span className="zk-route-badge" data-surface="trust">
      <Icon name="shield-check" className="zk-icon--sm zk-icon--verified" />
      <strong>{strings.routeBadge}</strong>
      <Toggletip label={strings.routeBadge} text={strings.routeBadgeInfo} />
    </span>
  );
}

export interface SourceCredit {
  readonly label: string;
  readonly href: string;
}

export interface PaymentDetailsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly destination: string;
  readonly destinationCaseSensitive: boolean;
  readonly networkName: string;
  readonly id: string;
  readonly paymentRef: string;
  readonly contractAddress?: string;
  readonly destinationCheckNote?: string;
  readonly scamListSource?: SourceCredit;
  readonly routeVerified: boolean;
  readonly explorerHref?: string;
}

export function PaymentDetailsDrawer({
  open,
  onClose,
  destination,
  destinationCaseSensitive,
  networkName,
  id,
  paymentRef,
  contractAddress,
  destinationCheckNote,
  scamListSource,
  routeVerified,
  explorerHref,
}: PaymentDetailsDrawerProps): ReactElement {
  const strings = useUiStrings();
  return (
    <Dialog open={open} onClose={onClose} title={strings.paymentDetailsTitle} surface="trust">
      <div className="zk-stack">
        <div className="zk-trust-summary">
          {routeVerified ? <RouteBadge /> : null}
          <p className="zk-field__hint">{strings.routeBadgeInfo}</p>
        </div>

        <AddressBlock
          address={destination}
          networkName={networkName}
          label={strings.recipientAddressLabel}
          caseSensitive={destinationCaseSensitive}
          variant="checked"
          showCopyButton={false}
          note={strings.destinationDoNotSendNote}
        />

        <div className="zk-kv-list">
          {destinationCheckNote !== undefined ? (
            <div className="zk-kv-row">
              <span className="zk-kv-row__key">Destination check</span>
              <span className="zk-kv-row__val">{destinationCheckNote}</span>
            </div>
          ) : null}

          {scamListSource !== undefined ? (
            <div className="zk-kv-row">
              <span className="zk-kv-row__key">Scam lists</span>
              <span className="zk-kv-row__val">
                <Link href={scamListSource.href} external>
                  {scamListSource.label}
                </Link>
              </span>
            </div>
          ) : null}

          {contractAddress !== undefined ? (
            <div className="zk-kv-row">
              <span className="zk-kv-row__key">Token contract</span>
              <bdi dir="ltr" translate="no" className="zk-mono zk-kv-row__val">
                {contractAddress}
              </bdi>
            </div>
          ) : null}

          <div className="zk-kv-row">
            <span className="zk-kv-row__key">Payment ref</span>
            <span className="zk-kv-row__val">
              <PaymentRefText paymentRef={paymentRef} />
            </span>
          </div>
        </div>

        <div className="zk-stack zk-stack--xs">
          <span className="zk-address__label">Payment record</span>
          <IdText id={id} />
        </div>

        <div className="zk-kv-list">
          <div className="zk-kv-row">
            <span className="zk-kv-row__key">Exchange Travel Rule info</span>
            <span className="zk-kv-row__val zk-field__hint">
              This payment address is an immutable smart contract that no person or company
              controls. It can only forward funds to the bound recipient address above.
            </span>
          </div>
        </div>

        <p className="zk-field__hint">
          Paying only ever uses a plain transfer; zkpay never asks for approvals, signatures, or
          seed phrases.
        </p>

        {explorerHref !== undefined ? (
          <Link href={explorerHref}>Open read-only explorer record</Link>
        ) : null}
      </div>
    </Dialog>
  );
}

export interface WarningBannerProps {
  readonly kind: 'flagged_destination' | 'address_retired' | 'destination_refused';
  readonly destination?: string;
  readonly body: string;
  readonly source?: SourceCredit;
}

export function WarningBanner({
  kind,
  destination,
  body,
  source,
}: WarningBannerProps): ReactElement {
  const title =
    kind === 'flagged_destination'
      ? 'Warning: recipient address flagged'
      : kind === 'address_retired'
        ? 'Recipient address retired'
        : 'Destination check warning';
  return (
    <Banner tone="warning" icon="alert" surface="trust">
      <div className="zk-stack zk-stack--xs">
        <strong>{title}</strong>
        <span>{body}</span>
        {destination !== undefined ? (
          <bdi dir="ltr" translate="no" className="zk-mono">
            {destination}
          </bdi>
        ) : null}
        {source !== undefined ? (
          <Link href={source.href} external>
            {source.label}
          </Link>
        ) : null}
      </div>
    </Banner>
  );
}

export interface TimelineStep {
  readonly id: 'waiting' | 'seen' | 'received' | 'sent';
  readonly label: string;
  readonly state: 'done' | 'current' | 'upcoming';
  readonly detail?: string;
}

export function StatusTimeline({ steps }: { readonly steps: readonly TimelineStep[] }): ReactElement {
  return (
    <ol className="zk-timeline">
      {steps.map((step) => (
        <li
          key={step.id}
          className={`zk-timeline__item zk-timeline__item--${step.state}`}
          aria-current={step.state === 'current' ? 'step' : undefined}
        >
          <span className="zk-timeline__node" aria-hidden="true">
            {step.state === 'done' ? (
              <Icon name="check" className="zk-icon--xs" />
            ) : step.state === 'current' ? (
              <span className="zk-timeline__pulse" />
            ) : (
              <span className="zk-timeline__dot" />
            )}
          </span>
          <span className="zk-timeline__label">
            <span>{step.label}</span>
            {step.detail !== undefined ? (
              <span className="zk-field__hint"> — {step.detail}</span>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export interface StateCardProps {
  readonly status: string;
  readonly heading?: string;
  readonly happened?: string;
  readonly safe?: string;
  readonly now?: string;
  readonly actions?: ReactNode;
}

export function StateCard({
  status,
  heading,
  happened,
  safe,
  now,
  actions,
}: StateCardProps): ReactElement {
  const strings = useUiStrings();
  const mapped = stateTone(status);
  const catalogEntry =
    mapped.known && Object.hasOwn(strings.statuses, status)
      ? strings.statuses[status]
      : undefined;

  const resolvedHeading = mapped.known
    ? (heading ?? catalogEntry?.heading ?? status)
    : strings.unknownStatus.heading(status);
  const resolvedHappened = mapped.known
    ? (happened ?? catalogEntry?.happened ?? '')
    : strings.unknownStatus.happened;
  const resolvedSafe = mapped.known
    ? (safe ?? catalogEntry?.safe ?? '')
    : strings.unknownStatus.safe;
  const resolvedNow = mapped.known
    ? (now ?? catalogEntry?.now ?? '')
    : strings.unknownStatus.now;

  return (
    <Banner tone={mapped.tone} icon={mapped.icon}>
      <div className="zk-stack zk-stack--xs">
        <strong>
          {mapped.known ? (
            resolvedHeading
          ) : (
            <>
              Status: <bdi dir="ltr">{status}</bdi>
            </>
          )}
        </strong>
        {resolvedHappened.length > 0 ? <p className="zk-p">{resolvedHappened}</p> : null}
        {resolvedSafe.length > 0 ? <p className="zk-p">{resolvedSafe}</p> : null}
        {resolvedNow.length > 0 ? <p className="zk-p">{resolvedNow}</p> : null}
        {actions !== undefined ? <div className="zk-row">{actions}</div> : null}
      </div>
    </Banner>
  );
}

export interface ArrivalRow {
  readonly id: string;
  readonly amountText: string;
  readonly sender?: string;
  readonly timeText: string;
  readonly txUrl?: string;
}

export function ArrivalsList({
  heading,
  rows,
}: {
  readonly heading: string;
  readonly rows: readonly ArrivalRow[];
}): ReactElement {
  return (
    <section className="zk-stack zk-stack--sm">
      <h3 className="zk-row zk-subheading">
        <Icon name="list" className="zk-icon--sm" />
        <span>{heading}</span>
      </h3>
      <div className="zk-table-wrap">
        <table className="zk-table">
          <thead>
            <tr>
              <th>Amount</th>
              <th>Sender</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="zk-mono">{r.amountText}</td>
                <td className="zk-mono">{r.sender ?? '—'}</td>
                <td>
                  {r.txUrl !== undefined ? (
                    <Link href={r.txUrl} external>
                      {r.timeText}
                    </Link>
                  ) : (
                    r.timeText
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export interface RpcPickerProps {
  readonly networkName: string;
  readonly urls: readonly string[];
  readonly selectedUrl: string;
  readonly onChange: (url: string) => void;
  readonly onAddCustom: (url: string) => void;
}

export function RpcPicker({
  networkName,
  urls,
  selectedUrl,
  onChange,
  onAddCustom,
}: RpcPickerProps): ReactElement {
  const [custom, setCustom] = useState('');
  const [err, setErr] = useState<string | undefined>(undefined);

  const handleAdd = (): void => {
    const trimmed = custom.trim();
    if (!isRpcUrl(trimmed)) {
      setErr('Enter an http:// or https:// RPC URL without a username or password');
      return;
    }
    setErr(undefined);
    onAddCustom(trimmed);
    setCustom('');
  };

  return (
    <div className="zk-stack">
      <strong>Network source for {networkName}</strong>
      <div className="zk-radio-group__list">
        {urls.map((url) => (
          <label
            key={url}
            className={['zk-radio-card', selectedUrl === url ? 'zk-radio-card--checked' : '']
              .filter(Boolean)
              .join(' ')}
          >
            <input
              type="radio"
              name={`rpc-${networkName}`}
              checked={selectedUrl === url}
              onChange={() => {
                onChange(url);
              }}
            />
            <bdi dir="ltr" translate="no" className="zk-mono zk-text-sm">
              {url}
            </bdi>
          </label>
        ))}
      </div>
      <div className="zk-inline-form">
        <TextField
          label="Custom RPC URL"
          kind="url"
          value={custom}
          onChange={setCustom}
          placeholder="https://..."
          {...(err !== undefined ? { error: err } : {})}
        />
        <Button variant="secondary" onClick={handleAdd}>
          Use custom RPC
        </Button>
      </div>
    </div>
  );
}

export interface ForwardSplitLine {
  readonly assetLabel: string;
  readonly grossDisplay: string;
  readonly merchantDisplay: string;
  readonly feeDisplay: string;
  readonly dustBlocked?: boolean;
}

export interface ForwardPreviewProps {
  readonly destination: string;
  readonly networkName: string;
  readonly lines: readonly ForwardSplitLine[];
  readonly networkCostNote?: string;
}

export function ForwardPreview({
  destination,
  networkName,
  lines,
  networkCostNote,
}: ForwardPreviewProps): ReactElement {
  return (
    <div className="zk-card zk-stack" data-surface="trust">
      <div className="zk-stack zk-stack--xs">
        <strong>Forward preview on {networkName}</strong>
        <div className="zk-field__hint">
          Destination:{' '}
          <bdi dir="ltr" translate="no" className="zk-mono">
            {destination}
          </bdi>
        </div>
      </div>
      <div className="zk-table-wrap">
        <table className="zk-table">
          <thead>
            <tr>
              <th>Asset</th>
              <th>Balance</th>
              <th>To recipient (99.5%)</th>
              <th>zkpay fee (0.5% ceil)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.assetLabel}>
                <td>{line.assetLabel}</td>
                <td className="zk-mono">{line.grossDisplay}</td>
                <td className="zk-mono">
                  {line.dustBlocked === true ? '0 (below 2 base units)' : line.merchantDisplay}
                </td>
                <td className="zk-mono">{line.feeDisplay}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {networkCostNote !== undefined ? <span className="zk-field__hint">{networkCostNote}</span> : null}
    </div>
  );
}
