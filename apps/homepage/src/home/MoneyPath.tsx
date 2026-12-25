import type { ReactElement } from 'react';
import { HALF_PATH, HALF_TURN } from '@zkpay/ui';
import { splitUsdc } from '../amounts.ts';
import { EXAMPLE_REQUEST } from '../example-payment.ts';

const { paid, fee, received } = splitUsdc(BigInt(EXAMPLE_REQUEST.amount));

/**
 * The logo as a diagram: the customer on one side, the merchant on the other, and an open path between them.
 * It is ten times as large, because browsers space letters for tiny text when a font is one unit high.
 */
function TwoHalves(): ReactElement {
  return (
    <svg
      className="home-halves"
      viewBox="0 0 320 320"
      role="img"
      aria-label={`Your customer pays ${paid} USDC and you get ${received} USDC.`}
    >
      <g transform="scale(10)">
        <path d={HALF_PATH} />
        <path d={HALF_PATH} transform={HALF_TURN} />
        <path className="home-halves__route" d="M0 8h22.67L9.33 24H32" pathLength="1" />
      </g>
      <g className="home-halves__label">
        <text x="17" y="129">
          Your customer pays
        </text>
        <text className="home-halves__amount" x="16" y="163">
          {paid}
        </text>
      </g>
      <g className="home-halves__label" textAnchor="end">
        <text x="303" y="171">
          You get
        </text>
        <text className="home-halves__amount" x="304" y="205">
          {received}
        </text>
      </g>
    </svg>
  );
}

export function MoneyPath(): ReactElement {
  return (
    <section className="home-band" data-theme="dark">
      <div className="home-container home-band__grid">
        <div>
          <h2>Your money never passes through us.</h2>
          <ol className="home-steps">
            <li>
              <strong>Your customer pays {paid} USDC.</strong> They send a normal transfer, from their wallet or an
              exchange, to an address made for this one payment.
            </li>
            <li>
              <strong>Our bot calls the contract</strong> and pays the network fee. It can&apos;t change where the
              money goes, and anyone else can make the same call.
            </li>
            <li>
              <strong>The contract pays you {received} USDC,</strong> and zkpay its 0.5% fee of {fee} USDC, in the same
              transaction. That is all the contract can do.
            </li>
          </ol>
        </div>
        <TwoHalves />
      </div>
    </section>
  );
}
