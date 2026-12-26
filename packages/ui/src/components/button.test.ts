import { cn } from 'cn';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from './button.tsx';

const VARIANTS = ['default', 'outline', 'secondary', 'ghost', 'destructive', 'link'] as const;
const SIZES = ['default', 'sm', 'lg', 'icon', 'icon-sm'] as const;

describe('buttonVariants', () => {
  it.each(VARIANTS.flatMap((variant) => SIZES.map((size) => [variant, size] as const)))(
    'needs no merging in %s %s, so that a link can wear it as it is',
    (variant, size) => {
      const classes = buttonVariants({ variant, size });
      expect(cn(classes)).toBe(classes);
    },
  );
});
