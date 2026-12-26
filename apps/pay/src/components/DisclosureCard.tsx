import { Card, CardContent, CardTitle } from '@zkpay/ui/components/card';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import type { ComponentProps } from 'react';

interface DisclosureCardProps extends Omit<ComponentProps<typeof Card>, 'title'> {
  readonly title: string;
  readonly isOpen?: boolean;
}

export function DisclosureCard({ title, isOpen = false, children, ...props }: DisclosureCardProps) {
  return (
    <Card className="py-2" {...props}>
      <CardContent>
        <Disclosure title={<CardTitle>{title}</CardTitle>} open={isOpen}>
          {children}
        </Disclosure>
      </CardContent>
    </Card>
  );
}
