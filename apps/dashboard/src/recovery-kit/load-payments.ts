import type { ApiClient } from '../api/client.ts';
import type { ExportedPayment } from '../api/types.ts';
import { EXPORT_TIMEOUT_MS } from '../payments/export-range.ts';

const SLICE_MS = 30 * 24 * 60 * 60 * 1000;

/** What the kit keeps of one payment. */
export type KitRow = ReturnType<typeof kitRow>;

export interface KitSource {
  readonly client: ApiClient;
  /** When the account was created. It has no older payments. */
  readonly since: string;
  readonly livemode: boolean;
}

/** Every payment of the account, the oldest first. It reads a month at a time, so that none is cut off. */
export async function loadKitRows(
  { client, since, livemode }: KitSource,
  now: Date = new Date(),
): Promise<readonly KitRow[]> {
  const rows: KitRow[] = [];
  for (let from = Date.parse(since); from < now.getTime(); from += SLICE_MS) {
    const to = Math.min(from + SLICE_MS, now.getTime());
    const { data } = await client.get('/v2/exports', {
      query: {
        from: new Date(from).toISOString(),
        to: new Date(to).toISOString(),
        livemode,
        format: 'json',
      },
      timeoutMs: EXPORT_TIMEOUT_MS,
    });
    rows.push(...data.map(kitRow).reverse());
  }
  return rows;
}

function kitRow(payment: ExportedPayment) {
  const { id, digest, ref, network, asset, deposit_address, destination, owner, created_at } =
    payment;
  return {
    id,
    digest,
    ref,
    network,
    asset,
    deposit_address,
    destination,
    reference_id: owner?.reference_id ?? null,
    created_at,
  };
}
