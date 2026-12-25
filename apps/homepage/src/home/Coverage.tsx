import type { ReactElement } from 'react';
import { AssetMark, ChainMark } from '@zkpay/ui';
import { listNetworkFacts } from '../networks.ts';
import { Section } from './Section.tsx';

const networks = listNetworkFacts().filter(({ isTestnet }) => !isTestnet);
const coins = new Set(networks.flatMap((network) => network.coins.map(({ symbol }) => symbol)));

export function Coverage(): ReactElement {
  return (
    <Section
      title={`${String(coins.size)} coins on ${String(networks.length)} networks`}
      lead="The test networks are open now, with fewer coins. The main networks open after the contract audits."
    >
      <table className="home-coverage">
        <thead>
          <tr>
            <th scope="col">Network</th>
            <th scope="col">Coins</th>
          </tr>
        </thead>
        <tbody>
          {networks.map((network) => (
            <tr key={network.name}>
              <th scope="row">
                <span className="home-coin">
                  <ChainMark networkName={network.name} /> {network.name}
                </span>
              </th>
              <td>
                {network.coins.map(({ symbol }) => (
                  <span key={symbol} className="home-coin">
                    <AssetMark symbol={symbol} /> {symbol}{' '}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <a href="/networks">See what is open, and how much our bot waits for</a>
      </p>
    </Section>
  );
}
