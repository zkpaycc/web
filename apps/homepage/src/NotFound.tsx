import { buttonVariants } from '@zkpay/ui/components/button';
import { PageHead } from './parts/PageHead.tsx';

export function NotFound() {
  return (
    <PageHead
      title="Page not found"
      lead={
        <p>
          There is no page at this address. If you followed a link to a payment, it has to start with pay.zkpay.cc. Ask
          the person who sent it for the whole link.
        </p>
      }
    >
      <a href="/" className={buttonVariants({ size: 'lg' })}>
        Go to the front page
      </a>
      <a href="/faq" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
        Read the answers
      </a>
    </PageHead>
  );
}
