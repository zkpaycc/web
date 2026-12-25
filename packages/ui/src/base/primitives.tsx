import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { LiveRegion, useAnnounce, useUiStrings } from '../context.tsx';
import { Icon, type IconName } from './Icon.tsx';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

function buttonClass(variant: ButtonVariant, ...more: readonly (string | undefined)[]): string {
  return ['zk-btn', variant === 'secondary' ? undefined : `zk-btn--${variant}`, ...more]
    .filter(Boolean)
    .join(' ');
}

export interface ButtonProps {
  readonly children: ReactNode;
  readonly variant?: ButtonVariant;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly busy?: boolean;
  readonly busySuffix?: string;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly onClick?: () => void;
  readonly className?: string;
  readonly ariaControls?: string;
  readonly ariaExpanded?: boolean;
}

export function Button({
  children,
  variant = 'secondary',
  type = 'button',
  busy = false,
  busySuffix = '...',
  disabled = false,
  fullWidth = false,
  onClick,
  className,
  ariaControls,
  ariaExpanded,
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={buttonClass(variant, fullWidth ? 'zk-btn--block' : undefined, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-controls={ariaControls}
      aria-expanded={ariaExpanded}
      onClick={onClick}
    >
      {children}
      {busy ? busySuffix : null}
    </button>
  );
}

export interface IconButtonProps {
  readonly icon: IconName;
  readonly label: string;
  readonly variant?: ButtonVariant;
  readonly onClick?: () => void;
  readonly disabled?: boolean;
  readonly className?: string;
}

export function IconButton({
  icon,
  label,
  variant = 'quiet',
  onClick,
  disabled = false,
  className,
}: IconButtonProps): ReactElement {
  return (
    <button
      type="button"
      className={buttonClass(variant, 'zk-btn--icon', className)}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

export interface LinkProps {
  readonly href: string;
  readonly children: ReactNode;
  readonly external?: boolean;
  /** The link leads to the page that is open. */
  readonly current?: boolean;
  readonly buttonVariant?: ButtonVariant;
  readonly className?: string;
  readonly onClick?: () => void;
  /** Opens the link inside the app. A click that asks for a new tab or window stays with the browser. */
  readonly onNavigate?: (href: string) => void;
}

function isPlainClick({ button, metaKey, ctrlKey, shiftKey, altKey }: MouseEvent): boolean {
  return button === 0 && !(metaKey || ctrlKey || shiftKey || altKey);
}

export function Link({
  href,
  children,
  external = false,
  current = false,
  buttonVariant,
  className,
  onClick,
  onNavigate,
}: LinkProps): ReactElement {
  const strings = useUiStrings();
  const look = buttonVariant === undefined ? 'zk-link' : buttonClass(buttonVariant);
  return (
    <a
      href={href}
      className={[look, className].filter(Boolean).join(' ')}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        onClick?.();
        if (onNavigate === undefined || !isPlainClick(event)) return;
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {children}
      {external ? (
        <>
          {' '}
          <Icon name="external" className="zk-icon--sm" />
          <span className="zk-sr-only"> ({strings.opensInNewTab})</span>
        </>
      ) : null}
    </a>
  );
}

export interface DialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly surface?: 'default' | 'trust';
  readonly children: ReactNode;
}

export function Dialog({
  open,
  onClose,
  title,
  surface = 'default',
  children,
}: DialogProps): ReactElement {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const strings = useUiStrings();

  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    if (open) {
      if (!el.open) {
        if (typeof el.showModal === 'function') {
          el.showModal();
        } else {
          el.setAttribute('open', '');
        }
      }
    } else if (el.open) {
      if (typeof el.close === 'function') {
        el.close();
      } else {
        el.removeAttribute('open');
      }
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="zk-dialog"
      data-surface={surface === 'trust' ? 'trust' : undefined}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          onClose();
        }
      }}
    >
      <div className="zk-dialog__panel">
        <div className="zk-dialog__header">
          <h2 id={titleId} className="zk-dialog__title">{title}</h2>
          <IconButton icon="close" label={strings.close} onClick={onClose} />
        </div>
        <div className="zk-dialog__body">
          {open ? (
            <>
              {children}
              <LiveRegion />
            </>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}

export const Sheet = Dialog;

export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly kind?: 'text' | 'address' | 'id' | 'amount' | 'url';
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string;
  readonly disabled?: boolean;
  readonly name?: string;
}

export function TextField({
  label,
  value,
  onChange,
  kind = 'text',
  placeholder,
  hint,
  error,
  disabled = false,
  name,
}: TextFieldProps): ReactElement {
  const id = useId();
  const hintId = useId();
  const errId = useId();
  const isCodeLike = kind === 'address' || kind === 'id' || kind === 'amount';
  const describedBy = [hint !== undefined ? hintId : '', error !== undefined ? errId : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className="zk-field">
      <label className="zk-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={kind === 'url' ? 'url' : 'text'}
        className={isCodeLike ? 'zk-field__input zk-mono' : 'zk-field__input'}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        spellCheck={isCodeLike ? false : undefined}
        autoCapitalize={isCodeLike ? 'off' : undefined}
        autoCorrect={isCodeLike ? 'off' : undefined}
        autoComplete={isCodeLike ? 'off' : undefined}
        translate={isCodeLike ? 'no' : undefined}
        dir={isCodeLike ? 'ltr' : undefined}
        inputMode={kind === 'amount' ? 'decimal' : undefined}
        aria-invalid={error !== undefined ? true : undefined}
        aria-describedby={describedBy.length > 0 ? describedBy : undefined}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
      {hint !== undefined ? (
        <span id={hintId} className="zk-field__hint">
          {hint}
        </span>
      ) : null}
      {error !== undefined ? (
        <span id={errId} className="zk-field__error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export interface PasteButtonProps {
  readonly onPasteText: (text: string) => void;
  readonly label?: string;
}

export function PasteButton({ onPasteText, label }: PasteButtonProps): ReactElement {
  const strings = useUiStrings();
  const announce = useAnnounce();
  const [isRefused, setIsRefused] = useState(false);

  const handlePaste = async (): Promise<void> => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setIsRefused(true);
      announce(strings.pasteFallback);
      return;
    }
    setIsRefused(false);
    if (text.length > 0) onPasteText(text);
  };

  return (
    <>
      <Button variant="secondary" onClick={() => void handlePaste()}>
        {label ?? strings.paste}
      </Button>
      {isRefused ? <span className="zk-field__hint">{strings.pasteFallback}</span> : null}
    </>
  );
}

export interface CopyButtonProps {
  readonly value: string;
  readonly label: string;
  readonly announceAfter?: string;
  readonly variant?: ButtonVariant;
  readonly className?: string;
}

function CopyByHand({ value, label }: Pick<CopyButtonProps, 'value' | 'label'>): ReactElement {
  const strings = useUiStrings();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  return (
    <div className="zk-field">
      <label className="zk-field__label" htmlFor={id}>
        {label}
      </label>
      <textarea
        ref={field}
        id={id}
        aria-describedby={`${id}-hint`}
        className="zk-field__input zk-field__input--copy"
        dir="ltr"
        translate="no"
        spellCheck={false}
        autoComplete="off"
        readOnly
        value={value}
      />
      <span className="zk-field__hint" id={`${id}-hint`}>
        {strings.copyFallback}
      </span>
    </div>
  );
}

interface CopyPress {
  readonly presses: number;
  readonly result: 'none' | 'copied' | 'refused';
}

const CONFIRMATION_MS = 2200;

export function CopyButton({
  value,
  label,
  announceAfter,
  variant = 'secondary',
  className,
}: CopyButtonProps): ReactElement {
  const strings = useUiStrings();
  const announce = useAnnounce();
  const [{ presses, result }, setLastPress] = useState<CopyPress>({ presses: 0, result: 'none' });
  const isCopied = result === 'copied';

  useEffect(() => {
    if (!isCopied) return undefined;
    const reset = setTimeout(() => {
      setLastPress((last) => ({ ...last, result: 'none' }));
    }, CONFIRMATION_MS);
    return () => {
      clearTimeout(reset);
    };
  }, [presses, isCopied]);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      setLastPress((last) => ({ presses: last.presses + 1, result: 'refused' }));
      return;
    }
    setLastPress((last) => ({ presses: last.presses + 1, result: 'copied' }));
    announce(announceAfter ?? `${strings.copied}: ${label}`);
  };

  return (
    <>
      {result === 'refused' ? <CopyByHand key={presses} value={value} label={label} /> : null}
      <Button
        variant={variant}
        onClick={() => void handleCopy()}
        className={[isCopied ? 'zk-btn--copied' : '', className ?? ''].filter(Boolean).join(' ')}
      >
        <Icon name={isCopied ? 'check' : 'copy'} className="zk-icon--sm" />
        <span>{isCopied ? strings.copied : label}</span>
      </Button>
    </>
  );
}

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly content: ReactNode;
}

export interface TabsProps {
  readonly items: readonly TabItem[];
  readonly activeId: string;
  readonly onChange: (id: string) => void;
  readonly ariaLabel: string;
}

export function Tabs({ items, activeId, onChange, ariaLabel }: TabsProps): ReactElement {
  const baseId = useId();
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number): void => {
    if (items.length === 0) return;
    let nextIdx: number;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;
    else return;

    e.preventDefault();
    const target = items[nextIdx];
    if (target !== undefined) onChange(target.id);
  };

  const activeItem = items.find((i) => i.id === activeId) ?? items[0];

  return (
    <div className="zk-tabs">
      <div role="tablist" aria-label={ariaLabel} className="zk-tabs__list">
        {items.map((item, idx) => {
          const selected = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              className="zk-tabs__tab"
              onClick={() => {
                onChange(item.id);
              }}
              onKeyDown={(e) => {
                onKeyDown(e, idx);
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeItem !== undefined ? (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeItem.id}`}
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          className="zk-tabs__panel"
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}

export interface RadioOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

export interface RadioGroupProps<T extends string> {
  readonly name: string;
  readonly legend: string;
  readonly options: readonly RadioOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
}

export function RadioGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: RadioGroupProps<T>): ReactElement {
  return (
    <fieldset className="zk-radio-group">
      <legend className="zk-field__label">{legend}</legend>
      <div className="zk-radio-group__list">
        {options.map((opt) => {
          const checked = value === opt.value;
          return (
            <label
              key={opt.value}
              className={['zk-radio-card', checked ? 'zk-radio-card--checked' : '']
                .filter(Boolean)
                .join(' ')}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={checked}
                disabled={opt.disabled}
                onChange={() => {
                  onChange(opt.value);
                }}
              />
              <span className="zk-radio-card__body">
                <strong className="zk-radio-card__title">{opt.label}</strong>
                {opt.description !== undefined ? (
                  <span className="zk-field__hint">{opt.description}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface DisclosureProps {
  readonly label: string;
  readonly defaultOpen?: boolean;
  readonly children: ReactNode;
}

export function Disclosure({ label, defaultOpen = false, children }: DisclosureProps): ReactElement {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="zk-disclosure">
      <Button
        variant="quiet"
        ariaExpanded={open}
        ariaControls={panelId}
        className="zk-disclosure__trigger"
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <Icon name={open ? 'chevron-start' : 'chevron-end'} className="zk-icon--sm" />
        <span>{label}</span>
      </Button>
      {open ? (
        <div id={panelId} className="zk-disclosure__content">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export interface ToggletipProps {
  readonly label: string;
  readonly text: string;
}

export function Toggletip({ label, text }: ToggletipProps): ReactElement {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  return (
    <span className="zk-toggletip">
      <button
        type="button"
        className="zk-btn zk-btn--quiet zk-btn--icon"
        aria-expanded={open}
        aria-controls={tipId}
        aria-label={label}
        onClick={() => {
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <Icon name="info" className="zk-icon--sm" />
      </button>
      {open ? (
        <span id={tipId} role="note" className="zk-field__hint zk-toggletip__note">
          {text}
        </span>
      ) : null}
    </span>
  );
}

export interface BannerProps {
  readonly tone?: 'neutral' | 'info' | 'warning' | 'danger' | 'success';
  readonly icon?: IconName;
  readonly children: ReactNode;
  readonly surface?: 'default' | 'trust';
}

export function Banner({
  tone = 'info',
  icon = 'info',
  children,
  surface = 'default',
}: BannerProps): ReactElement {
  const toneClass = tone === 'neutral' ? '' : `zk-banner--${tone}`;
  return (
    <div
      className={['zk-banner', toneClass].filter(Boolean).join(' ')}
      data-surface={surface === 'trust' ? 'trust' : undefined}
    >
      <span className="zk-banner__icon">
        <Icon name={icon} />
      </span>
      <div className="zk-banner__body">{children}</div>
    </div>
  );
}

export interface StopScreenProps {
  readonly heading: string;
  readonly body: string;
  readonly address?: ReactNode;
  readonly details?: ReactNode;
}

export function StopScreen({ heading, body, address, details }: StopScreenProps): ReactElement {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="zk-stop zk-stack" data-surface="trust" role="alert">
      <span className="zk-stop__badge">
        <Icon name="alert" className="zk-icon--sm" />
        STOP
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="zk-stop__heading">
        {heading}
      </h1>
      <p className="zk-stop__body">{body}</p>
      {address !== undefined ? <div>{address}</div> : null}
      {details !== undefined ? <div>{details}</div> : null}
    </section>
  );
}

export interface TableProps {
  readonly label: string;
  readonly columns: readonly string[];
  readonly className?: string;
  readonly children: ReactNode;
}

export function Table({ label, columns, className, children }: TableProps): ReactElement {
  return (
    <div className="zk-table-wrap" role="group" aria-label={label} tabIndex={0}>
      <table className={['zk-table', className ?? ''].filter(Boolean).join(' ')}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function VisuallyHidden({ children }: { readonly children: ReactNode }): ReactElement {
  return <span className="zk-sr-only">{children}</span>;
}

export function SkipLink({ targetId = 'main-content' }: { readonly targetId?: string }): ReactElement {
  const strings = useUiStrings();
  // Following the link would replace the fragment, where the pay app keeps its screen.
  const focusTarget = (event: MouseEvent): void => {
    const target = document.getElementById(targetId);
    if (target === null) return;
    event.preventDefault();
    if (!target.hasAttribute('tabindex')) {
      target.tabIndex = -1;
      target.addEventListener('blur', () => { target.removeAttribute('tabindex'); }, { once: true });
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView();
  };
  return (
    <a href={`#${targetId}`} className="zk-skip-link" onClick={focusTarget}>
      {strings.skipToContent}
    </a>
  );
}

export function AppFooter(): ReactElement {
  const strings = useUiStrings();
  return (
    <footer className="zk-footer">
      <span>{strings.neverAsksForSeedPhrase}</span>
      <div className="zk-footer__links">
        <Link external href="https://zkpay.cc/terms">
          {strings.terms}
        </Link>
        <Link external href="https://zkpay.cc/privacy">
          {strings.privacy}
        </Link>
        <Link external href="https://zkpay.cc/support">
          {strings.support}
        </Link>
      </div>
    </footer>
  );
}
