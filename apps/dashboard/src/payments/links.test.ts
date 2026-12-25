import { describe, expect, it } from 'vitest';
import { checkoutLink, checkoutLinkForQr, forwardLink, recordLink } from './links.ts';

describe('links to the pay app', () => {
  it('open the page for the customer, the record and the forward tool', () => {
    expect(checkoutLink('pay.example.com', 'zkp1')).toBe('https://pay.example.com/p/zkp1');
    expect(recordLink('pay.example.com', 'zkp1')).toBe('https://pay.example.com/x/zkp1');
    expect(forwardLink('pay.example.com', 'zkp1')).toBe(
      'https://pay.example.com/x/zkp1#area=forward',
    );
  });

  it('hold only characters for a QR code that a shorter code can carry', () => {
    expect(checkoutLinkForQr('pay.example.com', 'zkp1')).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
  });
});
