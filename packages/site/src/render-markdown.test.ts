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

  it('names a table above the first section after the page', () => {
    const { text } = renderMarkdown('# Glossary\n\nWhat words mean.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n');

    expect(text).toContain('aria-label="Glossary"');
  });

  it('labels each cell of a table with three columns, because on a phone each row is a list', () => {
    const { text } = renderMarkdown(`${GUIDE}\n| Code | \`status\` | Fix |\n| --- | --- | --- |\n| a | 400 | Wait |\n`);

    expect(text).toMatch(/<table[^>]*data-stacks=""/);
    expect([...text.matchAll(/<td[^>]*data-label="([^"]*)"/g)].map(([, label]) => label)).toEqual(['Code', 'status', 'Fix']);
  });

  it('keeps a table with two columns a table on a phone', () => {
    expect(renderMarkdown(`${GUIDE}\n| a | b |\n| --- | --- |\n| 1 | 2 |\n`).text).not.toContain('data-stacks');
  });

  it('makes a link that is alone in its cell large enough for a finger', () => {
    const { text } = renderMarkdown(`${GUIDE}\n| a | b |\n| --- | --- |\n| [x](/x) | see [y](/y) |\n`);

    expect(text.match(/<td[^>]*data-link=""/g)).toHaveLength(1);
  });

  it('lets an address in a table break after a slash, which a browser does not do by itself', () => {
    const { text } = renderMarkdown(`${GUIDE}\nzkpay.cc/faq & more\n\n| a |\n| --- |\n| zkpay.cc/faq & more |\n`);

    expect(text).toContain('<p>zkpay.cc/faq &amp; more</p>');
    expect(text).toMatch(/<td[^>]*><span>zkpay\.cc\/<wbr class="[^"]+"\/>faq &amp; more<\/span><\/td>/);
  });

  it.each([
    ['a quote', '> Only *testnets* are open.', 'Note', 'info'],
    ['a tip', '> [!TIP]\n> Only *testnets* are open.', 'Tip', 'success'],
    ['a warning', '> [!WARNING]\n> Only *testnets* are open.', 'Warning', 'warning'],
  ])('shows %s as a note of its own kind', (_kind, markdown, label, variant) => {
    const { text } = renderMarkdown(`${GUIDE}\n${markdown}\n`);

    expect(text).toMatch(/role="note".*<p>Only <em>testnets<\/em> are open\.<\/p>/s);
    expect(text).toContain(`data-variant="${variant}"`);
    expect(text).toContain(`aria-label="${label}"`);
    expect(text).not.toContain('[!');
  });

  it('offers samples that follow each other as a choice of languages', () => {
    const { text } = renderMarkdown(`${GUIDE}\nPick one:\n\n\`\`\`sh\ncurl x\n\`\`\`\n\n\`\`\`ts\nawait x();\n\`\`\`\n`);
    const [choice = ''] = text.match(/<figure data-slot="code-block"[^>]*data-tabs.*?<\/figure>/s) ?? [];

    expect([...choice.matchAll(/<input[^>]*value="(\w+)"/g)].map(([, language]) => language)).toEqual(['sh', 'ts']);
    expect(choice.match(/checked=""/g)).toHaveLength(1);
    expect(choice).toContain('>curl<');
    expect(choice).toContain('class="language-ts"');
    expect(text.match(/data-slot="copy-code"/g)).toHaveLength(2);
  });

  it('refuses more languages than the styles can switch between', () => {
    const samples = ['sh', 'ts', 'python', 'go', 'php', 'json'].map((language) => `\`\`\`${language}\na\n\`\`\`\n`);

    expect(() => renderMarkdown(`${GUIDE}\n${samples.join('\n')}`)).toThrow('5 samples, not 6');
  });

  it('keeps samples in the same language apart, because they are not a choice', () => {
    const { text } = renderMarkdown(`${GUIDE}\n\`\`\`sh\na\n\`\`\`\n\n\`\`\`sh\nb\n\`\`\`\n`);

    expect(text).not.toContain('data-tabs');
  });

  it('draws numbered headings as steps that end where the next section starts', () => {
    const { text } = renderMarkdown(`${GUIDE}\n## 1. Create it\n\nOne.\n\n## 2. Ship *it*\n\nTwo.\n\n## Next\n\nMore.\n`);
    const steps = text.match(/<div data-slot="step".*?<\/div>/gs) ?? [];

    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatch(/<h2 id="create-it" data-step="1"><a href="#create-it"[^>]*><span>Create it<\/span>/);
    expect(steps[0]).toContain('<p>One.</p>');
    expect(steps[1]).toContain('<h2 id="ship-it" data-step="2">');
    expect(steps[1]).not.toContain('More.');
  });

  it.each([
    ['without a heading', 'Just text.\n', 'A page opens with a heading and a paragraph'],
    ['without an opening paragraph', '# Words\n\n| a |\n| --- |\n| 1 |\n', 'A page opens with a heading and a paragraph'],
    ['with a heading that no page has a look for', `${GUIDE}\n#### Too deep\n`, '"Too deep" is a heading below the third level'],
    ['with code in a language it cannot colour', `${GUIDE}\n\`\`\`rust\nfn\n\`\`\`\n`, 'There are no colours for code in "rust"'],
    ['with a note of a kind it does not know', `${GUIDE}\n> [!CAUTION]\n> Hot.\n`, 'There is no note of the kind "CAUTION"'],
  ])('refuses a page %s', (_problem, markdown, message) => {
    expect(() => renderMarkdown(markdown)).toThrow(message);
  });
});
