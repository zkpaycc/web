import { createWritableStore, whileSubscribed, type Store } from '../store.ts';
import type { NodeAnswer, TxFacts } from '../tx-readers.ts';
import { LOST_AFTER_MS, followTransfer, type TransferNews } from './follow-transfer.ts';
import type { LivePayment } from './live-payment.ts';
import { amountDue } from './payer-state.ts';
import type { PaymentView } from './payment-view.ts';
import { createTimer } from './timer.ts';
import { NotSentError, walletMessage } from './wallet-error.ts';

export type OwnTransfer =
  | { readonly phase: 'none' }
  | { readonly phase: 'asking' }
  | { readonly phase: 'sent' | 'arrived' | 'failed'; readonly hash: string; readonly amount: bigint }
  /** Nobody can say what became of it. Without a hash, not even whether it was sent. */
  | {
      readonly phase: 'lost';
      readonly hash: string | null;
      readonly amount: bigint;
      readonly walletMessage: string;
    };

/** Resolves with whatever the wallet answers. `identify` takes a hash that is known before the broadcast. */
export type AskWallet = (identify: (hash: string) => void) => Promise<unknown>;

export interface OwnTransferLog extends Store<OwnTransfer> {
  /**
   * Does nothing while an earlier transfer is not accounted for. Rejects with a `NotSentError` when
   * the wallet sent nothing. Any other trouble leaves a lost transfer.
   */
  readonly send: (amount: bigint, askWallet: AskWallet) => Promise<void>;
  readonly forget: () => void;
}

export interface OwnTransferOptions {
  readonly storageKey: string;
  readonly asked: bigint | null;
  readonly payment: Store<LivePayment>;
  readonly read: (hash: string) => Promise<NodeAnswer<TxFacts>>;
}

interface Entry {
  readonly hash: string | null;
  readonly amount: bigint;
  readonly sentAt: number;
}

/**
 * Remembers in this tab what a wallet was asked to send, from before it is asked until the payment
 * or the network accounts for it, so that a reload or a second click never pays twice.
 */
export function createOwnTransfer({ storageKey, asked, payment, read }: OwnTransferOptions): OwnTransferLog {
  const patience = createTimer();
  let entry = loadEntry(storageKey);
  let isWatched = false;
  let stopFollowing: () => void = () => undefined;
  const store = createWritableStore<OwnTransfer>(entry === null ? { phase: 'none' } : phaseAfterReload(entry));

  const remember = (next: Entry | null): void => {
    entry = next;
    saveEntry(storageKey, next);
  };

  const follow = (): void => {
    stopFollowing();
    if (!isWatched || entry === null || entry.hash === null) return;
    const { hash, sentAt } = entry;
    stopFollowing = followTransfer({ sentAt, read: () => read(hash) }, onNews);
  };

  const onNews = (news: TransferNews): void => {
    if (entry === null || entry.hash === null) return;
    const { hash, amount } = entry;
    if (news === 'failed') remember(null);
    if (news === 'lost') store.set({ phase: 'lost', hash, amount, walletMessage: '' });
    else store.set({ phase: news === 'on-its-way' ? 'sent' : news, hash, amount });
  };

  const forget = (): void => {
    stopFollowing();
    remember(null);
    store.set({ phase: 'none' });
  };

  const accountFor = (): void => {
    const { view } = payment.getSnapshot();
    if (view === null || entry === null || store.getSnapshot().phase === 'asking') return;
    if (amountDue(asked, view) === 0n || lists(view, entry.hash)) forget();
  };

  const isMoreThanDue = (amount: bigint): boolean => {
    const { view } = payment.getSnapshot();
    const due = view === null ? asked : amountDue(asked, view);
    return due !== null && amount > due;
  };

  const send = async (amount: bigint, askWallet: AskWallet): Promise<void> => {
    if (entry !== null) return;
    if (isMoreThanDue(amount)) throw new NotSentError();
    let own: Entry = { hash: null, amount, sentAt: Date.now() };
    const isAbandoned = (): boolean => entry !== own;
    const lose = (message: string): void => {
      store.set({ phase: 'lost', hash: own.hash, amount, walletMessage: message });
    };
    const identify = (hash: string): void => {
      if (own.hash === hash) return;
      patience.clear();
      own = { hash, amount, sentAt: Date.now() };
      remember(own);
      store.set({ phase: 'sent', hash, amount });
      follow();
    };

    remember(own);
    store.set({ phase: 'asking' });
    patience.set(LOST_AFTER_MS, () => {
      lose('');
    });
    try {
      const answer = await askWallet(identify);
      if (typeof answer === 'string') identify(answer);
      else lose('');
      accountFor();
    } catch (error: unknown) {
      if (isAbandoned()) return;
      patience.clear();
      if (!(error instanceof NotSentError)) {
        lose(walletMessage(error));
        return;
      }
      forget();
      throw error;
    }
  };

  const watched = whileSubscribed(store, () => {
    isWatched = true;
    const leavePayment = payment.subscribe(accountFor);
    accountFor();
    follow();
    return () => {
      isWatched = false;
      leavePayment();
      stopFollowing();
      patience.clear();
    };
  });
  return { ...watched, send, forget };
}

function lists(view: PaymentView, hash: string | null): boolean {
  return view.transfers.some(
    ({ txHash, status }) => status !== 'dropped' && txHash.toLowerCase() === hash?.toLowerCase(),
  );
}

function phaseAfterReload({ hash, amount }: Entry): OwnTransfer {
  return hash === null
    ? { phase: 'lost', hash, amount, walletMessage: '' }
    : { phase: 'sent', hash, amount };
}

function loadEntry(storageKey: string): Entry | null {
  try {
    const stored = sessionStorage.getItem(storageKey);
    if (stored === null) return null;
    const { hash, amount, sentAt } = JSON.parse(stored) as {
      readonly hash: string | null;
      readonly amount: string;
      readonly sentAt: number;
    };
    return { hash, amount: BigInt(amount), sentAt };
  } catch {
    return null;
  }
}

/** Without storage, as in some private windows, the entry lives as long as the page. */
function saveEntry(storageKey: string, entry: Entry | null): void {
  try {
    if (entry === null) sessionStorage.removeItem(storageKey);
    else sessionStorage.setItem(storageKey, JSON.stringify({ ...entry, amount: entry.amount.toString() }));
  } catch {
    return;
  }
}
