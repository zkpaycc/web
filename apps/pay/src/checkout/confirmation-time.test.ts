import { describe, expect, it } from 'vitest';
import { PAY_REGISTRY } from '../registry.ts';
import { confirmationTimeOn, formatStopwatch } from './confirmation-time.ts';

describe('confirmationTimeOn', () => {
  it.each([
    ['Ethereum', 'minuteOrTwo'],
    ['Ethereum Sepolia', 'minuteOrTwo'],
    ['Base', 'seconds'],
    ['Base Sepolia', 'seconds'],
    ['BNB Smart Chain', 'seconds'],
    ['BNB Smart Chain Testnet', 'seconds'],
    ['Solana', 'seconds'],
    ['Solana Devnet', 'seconds'],
    ['Sui', 'seconds'],
    ['Sui Testnet', 'seconds'],
  ])('maps %s from estimatedSeconds to %s', (name, time) => {
    const network = PAY_REGISTRY.listNetworks().find((listed) => listed.name === name);

    expect(network && confirmationTimeOn(network)).toBe(time);
  });

  it('returns undefined when estimatedSeconds is missing', () => {
    expect(confirmationTimeOn({ finality: { kind: 'tag', value: 'finalized', reorgWindow: 30 } })).toBeUndefined();
  });

  it('returns upToTwentyMinutes when estimatedSeconds exceeds 180', () => {
    expect(
      confirmationTimeOn({
        finality: { kind: 'depth', value: 64, reorgWindow: 64, blockTimeMs: 12000, estimatedSeconds: 768 },
      }),
    ).toBe('upToTwentyMinutes');
  });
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
