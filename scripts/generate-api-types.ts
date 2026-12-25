import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const API_DIR = new URL('../apps/dashboard/src/api/', import.meta.url);
export const API_TYPES_FILE = fileURLToPath(new URL('types.gen.ts', API_DIR));

export async function generateApiTypes(): Promise<string> {
  const types = await openapiTS(new URL('openapi.json', API_DIR), {
    alphabetize: true,
    immutable: true,
    exportType: true,
  });
  return `// Made from openapi.json by \`pnpm generate:api\`. Do not edit.\n\n${astToString(types)}`;
}

const entryArg = process.argv[1];
if (entryArg !== undefined && path.resolve(entryArg) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(API_TYPES_FILE, await generateApiTypes());
}
