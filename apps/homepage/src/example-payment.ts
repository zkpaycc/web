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

/** The payment that the live API made from that command, so its checkout page works. */
export const EXAMPLE_PAYMENT = {
  id: 'zkpay1qgqszqcpfg6pgu3xvc4l7p60pc3mrtuk6tylzqvjr572v9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zydyukf5khgsy3zxh48slet8l24gqy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqcf69ce',
  networkName: 'Base Sepolia',
};
