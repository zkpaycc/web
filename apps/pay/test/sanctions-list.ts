import { SANCTIONS_CONTRACT } from '../src/sanctions-check.ts';

export function asksSanctionsList(init: RequestInit | undefined): boolean {
  return typeof init?.body === 'string' && init.body.includes(SANCTIONS_CONTRACT);
}
