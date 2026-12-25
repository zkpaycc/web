import { AddressBlock, Banner, CopyButton, IdText, PaymentQR } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useConfig } from '../config.ts';
import { checkoutLink, checkoutLinkForQr } from '../payments/links.ts';
import type { PaymentTerms } from '../payments/payment-id.ts';
import { describeAmount } from '../payments/amounts.ts';
import { findAsset, networkName } from '../payments/registry.ts';
import type { Warnings } from './create-link.ts';

/** Everything here follows from the id, so no answer of the API can swap a part of it. */
export function ShareSheet({ terms }: { readonly terms: PaymentTerms }): ReactElement {
  const { payHost, registry } = useConfig();
  const { id, network, depositAddress, family } = terms;
  const place = networkName(registry, network);
  return (
    <>
      <div>
        <CopyButton value={checkoutLink(payHost, id)} label="Copy checkout link" variant="primary" />
      </div>
      <PaymentQR
        request={checkoutLinkForQr(payHost, id)}
        kind="uri"
        fallbackAddress={depositAddress}
        caption="Opens the payment page. You can print it."
        networkName={place}
      />
      <AddressBlock
        address={depositAddress}
        networkName={place}
        caseSensitive={family === 'solana'}
        variant="checked"
      />
      <IdText id={id} />
    </>
  );
}

export function LinkWarnings({
  terms,
  warnings,
}: {
  readonly terms: PaymentTerms;
  readonly warnings: Warnings;
}): ReactElement {
  const { registry } = useConfig();
  const threshold = findAsset(registry, terms.asset)?.sweepThreshold ?? '';
  const smallest = /^\d+$/.test(threshold)
    ? describeAmount(registry, terms.asset, BigInt(threshold))
    : undefined;
  return (
    <>
      {warnings.map(({ code, message }) => (
        <Banner key={code} tone="info" icon="info">
          {code === 'below_sweep_threshold' && smallest !== undefined
            ? `This is below ${smallest}, the smallest amount that is forwarded on its own. The payment waits at its address until more arrives there or you forward it yourself.`
            : message}
        </Banner>
      ))}
    </>
  );
}
