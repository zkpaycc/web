import { describe, expect, it } from 'vitest';
import { renderMarkdown, toMarkdown } from './markdown.ts';

const GUIDE = `# Webhooks & *events*

zkpay posts a \`signed\` event to [your server](/server).

## Handle an event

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

  it('gives headings ids to link to', () => {
    expect(renderMarkdown(GUIDE).html).toContain('<h2 id="handle-an-event">Handle an event</h2>');
  });

  it('colours code with classes, because our CSP blocks inline styles', () => {
    const { html } = renderMarkdown(GUIDE);

    expect(html).toContain('<span class="hljs-string">&#x27;&lt;yes&gt;&#x27;</span>');
    expect(html).not.toContain('style=');
  });

  it('lets a keyboard scroll wide code and tables', () => {
    const { html } = renderMarkdown(`${GUIDE}\n| a | b |\n| --- | --- |\n| 1 | 2 |\n`);

    expect(html).toContain('<div class="site-code"><pre tabindex="0"><code class="language-ts">');
    expect(html).toContain('<div class="zk-table-wrap" role="group" aria-label="Table" tabindex="0"><table class="zk-table">');
  });

  it('takes a code block without a language as plain text', () => {
    expect(renderMarkdown(`${GUIDE}\n\`\`\`\nzkpay1...\n\`\`\`\n`).html).toContain(
      '<code class="language-text">zkpay1...\n</code>',
    );
  });

  it.each([
    ['a heading', 'Just text.\n'],
    ['an opening paragraph', '# Words\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n'],
  ])('refuses a page without %s', (_missing, markdown) => {
    expect(() => renderMarkdown(markdown)).toThrow('A page opens with');
  });
});

describe('toMarkdown', () => {
  it('keeps headings, links, lists and code', () => {
    const html =
      '<h2>Fees</h2><p>It is <strong>0.5%</strong>, see <a href="/fees">the page</a>.</p>' +
      '<ul><li>One</li><li>Two</li></ul><pre><code class="language-sh">curl -d \'{"a": 1}\'\n</code></pre>';

    expect(toMarkdown(html)).toBe(
      [
        '## Fees',
        '',
        'It is **0.5%**, see [the page](/fees).',
        '',
        '- One',
        '- Two',
        '',
        '```sh',
        `curl -d '{"a": 1}'`,
        '```',
        '',
      ].join('\n'),
    );
  });

  it('numbers the steps of a list and keeps what belongs to a step under it', () => {
    const html = '<ol><li><h3>Pay</h3><p>Send it.</p></li><li>Wait.</li></ol>';

    expect(toMarkdown(html)).toBe('1. ### Pay\n\n   Send it.\n2. Wait.\n');
  });

  it('writes tables as tables', () => {
    const html =
      '<table><thead><tr><th>Network</th><th>Coins</th></tr></thead>' +
      '<tbody><tr><th scope="row">Base</th><td>USDC | ETH<br>and <p>more</p></td></tr></tbody></table>';

    expect(toMarkdown(html)).toBe(
      ['| Network | Coins |', '| --- | --- |', '| Base | USDC \\| ETH and more |', ''].join('\n'),
    );
  });

  it('leaves out drawings and controls', () => {
    const html =
      '<p>Before</p><svg><title>Logo</title></svg><button>Copy</button>' +
      '<fieldset><legend>Pick one</legend><label><input type="radio">By hand</label></fieldset><p>After</p>';

    expect(toMarkdown(html)).toBe('Before\n\nAfter\n');
  });
});
