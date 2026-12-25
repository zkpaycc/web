import type { ReactElement } from 'react';
import { formatExactDecimal } from '@zkpay/i18n';
import { DOLLAR_COINS, Table } from '@zkpay/ui';
import { DOCS_URL } from './links.ts';
import { listNetworkFacts, type Coin, type NetworkFacts } from './networks.ts';

function formatMinimum({ minimum, decimals }: Coin): string {
  return formatExactDecimal(minimum, decimals);
}

function NetworkTable({ label, networks }: { readonly label: string; readonly networks: readonly NetworkFacts[] }): ReactElement {
  return (
    <Table label={label} columns={['Network', ...DOLLAR_COINS, 'Its own coin']}>
      {networks.map((network) => (
        <tr key={network.name}>
          <th scope="row">{network.name}</th>
          {DOLLAR_COINS.map((dollar) => {
            const coin = network.coins.find(({ symbol }) => symbol === dollar);
            return <td key={dollar}>{coin === undefined ? 'No' : formatMinimum(coin)}</td>;
          })}
          <td>
            {network.coins
              .filter(({ symbol }) => !DOLLAR_COINS.includes(symbol))
              .map((coin) => `${formatMinimum(coin)} ${coin.symbol}`)
              .join(', ')}
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function Networks(): ReactElement {
  const networks = listNetworkFacts();
  return (
    <>
      <h1>Networks and coins</h1>
      <p>
        Where you can take payments, and how much our bot waits for before it forwards the money. A smaller payment
        stays at its address until more arrives there, or until <a href={`${DOCS_URL}/recovery`}>you forward it</a>.
      </p>

      <h2>Open today</h2>
      <p>
        These are test networks. Their coins are worth nothing, and there is no USDT. Everything else works as it will
        with real money.
      </p>
      <NetworkTable label="Networks that are open" networks={networks.filter(({ isOpen }) => isOpen)} />
      <p>
        To pay your own test payment you need test coins. <a href="https://faucet.circle.com">Circle gives out test USDC</a>{' '}
        for free, 20 at a time, so create the payment for 20 USDC or less. You also need a little of the network&apos;s
        own test coin for the network fee.
      </p>

      <h2>Open after the audits</h2>
      <p>
        The money on these networks is real, so they open after the contract audits. On BNB Smart Chain, USDC and USDT
        are Binance&apos;s versions of the coins, not the ones that Circle and Tether issue themselves.
      </p>
      <NetworkTable label="Networks that are not open yet" networks={networks.filter(({ isOpen }) => !isOpen)} />

      <h2>Other coins and networks</h2>
      <p>
        A coin that isn&apos;t in these tables stays at the payment address until you forward it yourself. The API and
        the SDK refuse to create a payment for a network that is not open.
      </p>
    </>
  );
}
