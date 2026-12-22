import { markedGroup } from '@zkpay/core';
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { encode as encodeQr } from 'uqr';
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
import { stateTone } from './status.ts';

// ---------------------------------------------------------------------------
// AddressBlock (`DS-04`, `D-73`, `D-172`)
// ---------------------------------------------------------------------------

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
        <span className="zk-address__label">{labelText}</span>
        <span className="zk-field__hint">{strings.pendingAddress}</span>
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
    );
  }

  if (props.variant === 'unchecked' && !revealed) {
    return (
      <div className="zk-address">
        <span className="zk-address__label">{labelText}</span>
        <Banner tone="warning" icon="alert" surface="trust">
          <div className="zk-stack">
            <span>{props.uncheckedNote}</span>
            <Button
              variant="secondary"
              onClick={() => {
                setRevealed(true);
              }}
            >
              {strings.revealAddress}
            </Button>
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
      <span className="zk-address__label">{labelText}</span>

      {isCollapsed ? (
        <div className="zk-row">
          <bdi dir="ltr" translate="no" className="zk-mono">
            {collapsedText}
          </bdi>
          <Button
            variant="quiet"
            onClick={() => {
              setExpanded(true);
            }}
          >
            {strings.showAll}
          </Button>
        </div>
      ) : (
        <>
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
        </>
      )}

      <div className="zk-row">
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

      {props.variant === 'unchecked' ? (
        <Banner tone="warning" icon="alert" surface="trust">
          {props.uncheckedNote}
        </Banner>
      ) : null}
      {props.note !== undefined ? <span className="zk-field__hint">{props.note}</span> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// IdText & PaymentRefText (`DS-04`, `D-113`)
// ---------------------------------------------------------------------------

export interface IdTextProps {
  readonly id: string;
  readonly collapsible?: boolean;
}

export function IdText({ id, collapsible = true }: IdTextProps): ReactElement {
  const strings = useUiStrings();
  const [open, setOpen] = useState(!collapsible);
  const preview = id.length > 24 ? `${id.slice(0, 12)}...${id.slice(-8)} (${String(id.length)} chars)` : id;

  return (
    <div className="zk-stack">
      <div className="zk-row">
        <bdi dir="ltr" translate="no" className="zk-mono">
          {open ? id : preview}
        </bdi>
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
    <span className="zk-row">
      <bdi dir="ltr" translate="no" className="zk-mono">
        {paymentRef}
      </bdi>
      {searchHint ? (
        <span className="zk-field__hint">(finds a payment in zkpay; cannot recover funds alone)</span>
      ) : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// AmountBlock, AssetLine, NetworkBadge, NetworkBand (`DS-04`, `D-172`)
// ---------------------------------------------------------------------------

export interface AmountBlockProps {
  readonly display: string;
  readonly copyValue: string;
  readonly symbol: string;
  readonly variant?: 'exact' | 'remaining';
  readonly showCopyValueInline?: boolean;
}

export function AmountBlock({
  display,
  copyValue,
  symbol,
  variant = 'exact',
  showCopyValueInline,
}: AmountBlockProps): ReactElement {
  const strings = useUiStrings();
  const showExactAside = showCopyValueInline ?? display !== copyValue;
  return (
    <div className="zk-row">
      <strong>
        {variant === 'remaining' ? 'Remaining: ' : 'Send '}
        {display} {symbol}
      </strong>
      {showExactAside ? (
        <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
          ({copyValue})
        </bdi>
      ) : null}
      <CopyButton value={copyValue} label={strings.copyAmount} variant="quiet" />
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
    <span className="zk-badge">
      {logoUrl !== undefined ? (
        <span className="zk-logo-plate">
          <img src={logoUrl} alt="" width={16} height={16} />
        </span>
      ) : null}
      <span>{networkName}</span>
      {testnet ? <span className="zk-badge">{strings.testnetBadge}</span> : null}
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
    <span className="zk-row">
      {registryLogo !== undefined ? (
        <span className="zk-logo-plate">
          <img src={registryLogo} alt="" width={16} height={16} />
        </span>
      ) : null}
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

/**
 * Calm positive pill on happy paths (`USDC on Base only`, `D-172`).
 */
export function NetworkBand({ assetLabel, networkName }: NetworkBandProps): ReactElement {
  return (
    <span className="zk-network-band" data-surface="trust">
      <Icon name="check" />
      <span>
        {assetLabel} on {networkName} only
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// PaymentQR (`DS-04`, `D-24`, `D-172`)
// ---------------------------------------------------------------------------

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

  // Build single SVG path for all dark modules so DOM stays minimal and crisp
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
      <div className="zk-row">
        {networkLogo !== undefined ? (
          <span className="zk-logo-plate">
            <img src={networkLogo} alt="" width={16} height={16} />
          </span>
        ) : null}
        <strong>{networkName}</strong>
      </div>

      {qr !== null ? (
        <svg
          viewBox={`0 0 ${String(qr.size)} ${String(qr.size)}`}
          role="img"
          aria-label={caption}
          shapeRendering="crispEdges"
        >
          <rect width={qr.size} height={qr.size} fill="var(--zk-qr-bg)" />
          <path d={pathData} fill="var(--zk-qr-fg)" />
        </svg>
      ) : (
        <Banner tone="warning" icon="alert">
          Payload is too large to encode as a QR code. Copy the address or link directly instead.
        </Banner>
      )}

      <p>{caption}</p>

      {activeKind === 'address' ? (
        <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
          {activePayload}
        </bdi>
      ) : (
        <Disclosure label={strings.qrContents}>
          <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
            {activePayload}
          </bdi>
        </Disclosure>
      )}

      {canFallback ? (
        <Button
          variant="quiet"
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

// ---------------------------------------------------------------------------
// RouteBadge, PaymentDetailsDrawer & WarningBanner (`DS-04`, `D-158`, `D-160`, `D-172`)
// ---------------------------------------------------------------------------

export function RouteBadge(): ReactElement {
  const strings = useUiStrings();
  return (
    <span className="zk-row" data-surface="trust">
      <Icon name="check" />
      <strong>{strings.routeBadge}</strong>
      <Toggletip label={strings.routeBadge} text={strings.routeBadgeInfo} />
    </span>
  );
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
  readonly routeVerified: boolean;
  readonly explorerHref?: string;
}

/**
 * 1-tap trust drawer holding the full grouped bound destination (with explicit "do not send here"
 * warning), `RouteBadge`, token contract, payment ref, and full `IdText` (`D-158`, `D-172`).
 */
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
  routeVerified,
  explorerHref,
}: PaymentDetailsDrawerProps): ReactElement {
  const strings = useUiStrings();
  return (
    <Dialog open={open} onClose={onClose} title={strings.paymentDetailsTitle} surface="trust">
      <div className="zk-stack">
        {routeVerified ? <RouteBadge /> : null}
        <p className="zk-field__hint">{strings.routeBadgeInfo}</p>

        <AddressBlock
          address={destination}
          networkName={networkName}
          label={strings.recipientAddressLabel}
          caseSensitive={destinationCaseSensitive}
          variant="checked"
          showCopyButton={false}
          note={strings.destinationDoNotSendNote}
        />

        {destinationCheckNote !== undefined ? (
          <span className="zk-field__hint">{destinationCheckNote}</span>
        ) : null}

        {contractAddress !== undefined ? (
          <div>
            <span className="zk-address__label">Token contract</span>
            <div>
              <bdi dir="ltr" translate="no" className="zk-mono">
                {contractAddress}
              </bdi>
            </div>
          </div>
        ) : null}

        <div>
          <span className="zk-address__label">Payment ref</span>
          <div>
            <PaymentRefText paymentRef={paymentRef} />
          </div>
        </div>

        <div>
          <span className="zk-address__label">Payment record</span>
          <IdText id={id} />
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
}

/**
 * Trust warning banner (`D-160`, `D-145`): surfaces real hazards without hiding or disabling pay controls.
 */
export function WarningBanner({ kind, destination, body }: WarningBannerProps): ReactElement {
  const title =
    kind === 'flagged_destination'
      ? 'Warning: recipient address flagged'
      : kind === 'address_retired'
        ? 'Recipient address retired'
        : 'Destination check warning';
  return (
    <Banner tone="warning" icon="alert" surface="trust">
      <div className="zk-stack">
        <strong>{title}</strong>
        <span>{body}</span>
        {destination !== undefined ? (
          <bdi dir="ltr" translate="no" className="zk-mono">
            {destination}
          </bdi>
        ) : null}
      </div>
    </Banner>
  );
}

// ---------------------------------------------------------------------------
// StatusTimeline, StateCard, ArrivalsList, RpcPicker, ForwardPreview (`DS-04`)
// ---------------------------------------------------------------------------

export interface TimelineStep {
  readonly id: 'waiting' | 'seen' | 'confirming' | 'received' | 'sent';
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
          className="zk-timeline__item"
          aria-current={step.state === 'current' ? 'step' : undefined}
        >
          <Icon name={step.state === 'done' ? 'check' : step.state === 'current' ? 'progress' : 'clock'} />
          <span>
            {step.label}
            {step.detail !== undefined ? <span className="zk-field__hint"> — {step.detail}</span> : null}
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
      <div className="zk-stack">
        <strong>
          {mapped.known ? (
            resolvedHeading
          ) : (
            <>
              Status: <bdi dir="ltr">{status}</bdi>
            </>
          )}
        </strong>
        {resolvedHappened.length > 0 ? <p>{resolvedHappened}</p> : null}
        {resolvedSafe.length > 0 ? <p>{resolvedSafe}</p> : null}
        {resolvedNow.length > 0 ? <p>{resolvedNow}</p> : null}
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
    <section className="zk-stack">
      <h3 className="zk-row">
        <Icon name="list" />
        {heading}
      </h3>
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
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') {
        setErr('Enter an http:// or https:// RPC URL');
        return;
      }
      setErr(undefined);
      onAddCustom(trimmed);
      setCustom('');
    } catch {
      setErr('Enter a valid RPC URL');
    }
  };

  return (
    <div className="zk-stack">
      <strong>Network source for {networkName}</strong>
      {urls.map((url) => (
        <label key={url} className="zk-row">
          <input
            type="radio"
            name={`rpc-${networkName}`}
            checked={selectedUrl === url}
            onChange={() => {
              onChange(url);
            }}
          />
          <bdi dir="ltr" translate="no" className="zk-mono">
            {url}
          </bdi>
        </label>
      ))}
      <div className="zk-row">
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

/**
 * Shared exact split preview (`EXP-02`, `DASH-06`, `D-28`, `D-139`) used in both Explorer Forward
 * area and Merchant Dashboard self-forward.
 */
export function ForwardPreview({
  destination,
  networkName,
  lines,
  networkCostNote,
}: ForwardPreviewProps): ReactElement {
  return (
    <div className="zk-card zk-stack" data-surface="trust">
      <strong>Forward preview on {networkName}</strong>
      <div className="zk-field__hint">
        Destination:{' '}
        <bdi dir="ltr" translate="no" className="zk-mono">
          {destination}
        </bdi>
      </div>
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
      {networkCostNote !== undefined ? <span className="zk-field__hint">{networkCostNote}</span> : null}
    </div>
  );
}
