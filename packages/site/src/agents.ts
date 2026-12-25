import { getSnapshot } from '@zkpay/registry';

export const DESCRIPTION =
  'zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.';

export const AGENT_PROMPT = `Add crypto payments to this project with zkpay.

First read https://docs.zkpay.cc/llms.txt and the pages it lists that you need.
Use @zkpay/sdk and a test network. Do not write your own signing or address code.
Ask me for the wallet address that should get the money, and show it to me again when you are done.
Never ask me for a private key or a seed phrase. zkpay does not need one.`;

function openNetworkNames(): string {
  const { networks, schemeDeployments } = getSnapshot();
  const open = new Set(
    schemeDeployments.filter(({ status }) => status === 'active').map(({ caip2 }) => caip2),
  );
  return new Intl.ListFormat('en-GB').format(
    networks.filter(({ caip2 }) => open.has(caip2)).map(({ name }) => name),
  );
}

/** What coding agents get wrong most easily. */
export const AGENT_NOTES = [
  `The networks open today are ${openNetworkNames()}. The API refuses the others.`,
  'Amounts are strings of digits in the smallest unit of the coin: 25 USDC on Base is "25000000". Never send a decimal point or a JavaScript number.',
  'A payment is the only thing you create. There are no orders, invoices or customers in the API.',
  'With the SDK, your server makes the payment id and checks every answer against it. With plain HTTP, check that `destination` in the answer ends with the wallet address you sent before you show the payment to anyone.',
  'Save the payment id with the order before you show the payment. Ship on a verified `payment.confirmed` webhook or when `isPaid` is true, never because the browser came back from checkout.',
  'A valid webhook signature is not enough, because anyone can create a payment to your wallet. Also check that you saved the payment id yourself.',
  'zkpay needs a wallet address and never a private key or a seed phrase. Do not ask for one.',
];
