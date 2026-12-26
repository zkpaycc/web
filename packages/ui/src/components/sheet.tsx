import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { cn } from 'cn';
import { XIcon } from 'lucide-react';
import { Button } from '@zkpay/ui/components/button';
import { DialogOverlay } from '@zkpay/ui/components/dialog';
import { LiveRegion, useUiStrings } from '@zkpay/ui/components/ui-provider';

const Sheet = SheetPrimitive.Root;

function SheetTrigger(props: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetContent({ className, children, ...props }: SheetPrimitive.Popup.Props) {
  const strings = useUiStrings();
  return (
    <SheetPrimitive.Portal>
      <DialogOverlay data-slot="sheet-overlay" />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          'fixed inset-y-0 inset-s-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-e bg-popover text-popover-foreground shadow-xl transition duration-200 ease-out data-ending-style:-translate-x-full data-starting-style:-translate-x-full rtl:data-ending-style:translate-x-full rtl:data-starting-style:translate-x-full',
          className,
        )}
        {...props}
      >
        <SheetPrimitive.Close
          data-slot="sheet-close"
          aria-label={strings.close}
          render={<Button variant="ghost" size="icon" className="absolute inset-e-2 top-2" />}
        >
          <XIcon />
        </SheetPrimitive.Close>
        {children}
        <LiveRegion />
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('text-base font-semibold', className)}
      {...props}
    />
  );
}

export { Sheet, SheetContent, SheetTitle, SheetTrigger };
