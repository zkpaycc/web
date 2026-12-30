import { createRegistryClient, getSnapshot, isOpen, type Snapshot } from '@zkpay/registry';

export const DESCRIPTION =
  'zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.';

export const AGENT_PROMPT = `Add crypto payments to this project with zkpay.

First read https://docs.zkpay.cc/llms.txt and the pages it lists that you need.
Use @zkpay/sdk and a test network. Do not write your own signing or address code.
Ask me for the wallet address that should get the money, and show it to me again when you are done.
Never ask me for a private key or a seed phrase. zkpay does not need one.`;

export function openNetworkNames(snapshot: Snapshot = getSnapshot()): string {
  const open = createRegistryClient(snapshot).listNetworks({ deployment: isOpen });
  return new Intl.ListFormat('en-GB').format(open.map(({ name }) => name));
}

export const AGENT_NOTES = [
  `The networks open today are ${openNetworkNames()}. The API refuses the others.`,
  'Amounts are strings of digits in the smallest unit of the coin: 10 USDC on Base is "10000000". Never send a decimal point or a JavaScript number.',
  'There are no orders, invoices or customers in the API. Create a payment for each order.',
  'With an API key, your server calls `createPayment` without `destination` and your account uses its active destination from the dashboard (passing `destination` with an API key is rejected with `409 destination_managed_by_account`). Without an API key, pass `destination` on each `createPayment`; the SDK creates the payment id locally and checks every answer against it. With plain HTTP, check that `destination` in the answer ends with the wallet address you sent before you show the payment to anyone. Ignore upper and lower case in an address that starts with `0x`, and in no other. That finds mistakes. To be safe even if somebody breaks into zkpay, decode the id too: https://docs.zkpay.cc/verify-ids',
  'Save the payment id with the order before you show the payment. Ship when `isPaid` is true for the payment in a verified `payment.confirmed` webhook, or for the one you asked the API for by that id. Never ship because the browser came back from checkout.',
  '`payment.confirmed` without `isPaid` is not enough. A payment without an amount, or one that can be paid many times, sends it for every transfer, however small. `isPaid` is always false there, so add up the transfers yourself.',
  'A valid webhook signature is not enough either, because anyone can create a payment to your wallet. Check that you saved the payment id yourself.',
  'zkpay needs a wallet address and never a private key or a seed phrase. Do not ask for one.',
];
