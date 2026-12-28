import { RowHead, TextTable } from '@zkpay/site';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { CoinName, NetworkName } from '../names.tsx';
import { listNetworkFacts } from '../networks.ts';
import { Section } from './Section.tsx';

const networks = listNetworkFacts().filter(({ isTestnet }) => !isTestnet);
const coins = new Set(networks.flatMap((network) => network.coins.map(({ symbol }) => symbol)));

export function Coverage() {
  return (
    <Section
      title={`${String(coins.size)} coins on ${String(networks.length)} networks`}
      lead="The test networks are open now, with fewer coins. The main networks open after the contract audits."
    >
      <TextTable label="Coins on each network" columns={['Network', 'Coins']}>
        {networks.map((network) => (
          <TableRow key={network.name}>
            <RowHead>
              <NetworkName>{network.name}</NetworkName>
            </RowHead>
            <TableCell>
              <span className="flex flex-wrap gap-2">
                {network.coins.map(({ symbol }) => (
                  <span
                    key={symbol}
                    className="inline-flex items-center rounded-full border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground"
                  >
                    <CoinName>{symbol}</CoinName>
                  </span>
                ))}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TextTable>
      <p>
        <a className={STANDALONE_LINK_CLASSES} href="/networks">
          See what is open, and how much our bot waits for
        </a>
      </p>
    </Section>
  );
}
