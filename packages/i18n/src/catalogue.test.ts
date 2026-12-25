import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, englishMessages, loadMessages, type StatusFacts } from './index.ts';

const ARRIVED: StatusFacts = {
  network: '<network>',
  received: '<received>',
  asked: '<asked>',
  missing: '<missing>',
  surplus: '<surplus>',
  stray: '<stray>',
  strayNetwork: '<strayNetwork>',
  canStrayMove: true,
  minimum: '<minimum>',
  isWithRecipient: true,
};
const HARDLY_ANYTHING_KNOWN: StatusFacts = {
  ...ARRIVED,
  stray: undefined,
  strayNetwork: undefined,
  canStrayMove: false,
  minimum: undefined,
  isWithRecipient: false,
};

const STATUS_CARD = 'pay.status.cards.';
/** Reads groups of an address instead of a text, and has tests of its own. */
const SPELLING = 'ui.spellAddress';

type Texts = ReadonlyMap<string, string>;
type Say = (...values: unknown[]) => unknown;

/** Each value of a text is replaced by its number, such as "<1>". */
function textsOf(node: unknown, place: string): Texts {
  if (typeof node === 'string') return new Map([[place, node]]);
  if (typeof node === 'function') {
    const say = node as Say;
    if (place === SPELLING) return new Map();
    if (place.startsWith(STATUS_CARD)) {
      return new Map([
        ...textsOf(say(ARRIVED), place),
        ...textsOf(say(HARDLY_ANYTHING_KNOWN), `${place} with little known`),
      ]);
    }
    return textsOf(say(...Array.from({ length: say.length }, (_, index) => `<${String(index + 1)}>`)), place);
  }
  return new Map(
    Object.entries(node as object).flatMap(([key, child]) => [
      ...textsOf(child, place === '' ? key : `${place}.${key}`),
    ]),
  );
}

interface Rule {
  readonly breach: RegExp;
  readonly places?: RegExp;
  readonly exceptions?: Readonly<Record<string, string>>;
}

const RULES: Readonly<Record<string, Rule>> = {
  'a word from inside zkpay': {
    breach: /\b(?:chain|deposit\w*|forwarder|sweep\w*|swept|expir\w*|payout\w*|settle\w*)\b/i,
  },
  '"contract", where a payer reads it': {
    breach: /\bcontract/i,
    places: /^pay\.(?:amount|wallet|address|qr|status|steps|arrivals|receipt|warnings|problem)\./,
  },
  'an exclamation mark': { breach: /!/ },
  'a character that no keyboard types': { breach: /[^ -~]/ },
  'a fixed amount': {
    breach: /\d[.,]\d/,
    exceptions: {
      'pay.amount.notPlain': 'shows how to write any amount',
      'pay.forward.fee': 'the fee is the same for every payment',
      'pay.create.fee': 'the fee is the same for every payment',
      'pay.watchList.refusedFiles.too_many': 'the limit of this page',
    },
  },
  'a fixed address or id': { breach: /0x[0-9a-f]{4}|zkpay1[0-9a-z]/i },
};

function breachesOf(texts: Texts): string[] {
  return Object.entries(RULES).flatMap(([rule, { breach, places, exceptions = {} }]) =>
    [...texts]
      .filter(([place, text]) => breach.test(text) && (places?.test(place) ?? true) && !(place in exceptions))
      .map(([place]) => `${place} has ${rule}`),
  );
}

const english = textsOf(englishMessages, '');

describe('the English texts', () => {
  it('follow the copy rules', () => {
    expect(breachesOf(english)).toEqual([]);
  });

  it('would not get away with a breach', () => {
    const texts = new Map([
      ['pay.a', 'Your deposit has expired'],
      ['pay.b', 'We sweep it'],
      ['pay.status.c', 'The contract holds it'],
      ['pay.d', 'Paid!'],
      ['pay.e', 'Pay now \u2014 or later'],
      ['pay.f', 'Send 25.00'],
      ['pay.g', 'Send it to 0x7a3c'],
    ]);

    expect(breachesOf(texts)).toEqual([
      'pay.a has a word from inside zkpay',
      'pay.b has a word from inside zkpay',
      'pay.status.c has "contract", where a payer reads it',
      'pay.d has an exclamation mark',
      'pay.e has a character that no keyboard types',
      'pay.f has a fixed amount',
      'pay.g has a fixed address or id',
    ]);
  });

  it('need every exception to the rules', () => {
    for (const { breach, exceptions = {} } of Object.values(RULES)) {
      for (const place of Object.keys(exceptions)) expect(english.get(place), place).toMatch(breach);
    }
  });

  it('never call money on the wrong network safe', () => {
    const wrongNetwork = [...english].filter(([place]) => place.startsWith(`${STATUS_CARD}wrong_network`));

    expect(wrongNetwork.length).toBeGreaterThan(0);
    for (const [place, text] of wrongNetwork) expect(text, place).not.toMatch(/\bsafe/i);
  });
});

describe.each(SUPPORTED_LOCALES)('the texts in "%s"', (locale) => {
  const load = async (): Promise<Texts> => textsOf(await loadMessages(locale), '');
  const valuesIn = (text = ''): string[] => [...new Set(text.match(/<\w+>/g))].sort();

  it('say something everywhere', async () => {
    const texts = await load();

    expect([...texts.keys()]).toEqual([...english.keys()]);
    expect([...texts].filter(([, text]) => text.trim() === '' || text !== text.trim())).toEqual([]);
  });

  it('name the same values as the English ones', async () => {
    for (const [place, text] of await load()) expect(valuesIn(text), place).toEqual(valuesIn(english.get(place)));
  });

  it('answer all three questions about every status', async () => {
    const { cards, names } = (await loadMessages(locale)).pay.status;

    expect(Object.keys(names)).toEqual(Object.keys(cards));
    for (const [status, card] of Object.entries(cards)) {
      const { happened, safe, next } = card(ARRIVED);
      expect([happened, next], status).toEqual([expect.stringMatching(/\S/), expect.stringMatching(/\S/)]);
      expect(safe === undefined, status).toBe(status === 'waiting');
    }
  });
});

describe('the Arabic texts', () => {
  it('have no English sentence', async () => {
    const arabic = textsOf(await loadMessages('ar'), '');
    const threeWords = /[a-z][\w-]*(?: [a-z][\w-]*){2}/i;

    expect([...arabic].filter(([, text]) => threeWords.test(text))).toEqual([]);
  });

  it('have no dash, arrow or exclamation mark that a keyboard does not type', async () => {
    const arabic = textsOf(await loadMessages('ar'), '');

    expect([...arabic].filter(([, text]) => /[!\u2010-\u2015\u2190-\u21ff\u00b7]/.test(text))).toEqual([]);
  });
});
