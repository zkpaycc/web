import { formatExactDecimal } from '@zkpay/i18n';
import { RowHead, TextTable } from '@zkpay/site';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { DOLLAR_COINS } from '@zkpay/ui/lib/suggested-amount';
import { DOCS_URL } from './links.ts';
import { NetworkName } from './names.tsx';
import { countCoins, listMainnets, listNetworkFacts, type Coin, type NetworkFacts } from './networks.ts';
import type { TitledText } from './parts/Cards.tsx';
import { Container } from './parts/Container.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { Points } from './parts/Points.tsx';
import { SideBySide } from './parts/SideBySide.tsx';
import { Text } from './parts/Text.tsx';
import { TryIt } from './parts/TryIt.tsx';

const networks = listNetworkFacts();
const mainnets = listMainnets();

function formatMinimum({ minimum, decimals }: Coin): string {
  return formatExactDecimal(minimum, decimals);
}

interface NetworkTableProps {
  readonly label: string;
  readonly networks: readonly NetworkFacts[];
}

function NetworkTable({ label, networks: rows }: NetworkTableProps) {
  return (
    <Text
      of={
        <TextTable label={label} columns={['Network', ...DOLLAR_COINS, 'Its own coin']} hasFigures>
          {rows.map(({ name, coins }) => (
            <TableRow key={name}>
              <RowHead className="h-16 py-2 sm:text-base">
                <NetworkName>{name}</NetworkName>
              </RowHead>
              {DOLLAR_COINS.map((dollar) => {
                const coin = coins.find(({ symbol }) => symbol === dollar);
                return (
                  <TableCell key={dollar} className={coin === undefined ? 'text-muted-foreground' : 'font-medium'}>
                    {coin === undefined ? 'No' : formatMinimum(coin)}
                  </TableCell>
                );
              })}
              <TableCell className="font-medium @xs:whitespace-nowrap">
                {coins
                  .filter(({ symbol }) => !DOLLAR_COINS.includes(symbol))
                  .map((coin) => `${formatMinimum(coin)} ${coin.symbol}`)
                  .join(', ')}
              </TableCell>
            </TableRow>
          ))}
        </TextTable>
      }
    />
  );
}

const DETAILS: readonly TitledText[] = [
  {
    title: 'Test coins',
    text: (
      <p>
        To pay your own test payment you need test coins. <a href="https://faucet.circle.com">Circle gives out test USDC</a> for
        free, 20 at a time, so create the payment for 20 USDC or less. You also need a little of the network&apos;s own
        test coin for the network fee.
      </p>
    ),
  },
  {
    title: 'USDC and USDT on BNB Smart Chain',
    text: (
      <p>
        On BNB Smart Chain, USDC and USDT are Binance&apos;s versions of the coins, not the ones that Circle and Tether
        issue themselves.
      </p>
    ),
  },
  {
    title: 'Other coins',
    text: <p>A coin that isn&apos;t in these tables stays at the payment address until you forward it yourself.</p>,
  },
  {
    title: 'Networks that are not open',
    text: <p>The API and the SDK refuse to create a payment for a network that is not open.</p>,
  },
];

export function Networks() {
  return (
    <>
      <PageHead
        title={`${String(countCoins(mainnets))} coins on ${String(mainnets.length)} networks.`}
        lead={
          <p>
            Mainnet is coming soon, and only testnets are open today. The tables show how much our bot waits for before it calls the contract. A smaller payment stays at its
            address until more arrives there, or until <a href={`${DOCS_URL}/recovery`}>you forward it</a>.
          </p>
        }
      />
      <Container className="divide-y">
        <SideBySide
          title="Open today"
          aside={
            <Text
              of={
                <p>
                  These are testnets. Their coins are worth nothing, there is no USDT, and payments{' '}
                  <a href={`${DOCS_URL}/testing#how-long-a-confirmation-takes`}>confirm faster</a> than they will on
                  Ethereum and Base. Everything else works as it will with real money.
                </p>
              }
            />
          }
        >
          <NetworkTable label="Networks that are open" networks={networks.filter(({ isOpen }) => isOpen)} />
        </SideBySide>
        <SideBySide title="Coming soon" aside="These are the mainnets, where the money is real.">
          <NetworkTable label="Networks that are not open yet" networks={networks.filter(({ isOpen }) => !isOpen)} />
        </SideBySide>
        <SideBySide title="Good to know">
          <Points points={DETAILS} />
        </SideBySide>
      </Container>
      <TryIt />
    </>
  );
}
