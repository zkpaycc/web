import { IdError, decodeId, encodeId } from '@zkpay/core';
import { answer, refuse } from './answers.ts';
import { findRefusal } from './publisher.ts';

export { PaymentChannelDO } from './payment-channel.ts';

const PAGE_PATH = /^\/v2\/payments\/([^/]+)\/ws$/;
const PUBLISH_PATH = /^\/internal\/publish\/([^/]+)$/;
const MAX_UPDATE_BYTES = 128 * 1024;

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') {
      return answer({ status: 'ok', service: 'realtime', version: env.REALTIME_VERSION ?? 'dev' });
    }
    const [, shownId] = PAGE_PATH.exec(pathname) ?? [];
    if (shownId !== undefined) return connectPage(request, shownId, env);
    const [, updatedId] = PUBLISH_PATH.exec(pathname) ?? [];
    if (updatedId !== undefined) return publish(request, updatedId, env);
    return refuse(404, 'not_found');
  },
} satisfies ExportedHandler<Cloudflare.Env>;

function connectPage(
  request: Request,
  id: string,
  env: Cloudflare.Env,
): Response | Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return refuse(426, 'upgrade_required');
  }
  const channel = findChannel(id, env);
  return channel === undefined ? refuse(400, 'invalid_payment_id') : channel.fetch(request);
}

async function publish(request: Request, id: string, env: Cloudflare.Env): Promise<Response> {
  if (request.method !== 'POST') return refuse(405, 'method_not_allowed');
  const { REALTIME_OIDC_AUDIENCE: audience, REALTIME_OIDC_ALLOWED_EMAIL: account } = env;
  if (!audience || !account) return refuse(503, 'no_publisher_configured');
  const reason = await findRefusal(request.headers.get('authorization'), audience, account);
  if (reason !== undefined) {
    console.warn({ message: 'publisher_refused', reason });
    return refuse(401, 'unauthorized');
  }

  const channel = findChannel(id, env);
  if (channel === undefined) return refuse(400, 'invalid_payment_id');
  const update = await request.text();
  if (new TextEncoder().encode(update).byteLength > MAX_UPDATE_BYTES) {
    return refuse(413, 'update_too_large');
  }
  return answer({ delivered: await channel.publish(update) });
}

function findChannel(id: string, { PAYMENT_CHANNEL: channels }: Cloudflare.Env) {
  try {
    return channels.getByName(encodeId(decodeId(id).payload));
  } catch (error) {
    if (error instanceof IdError) return undefined;
    throw error;
  }
}
