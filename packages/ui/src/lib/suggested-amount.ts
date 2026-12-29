export const DOLLAR_COINS: readonly string[] = ['USDC', 'USDT'];

export function suggestedAmount(symbol: string | undefined): string {
  return symbol !== undefined && DOLLAR_COINS.includes(symbol) ? '10.00' : '';
}
