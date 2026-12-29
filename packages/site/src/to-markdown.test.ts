import { describe, expect, it } from 'vitest';
import { toMarkdown } from './to-markdown.ts';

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

  it('writes a heading that links to itself as a plain heading', () => {
    expect(toMarkdown('<h2 id="fees"><a href="#fees">Fees</a></h2>')).toBe('## Fees\n');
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

  it('names a picture that is a link, so that the link has words', () => {
    const html = '<p><a href="/checkout"><span role="img" aria-label="Open the checkout"><b>10 USDC</b></span></a></p>';

    expect(toMarkdown(html)).toBe('[Open the checkout](/checkout)\n');
  });

  it('leaves out drawings, controls and lists of links to the page itself', () => {
    const html =
      '<p>Before</p><nav><details><summary>On this page</summary><a href="#fees">Fees</a></details></nav>' +
      '<svg><title>Logo</title></svg><button>Copy</button><div role="img"><p>A screen</p></div>' +
      '<fieldset><legend>Pick one</legend><label><input type="radio">By hand</label></fieldset><p>After</p>';

    expect(toMarkdown(html)).toBe('Before\n\nAfter\n');
  });
});
