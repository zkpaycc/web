import { describe, expect, it } from 'vitest';
import { PAY_REGISTRY } from '../registry.ts';
import { confirmationTimeOn, formatStopwatch } from './confirmation-time.ts';

describe('confirmationTimeOn', () => {
  it.each([
    ['Ethereum', 'upToTwentyMinutes'],
    ['Base', 'minuteOrTwo'],
    ['Solana', 'seconds'],
    ['Sui', 'seconds'],
  ])('knows how long %s takes', (name, time) => {
    const network = PAY_REGISTRY.listNetworks().find((listed) => listed.name === name);

    expect(network && confirmationTimeOn(network)).toBe(time);
  });

  it.each(['BNB Smart Chain', 'Ethereum Sepolia'])(
    'does not give %s the long wait of Ethereum, which has the same finality rule',
    (name) => {
      const network = PAY_REGISTRY.listNetworks().find((listed) => listed.name === name);

      expect(network?.finality).toMatchObject({ kind: 'tag', value: 'finalized' });
      expect(network && confirmationTimeOn(network)).toBeUndefined();
    },
  );
});

describe('formatStopwatch', () => {
  it.each([
    [0, '0:00'],
    [59, '0:59'],
    [60, '1:00'],
    [845, '14:05'],
  ])('shows %i seconds as %s', (seconds, shown) => {
    expect(formatStopwatch(seconds)).toBe(shown);
  });
});
