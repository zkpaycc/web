import { runPaymentPipeline, type VerifiedPayment } from '../src/pipeline.ts';
import { everythingOpen } from './registries.ts';

export async function verify(id: string, reader: unknown): Promise<VerifiedPayment> {
  const result = await runPaymentPipeline(id, { registry: everythingOpen(), openReader: () => reader });
  if (!result.ok) throw new Error(`Stopped: ${result.stop.kind}`);
  return result;
}
