// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savedFiles } from '../test/downloads.ts';
import { csvFile, saveFile } from './download.ts';

describe('csvFile', () => {
  it('quotes every cell, so that no text can start another one', async () => {
    const file = csvFile(['name', 'note'], [{ name: 'Acme, "Ltd"', note: null }]);

    expect(await file.text()).toBe('"name","note"\n"Acme, ""Ltd""",""\n');
    expect(file.type).toBe('text/csv');
  });
});

describe('saveFile', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hands the content to the browser under its name', () => {
    const files = savedFiles();
    const content = new Blob(['a']);

    saveFile('list.csv', content);

    expect(files).toEqual([{ name: 'list.csv', content }]);
  });
});
