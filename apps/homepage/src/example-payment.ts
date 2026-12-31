import { PAY_URL } from './links.ts';

export const EXAMPLE_REQUEST = {
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
  destination: '0x1111111111111111111111111111111111111111',
};

/** The live API knows this payment, so its checkout page works. */
export const EXAMPLE_PAYMENT = {
  id: 'zkpay1qgqszqcpfg6pfnsqyu0sgwy7dgsty28mws8wn4w8730tq9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd3627ehlpggldhwt28aa04udl8qy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqfgn0wj',
  networkName: 'Base Sepolia',
};

export const CHECKOUT_URL = `${PAY_URL}/p/${EXAMPLE_PAYMENT.id}`;
