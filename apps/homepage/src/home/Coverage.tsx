import { RowHead, TextTable } from '@zkpay/site';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { Fragment } from 'react';
import { CoinName, NetworkName } from '../names.tsx';
import { listNetworkFacts } from '../networks.ts';
import { Section } from './Section.tsx';

const networks = listNetworkFacts().filter(({ isTestnet }) => !isTestnet);
const coins = new Set(networks.flatMap((network) => network.coins.map(({ symbol }) => symbol)));

export function Coverage() {
  return (
    <Section
      title={`${String(coins.size)} coins on ${String(networks.length)} networks`}
      lead="The testnets are open now, with fewer coins. Mainnet is coming soon."
    >
      <TextTable label="Coins on each network" columns={['Network', 'Coins']}>
        {networks.map((network) => (
          <TableRow key={network.name} className="sm:text-base">
            <RowHead className="sm:text-base">
              <NetworkName>{network.name}</NetworkName>
            </RowHead>
            <TableCell>
              <span className="flex flex-wrap gap-x-6 gap-y-2">
                {network.coins.map(({ symbol }, index) => (
                  <Fragment key={symbol}>
                    {index > 0 && <span className="sr-only">, </span>}
                    <CoinName>{symbol}</CoinName>
                  </Fragment>
                ))}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TextTable>
      <p>
        <a className={STANDALONE_LINK_CLASSES} href="/networks">
          See which networks are open
        </a>
      </p>
    </Section>
  );
}
