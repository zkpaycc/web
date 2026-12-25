// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { uiEn } from '../../../i18n/src/ui.en.ts';
import { scanQr } from '../../test/scan-qr.ts';

const ADDRESS = '0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0';
const REQUEST = `ethereum:0xA0b1C2d3E4f5A6b7C8d9E0f1A2b3C4d5E6f7A8b9@8453/transfer?address=${ADDRESS}&uint256=25000000`;

function scan(): string | undefined {
  const image = screen.getByRole('img');
  const size = Number(image.getAttribute('viewBox')?.split(' ')[2]);
  return scanQr(image.querySelector('path')?.getAttribute('d') ?? '', size);
}

function renderQr(address: string, requestUri?: string): void {
  render(
    <UiProvider strings={uiEn}>
      <PaymentQr address={address} caption="Scan" {...(requestUri !== undefined ? { requestUri } : {})} />
    </UiProvider>,
  );
}

const readErrorCorrection = (): string | null => screen.getByRole('img').getAttribute('data-qr-ecc');

describe('PaymentQr', () => {
  afterEach(cleanup);

  it('holds the bare address, with the most error correction, when there is no request', () => {
    renderQr(ADDRESS);

    expect(scan()).toBe(ADDRESS);
    expect(readErrorCorrection()).toBe('H');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('holds the request, and the bare address for a wallet that does not understand it', () => {
    renderQr(ADDRESS, REQUEST);
    expect(scan()).toBe(REQUEST);
    expect(readErrorCorrection()).toBe('M');

    fireEvent.click(screen.getByRole('button', { name: uiEn.qrAddressOnly }));
    expect(scan()).toBe(ADDRESS);
    expect(readErrorCorrection()).toBe('H');

    fireEvent.click(screen.getByRole('button', { name: uiEn.qrFullRequest }));
    expect(scan()).toBe(REQUEST);
  });

  it('shows in words what the code holds', () => {
    renderQr(ADDRESS, REQUEST);

    expect(screen.getByText(REQUEST).closest('details')?.textContent).toContain(uiEn.qrContents);
  });

  it('says so when no code can hold the request, and still offers the address', () => {
    renderQr(ADDRESS, 'x'.repeat(5000));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText(uiEn.qrTooLarge)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: uiEn.qrAddressOnly }));
    expect(scan()).toBe(ADDRESS);
  });
});
