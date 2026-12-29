import { RowHead, TextTable } from '@zkpay/site';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { Fragment } from 'react';
import { CoinName, NetworkName } from '../names.tsx';
import { countCoins, listMainnets } from '../networks.ts';
import { Section } from './Section.tsx';

const networks = listMainnets();

export function Coverage() {
  return (
    <Section
      title={`${String(countCoins(networks))} coins on ${String(networks.length)} networks`}
      lead="The testnets are open now, with fewer coins. Mainnet is coming soon."
    >
      <TextTable label="Coins on each network" columns={['Network', 'Coins']}>
        {networks.map((network) => (
          <TableRow key={network.name}>
            <RowHead>
              <NetworkName>{network.name}</NetworkName>
            </RowHead>
            <TableCell>
              <span className="flex flex-wrap gap-2">
                {network.coins.map(({ symbol }, index) => (
                  <Fragment key={symbol}>
                    {index > 0 && <span className="sr-only">, </span>}
                    <span className="inline-flex items-center rounded-full border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                      <CoinName>{symbol}</CoinName>
                    </span>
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
