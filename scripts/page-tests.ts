import { format } from 'node:util';
import { afterEach, beforeEach, expect } from 'vitest';

if ('document' in globalThis) {
  const { configure } = await import('@testing-library/react');
  configure({
    asyncUtilTimeout: 5_000,
    /** To find what a screen reader is told, look for the role "status". */
    defaultIgnore: 'script, style, [data-slot="live-region"] *',
  });

  const printError = console.error;
  const errors: string[] = [];
  beforeEach(() => {
    console.error = (...args: readonly unknown[]) => {
      errors.push(format(...args));
      printError(...args);
    };
  });
  afterEach(() => {
    expect(errors.splice(0), 'React or the page printed an error').toEqual([]);
  });
}
