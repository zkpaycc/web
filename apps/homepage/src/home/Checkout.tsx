import type { ReactElement } from 'react';
import { ChainMark, drawQr, QrImage } from '@zkpay/ui';
import { splitUsdc } from '../amounts.ts';
import { EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from '../example-payment.ts';
import { PAY_URL } from '../links.ts';

const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
const { paid } = splitUsdc(BigInt(EXAMPLE_REQUEST.amount));

/** Capital letters make a smaller code, and the pay page reads both. */
const qr = drawQr(CHECKOUT_URL.toUpperCase(), 'L', 2);

/** Without the payment address, because somebody could send it real coins on another network. */
export function Checkout(): ReactElement {
  return (
    <div className="home-checkout">
      <div className="home-checkout__head">
        <h3>What your customer sees</h3>
        <a href={CHECKOUT_URL}>Open this payment</a>
      </div>
      <div className="home-checkout__card">
        <QrImage drawing={qr} label="QR code that opens this payment" />
        <div>
          <p className="home-checkout__amount">
            {paid} <span>{EXAMPLE_REQUEST.asset}</span>
          </p>
          <p className="home-coin">
            <ChainMark networkName={EXAMPLE_PAYMENT.networkName} /> {EXAMPLE_PAYMENT.networkName}
          </p>
          <p className="home-checkout__state">Waiting for your payment</p>
        </div>
      </div>
    </div>
  );
}
