import { describe, expect, it } from 'vitest';
import { findPassages, passagesOf } from './search.ts';

const COPIES = [
  {
    path: '/webhooks',
    title: 'Webhooks',
    section: 'Handle payments',
    markdown: `# Webhooks

zkpay posts a signed event to your server.

## Retries

We try [again](/api) for hours. Send \`resend\` to repeat it.

\`\`\`sh
curl https://example.test/events
\`\`\`

## 1. Verify the *signature*

> [!WARNING]
> Compare the bytes.

| Header | What |
| --- | --- |
| \`webhook-id\` | The id |
`,
  },
  { path: '/', title: 'Overview', section: '', markdown: '# Overview\n\nRead about retries and webhooks.\n' },
];

describe('passagesOf', () => {
  const passages = passagesOf(COPIES);

  it('cuts a page at its headings, with the address of each', () => {
    expect(passages.map(({ href, title, partOf }) => [href, title, partOf])).toEqual([
      ['/webhooks', 'Webhooks', 'Handle payments'],
      ['/webhooks#retries', 'Retries', 'Webhooks'],
      ['/webhooks#verify-the-signature', 'Verify the signature', 'Webhooks'],
      ['/', 'Overview', ''],
    ]);
  });

  it('keeps the words and drops the Markdown around them', () => {
    expect(passages[1]?.text).toBe('We try again for hours. Send resend to repeat it. curl https://example.test/events');
    expect(passages[2]?.text).toBe('Compare the bytes. Header What webhook-id The id');
  });
});

describe('findPassages', () => {
  const passages = passagesOf(COPIES);
  const find = (query: string): string[] => findPassages(passages, query).map(({ href }) => href);

  it('puts a page with that title first, then headings, then text', () => {
    expect(find('webhooks')).toEqual(['/webhooks', '/webhooks#verify-the-signature', '/', '/webhooks#retries']);
    expect(find('retr')).toEqual(['/webhooks#retries', '/']);
  });

  it('wants every word, in any order and any case', () => {
    expect(find('EVENT signed')).toEqual(['/webhooks']);
    expect(find('signed nothing')).toEqual([]);
  });

  it('finds the start of a word, and also a part of a name with a hyphen or an underscore', () => {
    expect(find('webhook-id')).toEqual(['/webhooks#verify-the-signature']);
    expect(find('ebhook')).toEqual([]);
  });

  it('finds a word in the singular and in the plural', () => {
    expect(findPassages(passages, 'webhook retry')[0]?.href).toBe('/webhooks#retries');
    expect(findPassages(passages, 'servers').map(({ href }) => href)).toEqual(['/webhooks']);
  });

  it('finds nothing for an empty search', () => {
    expect(find('  ')).toEqual([]);
  });

  it('shows the words around the first hit', () => {
    const [hit] = findPassages(passages, 'repeat');

    expect(hit?.excerpt).toBe('We try again for hours. Send resend to repeat it. curl https://example.test/events');
  });

  it('cuts a long text on both sides of the hit', () => {
    const markdown = `# A\n\n${'far '.repeat(60)}hit ${'on '.repeat(80)}`;
    const [hit] = findPassages(passagesOf([{ path: '/a', title: 'A', section: '', markdown }]), 'hit');

    expect(hit?.excerpt).toMatch(/^\.\.\.(far )+hit (on )+on\.\.\.$/);
  });
});
