export type RouteMode = 'hosted' | 'mirror';

const RAW_MODE: unknown = import.meta.env['VITE_ROUTE_MODE'];
const IS_SINGLEFILE: boolean = import.meta.env['VITE_MIRROR_SINGLEFILE'] === '1';

export const ROUTE_MODE: RouteMode =
  RAW_MODE === 'mirror' || IS_SINGLEFILE ? 'mirror' : 'hosted';

export function isHosted(): boolean {
  return ROUTE_MODE === 'hosted';
}

export function isMirror(): boolean {
  return ROUTE_MODE === 'mirror';
}
