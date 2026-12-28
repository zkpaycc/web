// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ENGLISH, LanguageProvider } from '../language.tsx';
import SourcePicker from './SourcePicker.tsx';

describe('SourcePicker', () => {
  it('keeps the last chosen network populated while the dialog closes', () => {
    const { rerender } = render(
      <LanguageProvider initial={ENGLISH} navigate={() => undefined}>
        <SourcePicker
          caip2="eip155:8453"
          urls={['https://mainnet.base.org']}
          onChoose={() => undefined}
          onClose={() => undefined}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText('This page reads Base through one of these sources.')).toBeDefined();

    rerender(
      <LanguageProvider initial={ENGLISH} navigate={() => undefined}>
        <SourcePicker caip2={undefined} urls={[]} onChoose={() => undefined} onClose={() => undefined} />
      </LanguageProvider>,
    );

    expect(screen.queryByText('This page reads  through one of these sources.')).toBeNull();
  });
});
