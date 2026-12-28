/** The last second that a `Date` can show with a year of four digits. An id can hold far more. */
const LAST_SHOWN_SECOND = 253_402_300_799n;

export function readPriceHold(
  seconds: bigint,
  now = Date.now(),
): { readonly until: Date | undefined; readonly hasEnded: boolean } {
  return {
    until: seconds > LAST_SHOWN_SECOND ? undefined : new Date(Number(seconds) * 1000),
    hasEnded: seconds * 1000n < BigInt(now),
  };
}
