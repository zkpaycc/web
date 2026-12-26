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
  id: 'zkpay1qgqszqcpfg6pf08exc5myctatnpvvf87x0a0wxkj0fr8v9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd3627ehlpggldhwt28aa04udl8qy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqjx8mgc',
  networkName: 'Base Sepolia',
};
