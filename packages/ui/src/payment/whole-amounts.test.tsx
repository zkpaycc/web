// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WholeAmounts } from './whole-amounts.tsx';

describe('a sentence with amounts', () => {
  const amountsOf = (sentence: string) => {
    const { container } = render(<WholeAmounts>{sentence}</WholeAmounts>);
    expect(container.textContent).toBe(sentence);
    return [...container.querySelectorAll('bdi')].map(({ textContent }) => textContent);
  };

  it('keeps every amount together with its coin', () => {
    expect(amountsOf('Received 1,250.00 USDC of 0.5 ETH, on Base')).toEqual(['1,250.00 USDC', '0.5 ETH']);
  });

  it('leaves no isolating mark outside, which would keep the space at the start of a line', () => {
    expect(amountsOf('وصل \u206820.00 USDC\u2069 من \u206825.00 USDC\u2069')).toEqual([
      '\u206820.00 USDC\u2069',
      '\u206825.00 USDC\u2069',
    ]);
  });

  it('leaves other sentences alone', () => {
    expect(amountsOf('Paid in full')).toEqual([]);
  });

  it('wraps each bdi in a text-start inline-block so multi-line RTL amounts align with the title', () => {
    const { container } = render(<WholeAmounts>{'وصل \u206820.00 USDC\u2069'}</WholeAmounts>);
    const wrapper = container.querySelector('span');
    expect(wrapper?.className).toContain('inline-block');
    expect(wrapper?.className).toContain('text-start');
    expect(wrapper?.querySelector('bdi')?.textContent).toBe('\u206820.00 USDC\u2069');
  });
});
