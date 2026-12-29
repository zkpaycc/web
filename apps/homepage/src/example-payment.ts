import { PAY_URL } from './links.ts';

export const EXAMPLE_REQUEST = {
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
  destination: '0x1111111111111111111111111111111111111111',
};

export const CREATE_COMMAND = [
  'curl https://api.zkpay.cc/v2/payments \\',
  '  -H "Content-Type: application/json" \\',
  `  -d '${JSON.stringify(EXAMPLE_REQUEST, null, 2).replaceAll('\n', '\n  ')}'`,
].join('\n');

/** A payment as that command makes it. The live API knows it, so its checkout page works. */
export const EXAMPLE_PAYMENT = {
  id: 'zkpay1qgqszqcpfg6pgs343k6zu7tghlntnr83mmjga6xkcyqlw9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd3627ehlpggldhwt28aa04udl8qy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqamuucx',
  address: '0xB20Ef9B74Ce4FE638D368ab05D6cCF42F124C787',
  networkName: 'Base Sepolia',
};

export const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
