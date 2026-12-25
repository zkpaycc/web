import type { ReactElement } from 'react';
import { CREATE_PAYMENT_URL, DOCS_URL } from './links.ts';

export function Actions(): ReactElement {
  return (
    <p className="home-actions">
      <a className="zk-btn zk-btn--primary" href={CREATE_PAYMENT_URL}>
        Create a test payment
      </a>{' '}
      <a className="zk-btn" href={DOCS_URL}>
        Read the docs
      </a>
    </p>
  );
}
