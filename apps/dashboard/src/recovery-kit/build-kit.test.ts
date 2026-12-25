import { sha256, stringToHex } from 'viem';
import { describe, expect, it } from 'vitest';
import { buildRecoveryKit, type RecoveryKit } from './build-kit.ts';
import type { KitRow } from './load-payments.ts';

const FACTS = {
  merchant: 'Acme Goods',
  payHost: 'pay.example.com',
  madeAt: new Date('2026-12-20T10:00:00Z'),
};

/** What the explorer takes in one file. */
const MOST_LINES = 5_000;
const MOST_BYTES = 5 * 1024 * 1024;

interface Manifest {
  readonly count: number;
  readonly files: Readonly<Record<string, { readonly sha256: string; readonly bytes: number }>>;
}

function rows(count: number): readonly KitRow[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `zkp${String(index).padStart(150, '0')}`,
    digest: 'd'.repeat(64),
    ref: 'k7mq2xj4ph8d3wn5',
    network: 'eip155:8453',
    asset: `eip155:8453/erc20:0x${'8'.repeat(40)}`,
    deposit_address: `0x${'1'.repeat(40)}`,
    destination: `eip155:8453:0x${'2'.repeat(40)}`,
    reference_id: `order-${String(index)}`.padEnd(128, 'x'),
    created_at: '2026-12-18T14:00:00Z',
  }));
}

function textOf(kit: RecoveryKit, name: string): Promise<string> {
  return kit.files.find((file) => file.name === name)?.content.text() ?? Promise.resolve('');
}

async function listsOf(kit: RecoveryKit): Promise<readonly string[]> {
  const names = kit.files.map(({ name }) => name).filter((name) => name.endsWith('.jsonl'));
  return Promise.all(names.map((name) => textOf(kit, name)));
}

describe('buildRecoveryKit', () => {
  it('keeps every payment, one on each line', async () => {
    const payments = rows(3);

    const kit = await buildRecoveryKit(payments, FACTS);

    const lines = (await textOf(kit, 'ids.jsonl')).trimEnd().split('\n');
    expect(lines.map((line) => JSON.parse(line) as KitRow)).toEqual(payments);
    expect(kit.count).toBe(3);
  });

  it('splits a long list into files that the explorer can import', async () => {
    const payments = rows(9_001);

    const kit = await buildRecoveryKit(payments, FACTS);

    const lists = await listsOf(kit);
    const ids = lists.flatMap((list) =>
      list
        .trimEnd()
        .split('\n')
        .map((line) => (JSON.parse(line) as KitRow).id),
    );
    expect(kit.files.map(({ name }) => name)).toEqual([
      'ids.jsonl',
      'ids-2.jsonl',
      'ids-3.jsonl',
      'recover.md',
      'MANIFEST.json',
    ]);
    expect(ids).toEqual(payments.map(({ id }) => id));
    for (const list of lists) {
      expect(list.split('\n').length).toBeLessThanOrEqual(MOST_LINES);
      expect(new TextEncoder().encode(list).length).toBeLessThanOrEqual(MOST_BYTES);
    }
  });

  it('names the size and the fingerprint of every other file', async () => {
    const kit = await buildRecoveryKit(rows(2), FACTS);

    const { files, ...facts } = JSON.parse(await textOf(kit, 'MANIFEST.json')) as Manifest;

    expect(facts).toEqual({
      version: 1,
      generated_at: '2026-12-20T10:00:00.000Z',
      merchant: 'Acme Goods',
      count: 2,
    });
    expect(Object.keys(files)).toEqual(['ids.jsonl', 'recover.md']);
    for (const [name, { sha256: found, bytes }] of Object.entries(files)) {
      const text = await textOf(kit, name);
      expect(`0x${found}`).toBe(sha256(stringToHex(text)));
      expect(bytes).toBe(new TextEncoder().encode(text).length);
    }
  });

  it('explains how to get the money without zkpay', async () => {
    const guide = await textOf(await buildRecoveryKit(rows(4_001), FACTS), 'recover.md');

    expect(guide).toContain('https://pay.example.com/x?mode=merchant');
    expect(guide).toContain('Import ids.jsonl, ids-2.jsonl into the watch list.');
    expect(guide).toMatch(/npx zkpay-recover@\d+\.\d+\.\d+ sweep <id> --rpc <RPC_URL>/);
  });

  it('is complete for a merchant without payments too', async () => {
    const kit = await buildRecoveryKit([], FACTS);

    expect(await textOf(kit, 'ids.jsonl')).toBe('');
    expect(kit.files.map(({ name }) => name)).toEqual(['ids.jsonl', 'recover.md', 'MANIFEST.json']);
  });
});
