import { parseHeadersFile } from './headers-file.ts';

const LOCAL_APIS = 'http://127.0.0.1:* http://localhost:*';

/** The headers of a site, read from its `_headers` file, for a server on this computer. */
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

/** The same policy for a meta tag, where a browser ignores `frame-ancestors`. */
export function metaPolicy(headersFile: string): string {
  return (localHeaders(headersFile)['content-security-policy'] ?? '').replace(
    /; frame-ancestors [^;]+/,
    '',
  );
}
