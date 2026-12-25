import { mintId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildActiveSnapshot } from '../../../test/chain-fixtures.ts';
import { exportCsv, exportJson, importWatchList } from './watch-files.ts';
import { listWatchEntries, removeWatchEntry, watchPayment } from './watch-store.ts';

const [FIRST, SECOND] = ['1', '2'];

describe('the files of the watch list', () => {
  let first: string;
  let second: string;

  beforeAll(async () => {
    const mint = async (amount: string | undefined): Promise<string> => {
      const { id } = await mintId(
        { network: 'eip155:8453', asset: 'eip155:8453/slip44:60', ...(amount === undefined ? {} : { amount }) },
        { destination: '0x1111111111111111111111111111111111111111', snapshot: buildActiveSnapshot() },
      );
      return id;
    };
    [first, second] = await Promise.all([mint(FIRST), mint(SECOND)]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    for (const { key } of await listWatchEntries()) await removeWatchEntry(key);
  });

  const listed = async (): Promise<ReadonlyMap<string, string | undefined>> =>
    new Map((await listWatchEntries()).map(({ id, label }) => [id, label]));

  describe('importWatchList', () => {
    it('reads the ids.jsonl of a recovery kit, with its reference ids as labels', async () => {
      const kit = [{ id: first, reference_id: 'order-1' }, { id: second, label: 'Second' }];

      const report = await importWatchList(kit.map((line) => JSON.stringify(line)).join('\n') + '\n');

      expect(report).toEqual({ kind: 'imported', added: 2, known: 0, refused: [] });
      expect(await listed()).toEqual(new Map([[first, 'order-1'], [second, 'Second']]));
      expect((await listWatchEntries()).map(({ source }) => source)).toEqual(['kit', 'kit']);
    });

    it('takes a recovery kit with a single payment for a kit, although it is valid JSON', async () => {
      const report = await importWatchList(JSON.stringify({ id: first }));

      expect(report).toMatchObject({ kind: 'imported', added: 1 });
      expect((await listWatchEntries()).map(({ source }) => source)).toEqual(['kit']);
    });

    it.each([
      ['a byte order mark and an upper-case header', (id: string) => `\uFEFF ID ,Label\r\n${id},Sale\r\n`, 'Sale'],
      ['commas, quotes and a line break in a label', (id: string) => `label,id\n"Sale, ""big""\nof May",${id}\n`, 'Sale, "big"\nof May'],
      ['other columns', (id: string) => `created,id,label,note\n2026,${id},Sale,x\n`, 'Sale'],
      ['no labels', (id: string) => `id\n${id}`, undefined],
    ])('reads a CSV file with %s', async (_what, write, label) => {
      expect(await importWatchList(write(first))).toEqual({ kind: 'imported', added: 1, known: 0, refused: [] });
      expect(await listed()).toEqual(new Map([[first, label]]));
    });

    it('takes payment links and ids in upper case too', async () => {
      const report = await importWatchList(`id\nhttps://pay.zkpay.cc/p/${first}\n${second.toUpperCase()}\n`);

      expect(report).toEqual({ kind: 'imported', added: 2, known: 0, refused: [] });
      expect([...(await listed()).keys()].sort()).toEqual([first, second].sort());
    });

    it('gives every payment its own time, so that the list keeps the order of the file on a slow device too', async () => {
      const start = Date.now();
      let elapsed = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => start + elapsed++);

      await importWatchList(`id\n${second}\n${first}\n`);

      const [upper, lower] = await listWatchEntries();
      expect([upper?.id, lower?.id]).toEqual([second, first]);
      expect(upper?.addedAt).toBeGreaterThan(lower?.addedAt ?? Number.POSITIVE_INFINITY);
    });

    it('keeps an entry that is already there, and the first of two in the same file', async () => {
      await watchPayment(first, { label: 'Mine', source: 'record' });

      const report = await importWatchList(`id,label\n${first},Theirs\n${second},One\n${second},Two\n`);

      expect(report).toEqual({ kind: 'imported', added: 1, known: 2, refused: [] });
      expect(await listed()).toEqual(new Map([[first, 'Mine'], [second, 'One']]));
    });

    it('names each line that it refuses, and takes the others', async () => {
      const damaged = `${first.slice(0, -1)}${first.endsWith('q') ? 'p' : 'q'}`;

      const report = await importWatchList(`id,label\n${damaged},a\n"","multi\nline"\n${second},b\nhello,c\n`);

      expect(report).toEqual({
        kind: 'imported',
        added: 1,
        known: 0,
        refused: [
          { line: 2, problem: 'damaged' },
          { line: 3, problem: 'no_id' },
          { line: 6, problem: 'no_id' },
        ],
      });
    });

    it('counts the lines of a recovery kit like the file does', async () => {
      const report = await importWatchList(`${JSON.stringify({ id: first })}\n\n{"id": 5}\nnot json\n`);

      expect(report).toMatchObject({ added: 1, refused: [{ line: 3, problem: 'no_id' }, { line: 4, problem: 'no_id' }] });
    });

    it.each([
      ['newer', 'an export of a newer page', '{"version":2,"items":[]}'],
      ['unreadable', 'an export without its items', '{"version":1}'],
      ['unreadable', 'a cut off JSON file', '{\n  "version": 1,\n  "items": ['],
      ['unreadable', 'a CSV file without an id column', 'ref,label\n7W301-Z651K,a'],
      ['unreadable', 'an empty file', ' \n'],
      ['too_many', 'more than 5,000 rows', `id\n${'x\n'.repeat(5001)}`],
      ['too_big', 'more than 5 MB', 'x'.repeat(5 * 1024 * 1024 + 1)],
    ])('refuses the whole file with "%s" for %s', async (problem, _what, text) => {
      expect(await importWatchList(text)).toEqual({ kind: 'refused', problem });
      expect(await listWatchEntries()).toEqual([]);
    });
  });

  it.each([
    ['JSON', exportJson],
    ['CSV', exportCsv],
  ])('exports the list as %s that it can read again', async (_format, write) => {
    await watchPayment(first, { label: 'Sale, "big"', source: 'record' });
    await watchPayment(second, { source: 'record' });
    const before = await listed();
    const file = write(await listWatchEntries());
    for (const { key } of await listWatchEntries()) await removeWatchEntry(key);

    expect(await importWatchList(file)).toEqual({ kind: 'imported', added: 2, known: 0, refused: [] });
    expect(await listed()).toEqual(before);
  });
});

describe('watchPayment', () => {
  it('only changes the label of a payment that is already on the list', async () => {
    const { id } = await mintId(
      { network: 'eip155:8453', asset: 'eip155:8453/slip44:60' },
      { destination: '0x1111111111111111111111111111111111111111', snapshot: buildActiveSnapshot() },
    );
    const first = await watchPayment(id, { label: 'Old', source: 'kit' });

    expect(await watchPayment(id, { source: 'record' })).toEqual(first);
    expect(await watchPayment(id, { label: '  New ', source: 'record' })).toEqual({ ...first, label: 'New' });
    expect(await listWatchEntries()).toHaveLength(1);
    await removeWatchEntry(first.key);
  });
});
