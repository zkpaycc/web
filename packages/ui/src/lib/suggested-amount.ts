export const DOLLAR_COINS: readonly string[] = ['USDC', 'USDT'];

/** Ten of any other coin can be a fortune, so there the merchant has to type the amount. */
export function suggestedAmount(symbol: string | undefined): string {
  return symbol !== undefined && DOLLAR_COINS.includes(symbol) ? '10.00' : '';
}
