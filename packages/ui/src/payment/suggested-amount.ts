export const DOLLAR_COINS: readonly string[] = ['USDC', 'USDT'];

/** What a create form starts with. Ten of any other coin can be a fortune, so there the merchant has to type it. */
export function suggestedAmount(symbol: string | undefined): string {
  return symbol !== undefined && DOLLAR_COINS.includes(symbol) ? '10.00' : '';
}
