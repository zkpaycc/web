import { describe, expect, it } from 'vitest';
import { PAY_REGISTRY } from '../registry.ts';
import { confirmationTimeOn, formatStopwatch } from './confirmation-time.ts';

describe('confirmationTimeOn', () => {
  it.each([
    ['Ethereum', 'upToTwentyMinutes'],
    ['Base', 'minuteOrTwo'],
    ['Solana', 'seconds'],
    ['Sui', 'seconds'],
  ])('knows the longest wait on %s', (name, time) => {
    const network = PAY_REGISTRY.listNetworks().find((listed) => listed.name === name);

    expect(network && confirmationTimeOn(network)).toBe(time);
  });

  it('has a time for every network in the registry', () => {
    const unknown = PAY_REGISTRY.listNetworks().filter((network) => confirmationTimeOn(network) === undefined);

    expect(unknown.map(({ name }) => name)).toEqual([]);
  });

  it('says nothing about a kind of finality that it does not know', () => {
    expect(confirmationTimeOn({ finality: { kind: 'solidified', value: 19, reorgWindow: 20 } })).toBeUndefined();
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
