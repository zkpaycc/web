import { RECOVER_CLI } from '@zkpay/ui/lib/recover-cli';
import type { KitRow } from './load-payments.ts';

export interface KitFile {
  readonly name: string;
  readonly content: Blob;
}

export interface RecoveryKit {
  readonly count: number;
  readonly files: readonly KitFile[];
}

export interface KitFacts {
  readonly merchant: string;
  readonly payHost: string;
  readonly madeAt: Date;
}

/** The explorer imports at most 5,000 lines or 5 MB from one file. */
const ROWS_PER_FILE = 4_000;

export async function buildRecoveryKit(
  rows: readonly KitRow[],
  { merchant, payHost, madeAt }: KitFacts,
): Promise<RecoveryKit> {
  const lists = inFiles(rows);
  const guide = textFile('recover.md', guideFor({ merchant, payHost, madeAt }, rows.length, lists));
  const files = [...lists, guide];
  const manifest = {
    version: 1,
    generated_at: madeAt.toISOString(),
    merchant,
    count: rows.length,
    files: Object.fromEntries(
      await Promise.all(files.map(async (file) => [file.name, await fingerprint(file)] as const)),
    ),
  };
  return {
    count: rows.length,
    files: [...files, textFile('MANIFEST.json', `${JSON.stringify(manifest, null, 2)}\n`)],
  };
}

function inFiles(rows: readonly KitRow[]): readonly KitFile[] {
  const count = Math.max(1, Math.ceil(rows.length / ROWS_PER_FILE));
  return Array.from({ length: count }, (_, index) => {
    const part = rows.slice(index * ROWS_PER_FILE, (index + 1) * ROWS_PER_FILE);
    const name = index === 0 ? 'ids.jsonl' : `ids-${String(index + 1)}.jsonl`;
    return textFile(name, part.map((row) => `${JSON.stringify(row)}\n`).join(''));
  });
}

function textFile(name: string, text: string): KitFile {
  return { name, content: new Blob([text], { type: 'text/plain' }) };
}

async function fingerprint({ content }: KitFile): Promise<{ sha256: string; bytes: number }> {
  const digest = await crypto.subtle.digest('SHA-256', await content.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return { sha256, bytes: content.size };
}

function guideFor(
  { merchant, payHost, madeAt }: KitFacts,
  count: number,
  lists: readonly KitFile[],
): string {
  return [
    `# Recovery kit of ${merchant}`,
    '',
    `Made on ${madeAt.toISOString()} with ${String(count)} payments.`,
    '',
    'Each payment address can send its money only to your address. The contract on the chain does that, so it works without zkpay.',
    '',
    '## In a browser',
    '',
    `1. Open https://${payHost}/x?mode=merchant, or any copy of that page.`,
    `2. Import ${lists.map(({ name }) => name).join(', ')} into the watch list. It reads the balances from the chain.`,
    '3. Forward what is there with your own wallet.',
    '',
    '## On the command line',
    '',
    'You need Node 26 or newer, and an RPC address of the network.',
    '',
    '```bash',
    `${RECOVER_CLI} balances <id> --rpc <RPC_URL>`,
    `${RECOVER_CLI} sweep <id> --rpc <RPC_URL> --key env:SWEEPER_KEY`,
    '```',
    '',
  ].join('\n');
}
