import { ArrowDownIcon, ArrowUpIcon, BookOpenIcon, CornerDownLeftIcon, SearchIcon, TerminalIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog, DialogClose, DialogContent } from '@zkpay/ui/components/dialog';
import { API_PATH } from './paths.ts';
import { findPassages, type Hit, type Passage } from './search.ts';

const QUICK_LINKS = [
  { href: '/quickstart', title: 'Quickstart', partOf: 'Get started' },
  { href: '/checkout-and-embed', title: 'Add a checkout', partOf: 'Accept payments' },
  { href: '/payment-channels', title: 'Payment channels', partOf: 'Accept payments' },
  { href: '/webhooks', title: 'Receive webhooks', partOf: 'Handle payments' },
  { href: API_PATH, title: 'API reference', partOf: 'Reference' },
] as const;

interface SearchDialogProps {
  readonly pages: readonly Passage[];
  readonly loadRoutes: () => Promise<readonly Passage[]>;
  readonly onClose: () => void;
  readonly visit: (href: string) => void;
}

function useRoutes(loadRoutes: SearchDialogProps['loadRoutes']): { routes: readonly Passage[]; isMissing: boolean } {
  const [routes, setRoutes] = useState<readonly Passage[]>([]);
  const [isMissing, setIsMissing] = useState(false);
  useEffect(() => {
    loadRoutes().then(setRoutes, () => {
      setIsMissing(true);
    });
  }, [loadRoutes]);
  return { routes, isMissing };
}

interface HitLinkProps {
  readonly hit: Hit;
  readonly id: string;
  readonly isSelected: boolean;
  readonly onPoint: () => void;
  readonly onFollow: () => void;
}

function HitLink({ hit: { href, title, partOf, excerpt }, id, isSelected, onPoint, onFollow }: HitLinkProps) {
  const link = useRef<HTMLAnchorElement>(null);
  const isApi = href.startsWith(`${API_PATH}#`);
  useEffect(() => {
    if (isSelected) link.current?.scrollIntoView({ block: 'nearest' });
  }, [isSelected]);
  return (
    <a
      ref={link}
      id={id}
      href={href}
      role="option"
      tabIndex={-1}
      aria-selected={isSelected}
      onMouseMove={onPoint}
      onClick={onFollow}
      className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 ease-out aria-selected:bg-accent aria-selected:text-accent-foreground"
    >
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground">
        {isApi ? <TerminalIcon className="size-4" /> : <BookOpenIcon className="size-4" />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{title}</span>
          <span className="text-xs text-muted-foreground">{partOf}</span>
        </span>
        <span className="line-clamp-2 wrap-anywhere text-muted-foreground">{excerpt}</span>
      </span>
    </a>
  );
}

export function SearchDialog({ pages, loadRoutes, onClose, visit }: SearchDialogProps) {
  const listId = useId();
  const { routes, isMissing } = useRoutes(loadRoutes);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const hits = findPassages([...pages, ...routes], query);
  const optionId = (index: number): string => `${listId}-${String(index)}`;

  const onKeyDown = (event: KeyboardEvent): void => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const hit = hits[selected];
    if (step !== undefined && hits.length > 0) {
      event.preventDefault();
      setSelected((selected + step + hits.length) % hits.length);
    } else if (event.key === 'Enter' && hit !== undefined) {
      event.preventDefault();
      onClose();
      visit(hit.href);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent
        aria-label="Search the docs"
        className="top-0 bottom-auto max-h-[75dvh] rounded-t-none rounded-b-2xl sm:mt-[12dvh] sm:mb-auto sm:max-w-xl"
      >
        <div className="flex items-center gap-2 border-b p-1.5 ps-4">
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="text"
            role="combobox"
            aria-label="Search the docs"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            aria-activedescendant={hits.length > 0 ? optionId(selected) : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Webhooks, error code, POST /v2/payments..."
            value={query}
            onChange={({ target }) => {
              setQuery(target.value);
              setSelected(0);
            }}
            onKeyDown={onKeyDown}
            className="min-h-11 min-w-0 grow rounded-md bg-transparent px-2 text-base placeholder:text-muted-foreground"
          />
          <DialogClose />
        </div>
        <div id={listId} role="listbox" aria-label="Results" className="overflow-y-auto overscroll-contain p-2 empty:hidden">
          {hits.map((hit, index) => (
            <HitLink
              key={hit.href}
              id={optionId(index)}
              hit={hit}
              isSelected={index === selected}
              onPoint={() => {
                setSelected(index);
              }}
              onFollow={onClose}
            />
          ))}
        </div>
        {query.trim() === '' && hits.length === 0 ? (
          <div className="p-2">
            <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">Quick links</p>
            <ul role="list" className="flex flex-col">
              {QUICK_LINKS.map(({ href, title, partOf }) => (
                <li key={href}>
                  <a
                    href={href}
                    onClick={onClose}
                    className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 ease-out hover:bg-accent hover:text-accent-foreground"
                  >
                    {href === API_PATH ? (
                      <TerminalIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <BookOpenIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="font-medium">{title}</span>
                    <span className="ms-auto text-xs text-muted-foreground">{partOf}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {query.trim() !== '' && hits.length === 0 ? (
          <p role="status" className="px-4 py-6 text-sm text-muted-foreground">
            Nothing found for &quot;{query.trim()}&quot;.
          </p>
        ) : null}
        {isMissing ? (
          <p role="status" className="border-t px-4 py-3 text-xs text-muted-foreground">
            The API routes did not load, so these results cover the guides only.
          </p>
        ) : null}
        <div
          aria-hidden="true"
          className="hidden flex-wrap items-center gap-4 border-t bg-muted/30 px-4 py-2 text-xs text-muted-foreground sm:flex"
        >
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border bg-background p-0.5">
              <ArrowUpIcon className="size-3" />
            </kbd>
            <kbd className="rounded-sm border bg-background p-0.5">
              <ArrowDownIcon className="size-3" />
            </kbd>
            Navigate
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border bg-background p-0.5">
              <CornerDownLeftIcon className="size-3" />
            </kbd>
            Open
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border bg-background px-1 font-mono">Esc</kbd>
            Close
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
