import { SearchIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog, DialogClose, DialogContent } from '@zkpay/ui/components/dialog';
import { findPassages, type Hit, type Passage } from './search.ts';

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
      className="flex flex-col gap-0.5 rounded-lg px-3 py-2.5 text-sm aria-selected:bg-accent aria-selected:text-accent-foreground"
    >
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{partOf}</span>
      </span>
      <span className="line-clamp-2 wrap-anywhere text-muted-foreground">{excerpt}</span>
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
      </DialogContent>
    </Dialog>
  );
}
