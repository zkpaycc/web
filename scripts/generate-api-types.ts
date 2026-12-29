import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import openapiTS, { astToString } from 'openapi-typescript';

const DEFAULT_SOURCE = 'https://api.zkpay.cc/v2/openapi.json';
const API_TYPES_FILE = fileURLToPath(
  new URL('../apps/dashboard/src/api/types.gen.ts', import.meta.url),
);

async function generateApiTypes(source: string): Promise<string> {
  const input =
    source.startsWith('http://') || source.startsWith('https://')
      ? new URL(source)
      : pathToFileURL(path.resolve(source));
  const types = await openapiTS(input, {
    alphabetize: true,
    immutable: true,
    exportType: true,
  });
  return `// Made by \`pnpm generate:api\`. Do not edit.\n\n${astToString(types)}`;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    from: { type: 'string' },
  },
});

const source = values.from ?? positionals[0] ?? DEFAULT_SOURCE;
fs.writeFileSync(API_TYPES_FILE, await generateApiTypes(source));
console.log(`Wrote ${API_TYPES_FILE} from ${source}`);
