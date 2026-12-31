import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Spinner } from '@zkpay/ui/components/spinner';

const buttonVariants = cva(
  "relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-lg border bg-clip-padding font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-70 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1rem]",
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-center text-primary-foreground shadow-xs hover:bg-primary-hover',
        outline:
          'border-border bg-card text-center text-card-foreground shadow-xs hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent',
        secondary:
          'border-transparent bg-secondary text-center text-secondary-foreground hover:bg-accent hover:text-accent-foreground',
        ghost:
          'border-transparent text-start text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground',
        destructive:
          'border-transparent bg-destructive text-center text-destructive-foreground hover:bg-destructive/85',
        link: 'border-transparent text-center text-primary underline decoration-1 underline-offset-4 hover:decoration-2',
      },
      size: {
        default: 'min-h-11 px-4 py-2 text-sm',
        sm: 'min-h-9 px-3 py-1.5 text-sm after:absolute after:inset-x-0 after:-inset-y-1.25',
        lg: 'min-h-12 px-4 py-2.5 text-base',
        icon: 'size-11',
        'icon-sm': 'size-9 after:absolute after:-inset-1.25',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

interface ButtonProps extends ButtonPrimitive.Props, VariantProps<typeof buttonVariants> {
  readonly busy?: boolean;
}

function Button({
  className,
  variant,
  size,
  busy = false,
  disabled = false,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || busy}
      focusableWhenDisabled={busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? <Spinner /> : null}
      {children}
      {busy ? '...' : null}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants, type ButtonProps };
