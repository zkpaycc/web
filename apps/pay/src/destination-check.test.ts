import { describe, expect, it, vi } from 'vitest';
import { SILENT_READER, createEip155FixtureReader } from '../test/chain-fixtures.ts';
import { mint, termsOf } from '../test/payments.ts';
import { checkDestination } from './destination-check.ts';

async function check(...readers: readonly unknown[]) {
  const { id } = await mint();
  const { adapter, decoded } = termsOf(id);
  const { destination, networkRef } = decoded.fields;
  const sources = readers.map((reader, index) => ({ url: `https://${String(index)}.example`, host: `${String(index)}.example`, reader }));
  return checkDestination({ adapter, destination, networkRef }, sources);
}

describe('checkDestination', () => {
  it('knows that the recipient can take the money', async () => {
    expect(await check(createEip155FixtureReader())).toEqual({ status: 'accepted' });
  });

  it('knows why the recipient cannot', async () => {
    const refusing = { ...createEip155FixtureReader(), call: () => Promise.resolve(Uint8Array.of(0)) };

    expect(await check(refusing)).toEqual({ status: 'refused', code: 'destination_rejects_native' });
  });

  it('asks the next source when one refuses to try it', async () => {
    const call = vi.fn(() => Promise.reject(new Error('state overrides are not supported')));

    expect(await check({ ...createEip155FixtureReader(), call }, createEip155FixtureReader())).toEqual({ status: 'accepted' });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('has no answer when nobody could try it', async () => {
    expect(await check(SILENT_READER, SILENT_READER)).toBeUndefined();
    expect(await check()).toBeUndefined();
  });
});
