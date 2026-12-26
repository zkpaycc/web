import { parseHeadersFile } from './headers-file.ts';

const LOCAL_APIS = 'http://127.0.0.1:* http://localhost:*';

export function localHeaders(headersFile: string): Record<string, string> {
  const site = parseHeadersFile(headersFile).get('/*');
  if (site === undefined) throw new Error('The headers file has no block for /*.');
  const headers: Record<string, string> = { ...site };
  delete headers['strict-transport-security'];
  return {
    ...headers,
    'content-security-policy': (headers['content-security-policy'] ?? '')
      .replace(/connect-src [^;]+/, (sources) => `${sources} ${LOCAL_APIS}`)
      .replace('; upgrade-insecure-requests', ''),
  };
}

/** A browser ignores `frame-ancestors` in a meta tag. */
export function metaPolicy(headersFile: string): string {
  return (localHeaders(headersFile)['content-security-policy'] ?? '').replace(
    /; frame-ancestors [^;]+/,
    '',
  );
}
