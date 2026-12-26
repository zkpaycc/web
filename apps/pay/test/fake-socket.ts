import { vi } from 'vitest';

export class FakeSocket extends EventTarget {
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static readonly opened: FakeSocket[] = [];

  readonly url: string;
  readonly sent: string[] = [];
  readyState = 0;
  answersPings = true;

  constructor(url: string) {
    super();
    this.url = url;
    FakeSocket.opened.push(this);
  }

  static install(): void {
    FakeSocket.opened.length = 0;
    vi.stubGlobal('WebSocket', FakeSocket);
  }

  static get last(): FakeSocket {
    const socket = FakeSocket.opened.at(-1);
    if (socket === undefined) throw new Error('The page opened no socket');
    return socket;
  }

  static get live(): readonly FakeSocket[] {
    return FakeSocket.opened.filter(({ readyState }) => readyState !== FakeSocket.CLOSED);
  }

  send(frame: string): void {
    this.sent.push(frame);
    if (frame === 'ping' && this.answersPings) this.receive('pong');
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  receive(frame: string): void {
    this.dispatchEvent(new MessageEvent('message', { data: frame }));
  }

  announce(payment: unknown): void {
    this.receive(JSON.stringify({ type: 'payment.updated', payment }));
  }

  close(): void {
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new Event('close'));
  }
}
