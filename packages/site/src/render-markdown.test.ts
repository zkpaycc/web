import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './render-markdown.tsx';

const GUIDE = `# Webhooks & *events*

zkpay posts a **signed** event to [your server](/server).

## Handle an *event*

\`\`\`ts
const paid = '<yes>'; // done
\`\`\`
`;

describe('renderMarkdown', () => {
  it('takes the title from the heading and the description from the opening paragraph', () => {
    const { title, description } = renderMarkdown(GUIDE);

    expect(title).toBe('Webhooks & events');
    expect(description).toBe('zkpay posts a signed event to your server.');
  });

  it('gives the opening and the rest of the page apart, because the list of its sections stands between them', () => {
    const { opening, text } = renderMarkdown(GUIDE);

    expect(opening).toBe(
      '<h1>Webhooks &amp; <em>events</em></h1>\n' +
        '<p>zkpay posts a <strong>signed</strong> event to <a href="/server">your server</a>.</p>\n',
    );
    expect(text).toMatch(/^<h2/);
  });

  it('gives a heading an address, and a link to itself', () => {
    expect(renderMarkdown(GUIDE).text).toMatch(
      /^<h2 id="handle-an-event"><a href="#handle-an-event" [^>]*><span>Handle an <em>event<\/em><\/span><\/a><\/h2>/,
    );
  });

  it('colours code with classes, because our CSP blocks inline styles', () => {
    const { text } = renderMarkdown(GUIDE);

    expect(text).toContain('<span class="hljs-string">&#x27;&lt;yes&gt;&#x27;</span>');
    expect(text).not.toContain('style=');
  });

  it('keeps an option of a command in one piece, but lets a long word break', () => {
    const { text } = renderMarkdown(`${GUIDE}\nRun \`recover --key <file> --only-the-network-you-name\`.\n`);

    expect(text).toContain(
      '<code>recover <span class="whitespace-nowrap">--key</span> &lt;file&gt; --only-the-network-you-name</code>',
    );
  });

  it('takes a code block without a language as plain text', () => {
    expect(renderMarkdown(`${GUIDE}\n\`\`\`\nzkpay1...\n\`\`\`\n`).text).toContain(
      '<code class="language-text">zkpay1...\n</code>',
    );
  });

  it('names a table after the section it stands in', () => {
    const { text } = renderMarkdown(`${GUIDE}\n### Try *again*\n\n| a | b |\n| --- | --- |\n| 1 | *2* |\n`);

    expect(text).toMatch(/role="group" aria-label="Try again" tabindex="0"[^>]*><table/);
    expect(text).toMatch(/<td[^>]*><span><em>2<\/em><\/span><\/td>/);
  });

  it('lets an address in a table break after a slash, which a browser does not do by itself', () => {
    const { text } = renderMarkdown(`${GUIDE}\nzkpay.cc/faq & more\n\n| a |\n| --- |\n| zkpay.cc/faq & more |\n`);

    expect(text).toContain('<p>zkpay.cc/faq &amp; more</p>');
    expect(text).toMatch(/<td[^>]*><span>zkpay\.cc\/<wbr class="[^"]+"\/>faq &amp; more<\/span><\/td>/);
  });

  it('shows a quote as a note', () => {
    expect(renderMarkdown(`${GUIDE}\n> Only *testnets* are open.\n`).text).toMatch(
      /role="note".*<p>Only <em>testnets<\/em> are open\.<\/p>/s,
    );
  });

  it.each([
    ['without a heading', 'Just text.\n', 'A page opens with a heading and a paragraph'],
    ['without an opening paragraph', '# Words\n\n| a |\n| --- |\n| 1 |\n', 'A page opens with a heading and a paragraph'],
    ['with a heading that no page has a look for', `${GUIDE}\n#### Too deep\n`, '"Too deep" is a heading below the third level'],
    ['with code in a language it cannot colour', `${GUIDE}\n\`\`\`rust\nfn\n\`\`\`\n`, 'There are no colours for code in "rust"'],
  ])('refuses a page %s', (_problem, markdown, message) => {
    expect(() => renderMarkdown(markdown)).toThrow(message);
  });
});
