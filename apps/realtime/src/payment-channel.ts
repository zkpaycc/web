import { DurableObject } from 'cloudflare:workers';
import { refuse } from './answers.ts';

const MAX_PAGES = 1_000;
const MAX_UNREAD_BYTES = 64 * 1024;
const TRY_AGAIN_LATER = 1013;

/** Holds the connections of all checkout pages that show one payment, also while it sleeps. */
export class PaymentChannelDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override fetch(): Response {
    if (this.ctx.getWebSockets().length >= MAX_PAGES) return refuse(429, 'too_many_pages');
    const { 0: page, 1: connection } = new WebSocketPair();
    this.ctx.acceptWebSocket(connection);
    return new Response(null, { status: 101, webSocket: page });
  }

  /** The runtime does not finish the closing handshake for connections that can sleep. */
  override webSocketClose(connection: WebSocket): void {
    connection.close();
  }

  /** Answers with the number of pages that it sent the update to. */
  publish(update: string): number {
    let delivered = 0;
    for (const connection of this.ctx.getWebSockets()) {
      if (connection.readyState !== WebSocket.OPEN) continue;
      if (connection.bufferedAmount > MAX_UNREAD_BYTES) {
        connection.close(TRY_AGAIN_LATER, 'too_slow');
        continue;
      }
      connection.send(update);
      delivered += 1;
    }
    return delivered;
  }
}
