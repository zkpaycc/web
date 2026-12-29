import { PAY_URL } from './links.ts';

export const EXAMPLE_REQUEST = {
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
  destination: '0x1111111111111111111111111111111111111111',
};

/** Its checkout page is only complete when the live API knows this payment. */
export const EXAMPLE_PAYMENT = {
  id: 'zkpay1qgqszqcpfg6pgs343k6zu7tghlntnr83mmjga6xkcyqlw9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd3627ehlpggldhwt28aa04udl8qy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqamuucx',
  address: '0xB20Ef9B74Ce4FE638D368ab05D6cCF42F124C787',
  networkName: 'Base Sepolia',
};

export const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
