export type Headers = Readonly<Record<string, string>>;

/** Reads a Cloudflare `_headers` file: each route, followed by its headers with an indent. */
export function parseHeadersFile(content: string): ReadonlyMap<string, Headers> {
  const routes = new Map<string, Record<string, string>>();
  let headers: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const text = line.trim();
    if (text === '' || text.startsWith('#')) continue;
    if (/^\S/.test(line)) {
      headers = {};
      routes.set(text, headers);
      continue;
    }
    const [, name, value] = /^([^:]+):\s*(.*)$/.exec(text) ?? [];
    if (name !== undefined && value !== undefined) headers[name.toLowerCase()] = value;
  }
  return routes;
}

export function parseCsp(csp: string): ReadonlyMap<string, string> {
  const directives = new Map<string, string>();
  for (const part of csp.split(';')) {
    const [name = '', ...sources] = part.trim().split(/\s+/);
    const directive = name.toLowerCase();
    if (directive !== '' && !directives.has(directive)) directives.set(directive, sources.join(' '));
  }
  return directives;
}
