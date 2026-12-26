import type { ApiClient } from '../api/client.ts';
import type { ExportedPayment } from '../api/types.ts';
import { EXPORT_TIMEOUT_MS } from '../payments/export-range.ts';

const SLICE_MS = 30 * 24 * 60 * 60 * 1000;

export type KitRow = ReturnType<typeof kitRow>;

export interface KitSource {
  readonly client: ApiClient;
  readonly since: string;
  readonly livemode: boolean;
}

/** One export covers at most 366 days, and a month at a time keeps each answer small. */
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
