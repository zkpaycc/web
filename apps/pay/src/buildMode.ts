const IS_MIRROR =
  import.meta.env['VITE_ROUTE_MODE'] === 'mirror' || import.meta.env['VITE_MIRROR_SINGLEFILE'] === '1';

/** Anybody can run a mirror, which must never ask zkpay. */
export function isHosted(): boolean {
  return !IS_MIRROR;
}
