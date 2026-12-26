import { backoff, createTimer } from '../timer.ts';

const PING_AFTER_MS = 25_000;
const PONG_WITHIN_MS = 10_000;
const FIRST_PAUSE_MS = 2_000;
const LONGEST_PAUSE_MS = 30_000;

export interface LiveSocketEvents {
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly onMessage: (text: string) => void;
}

/** Keeps a socket open until it is told to stop, and replaces one that no longer answers. */
export function openLiveSocket(url: string, events: LiveSocketEvents): () => void {
  const timer = createTimer();
  let failures = 0;
  let hangUp = connect();

  function connect(): () => void {
    const socket = new WebSocket(url);
    const listeners = new AbortController();
    const { signal } = listeners;
    let isOpen = false;

    const leave = (): void => {
      timer.clear();
      listeners.abort();
      socket.close();
    };
    const replace = (): void => {
      leave();
      if (isOpen) events.onOpenChange(false);
      timer.set(backoff(FIRST_PAUSE_MS, LONGEST_PAUSE_MS, failures), () => {
        hangUp = connect();
      });
      failures += 1;
    };
    const pingLater = (): void => {
      timer.set(PING_AFTER_MS, () => {
        timer.set(PONG_WITHIN_MS, replace);
        socket.send('ping');
      });
    };

    const onOpen = (): void => {
      isOpen = true;
      pingLater();
      events.onOpenChange(true);
    };
    const onMessage = ({ data }: MessageEvent<unknown>): void => {
      failures = 0;
      pingLater();
      if (typeof data === 'string' && data !== 'pong') events.onMessage(data);
    };
    socket.addEventListener('open', onOpen, { signal });
    socket.addEventListener('message', onMessage, { signal });
    socket.addEventListener('close', replace, { signal });
    return leave;
  }

  return () => {
    hangUp();
  };
}
