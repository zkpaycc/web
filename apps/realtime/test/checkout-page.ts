import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { get } from 'node:http';
import type { Socket } from 'node:net';

/** A computer drops connections when too many are waiting for their turn. */
const OPENED_AT_ONCE = 50;

interface Visit {
  readonly origin: string;
  readonly payment: string;
}

export class CheckoutPage {
  readonly received: string[] = [];
  private readonly socket: WebSocket;

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener('message', ({ data }) => this.received.push(String(data)));
  }

  static async open({ origin, payment }: Visit): Promise<CheckoutPage> {
    const socket = new WebSocket(`${origin.replace('http', 'ws')}/v2/payments/${payment}/ws`);
    const page = new CheckoutPage(socket);
    const refused = once(socket, 'close').then(() => {
      throw new Error('The page got no connection');
    });
    await Promise.race([once(socket, 'open'), refused]);
    return page;
  }

  static async openMany(count: number, visit: Visit): Promise<CheckoutPage[]> {
    const pages: CheckoutPage[] = [];
    while (pages.length < count) {
      const next = Array.from({ length: Math.min(OPENED_AT_ONCE, count - pages.length) }, () =>
        CheckoutPage.open(visit),
      );
      pages.push(...(await Promise.all(next)));
    }
    return pages;
  }

  send(text: string): void {
    this.socket.send(text);
  }

  async receive(count = 1): Promise<readonly string[]> {
    while (this.received.length < count) await once(this.socket, 'message');
    return this.received;
  }

  async close(): Promise<void> {
    const closed = once(this.socket, 'close');
    this.socket.close(1000);
    await closed;
  }
}

/** The connection of a page that reads nothing and answers nothing by itself. */
export async function openStalledPage({ origin, payment }: Visit): Promise<Socket> {
  const request = get(`${origin}/v2/payments/${payment}/ws`, {
    headers: {
      connection: 'upgrade',
      upgrade: 'websocket',
      'sec-websocket-version': '13',
      'sec-websocket-key': randomBytes(16).toString('base64'),
    },
  });
  const [, connection] = (await once(request, 'upgrade')) as [unknown, Socket];
  return connection;
}

export async function readUntil(text: string, connection: Socket): Promise<void> {
  let end = '';
  for await (const chunk of connection.iterator({ destroyOnReturn: false })) {
    end = `${end}${String(chunk)}`.slice(-text.length);
    if (end === text) return;
  }
}
