import { formatExactDecimal } from '@zkpay/i18n';
import { Heading, RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { DOLLAR_COINS } from '@zkpay/ui/lib/suggested-amount';
import { DOCS_URL } from './links.ts';
import { NetworkName } from './names.tsx';
import { listNetworkFacts, type Coin, type NetworkFacts } from './networks.ts';

function formatMinimum({ minimum, decimals }: Coin): string {
  return formatExactDecimal(minimum, decimals);
}

function NetworkTable({ label, networks }: { readonly label: string; readonly networks: readonly NetworkFacts[] }) {
  return (
    <TextTable label={label} columns={['Network', ...DOLLAR_COINS, 'Its own coin']} hasFigures>
      {networks.map((network) => (
        <TableRow key={network.name}>
          <RowHead>
            <NetworkName>{network.name}</NetworkName>
          </RowHead>
          {DOLLAR_COINS.map((dollar) => {
            const coin = network.coins.find(({ symbol }) => symbol === dollar);
            return <TableCell key={dollar}>{coin === undefined ? 'No' : formatMinimum(coin)}</TableCell>;
          })}
          <TableCell className="@xs:whitespace-nowrap">
            {network.coins
              .filter(({ symbol }) => !DOLLAR_COINS.includes(symbol))
              .map((coin) => `${formatMinimum(coin)} ${coin.symbol}`)
              .join(', ')}
          </TableCell>
        </TableRow>
      ))}
    </TextTable>
  );
}

export function NetworksOpening() {
  return (
    <>
      <h1>Networks and coins</h1>
      <p>
        Where you can take payments, and how much our bot waits for before it forwards the money. A smaller payment
        stays at its address until more arrives there, or until <a href={`${DOCS_URL}/recovery`}>you forward it</a>.
      </p>
    </>
  );
}

export function Networks() {
  const networks = listNetworkFacts();
  return (
    <>
      <Heading title="Open today" />
      <p>
        These are testnets. Their coins are worth nothing, there is no USDT, and payments{' '}
        <a href={`${DOCS_URL}/testing#how-long-a-confirmation-takes`}>confirm faster</a> than they will on Ethereum and
        Base. Everything else works as it will with real money.
      </p>
      <NetworkTable label="Networks that are open" networks={networks.filter(({ isOpen }) => isOpen)} />
      <p>
        To pay your own test payment you need test coins. <a href="https://faucet.circle.com">Circle gives out test USDC</a>{' '}
        for free, 20 at a time, so create the payment for 20 USDC or less. You also need a little of the network&apos;s
        own test coin for the network fee.
      </p>

      <Heading title="Coming soon" />
      <p>
        These are the mainnets, where the money is real. On BNB Smart Chain, USDC and USDT are Binance&apos;s versions
        of the coins, not the ones that Circle and Tether issue themselves.
      </p>
      <NetworkTable label="Networks that are not open yet" networks={networks.filter(({ isOpen }) => !isOpen)} />

      <Heading title="Other coins and networks" />
      <p>
        A coin that isn&apos;t in these tables stays at the payment address until you forward it yourself. The API and
        the SDK refuse to create a payment for a network that is not open.
      </p>
    </>
  );
}
