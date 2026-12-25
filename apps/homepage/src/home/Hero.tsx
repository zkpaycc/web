import type { ReactElement } from 'react';
import { AGENT_PROMPT, Code, DESCRIPTION } from '@zkpay/site';
import { Actions } from '../Actions.tsx';
import { CREATE_COMMAND } from '../example-payment.ts';
import { CREATE_PAYMENT_URL, DOCS_URL } from '../links.ts';
import { Checkout } from './Checkout.tsx';

function ByHand(): ReactElement {
  return (
    <>
      <ol className="home-steps">
        <li>
          Open <a href={CREATE_PAYMENT_URL}>the payment page</a>, then choose a network, a coin and an amount.
        </li>
        <li>Enter the address of your own wallet, not one from an exchange, and create the link.</li>
        <li>Register the link, so that the money is forwarded to you automatically.</li>
        <li>Send it to your customer, or show them the QR code.</li>
      </ol>
      <p>They pay, and the money arrives in your wallet. You need no account and no code.</p>
    </>
  );
}

function InCode(): ReactElement {
  return (
    <>
      <Code language="sh">{CREATE_COMMAND}</Code>
      <p>
        This request works as it is. Put your own wallet address in, then read <a href={DOCS_URL}>the first guide</a>.
      </p>
    </>
  );
}

function ByAnAgent(): ReactElement {
  return (
    <>
      <Code language="text">{AGENT_PROMPT}</Code>
      <p>
        Paste it into your coding agent. The docs say <a href={`${DOCS_URL}/agents`}>what to check afterwards</a>.
      </p>
    </>
  );
}

const WAYS = [
  { id: 'hand', title: 'By hand', content: <ByHand /> },
  { id: 'code', title: 'In code', content: <InCode /> },
  { id: 'agent', title: 'By an agent', content: <ByAnAgent /> },
];

function WaysToCreate(): ReactElement {
  return (
    <section className="zk-card zk-card--elevated home-ways" aria-labelledby="ways">
      <h2 id="ways">One payment, three ways to make it</h2>
      <fieldset className="home-ways__tabs">
        <legend className="zk-sr-only">How do you want to make it?</legend>
        {WAYS.map(({ id, title }, index) => (
          <label key={id}>
            <input type="radio" name="way" value={id} defaultChecked={index === 0} />
            {title}
          </label>
        ))}
      </fieldset>
      <div className="home-ways__panels">
        {WAYS.map(({ id, title, content }) => (
          <div key={id} className="home-way" data-way={id}>
            <h3 className="zk-sr-only">{title}</h3>
            {content}
          </div>
        ))}
      </div>
      <Checkout />
    </section>
  );
}

export function Hero(): ReactElement {
  return (
    <div className="home-container home-hero">
      <div>
        <h1>Get paid in crypto, straight to your own wallet.</h1>
        <p className="home-lead">{DESCRIPTION} The fee is 0.5%.</p>
        <Actions />
        <p className="home-status">Test networks are open. Mainnets open after the contract audits.</p>
      </div>
      <WaysToCreate />
    </div>
  );
}
