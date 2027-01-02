import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parse } from 'yaml';
import { findInLines, listFiles, listSources, readFile, report, type Violation } from './repo.ts';

const SDK_PACKAGES = ['@zkpay/chains', '@zkpay/checkout', '@zkpay/core', '@zkpay/registry', '@zkpay/sdk'] as const;
const DEP_SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'] as const;
const SDK_RELEASE_FILE = 'packages/ui/src/lib/sdk-release.ts';
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const HARDCODED_VERSION_RULES = [
  {
    pattern: /@zkpay\/(?:core|registry|chains|sdk|checkout)@\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/g,
    message: `read the version from @zkpay/ui/lib/sdk-release or use a {{...}} token in docs instead`,
  },
  {
    pattern: /\bzkpay-recover@\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/g,
    message: `read RECOVER_CLI from @zkpay/ui/lib/sdk-release or use {{RECOVER_CLI}} in docs instead`,
  },
] as const;

function minorOf(version: string): string {
  return version.split('.', 2).join('.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCatalog(rootDir: string, violations: Violation[]): Map<string, string> {
  const catalog = new Map<string, string>();
  const workspaceFile = path.join(rootDir, 'pnpm-workspace.yaml');
  if (!fs.existsSync(workspaceFile)) {
    violations.push({ file: 'pnpm-workspace.yaml', message: 'missing pnpm-workspace.yaml' });
    return catalog;
  }

  const parsed: unknown = parse(readFile(rootDir, 'pnpm-workspace.yaml'));
  const rawCatalog = isRecord(parsed) ? parsed['catalog'] : undefined;
  if (!isRecord(rawCatalog)) {
    violations.push({ file: 'pnpm-workspace.yaml', message: 'missing catalog section for @zkpay/* packages' });
    return catalog;
  }

  for (const pkg of SDK_PACKAGES) {
    const version = rawCatalog[pkg];
    if (typeof version !== 'string' || !SEMVER.test(version)) {
      violations.push({
        file: 'pnpm-workspace.yaml',
        message: `catalog entry "${pkg}" must be an exact semver string`,
      });
      continue;
    }
    catalog.set(pkg, version);
  }

  const minors = new Set([...catalog.values()].map(minorOf));
  if (minors.size > 1) {
    violations.push({
      file: 'pnpm-workspace.yaml',
      message: `catalog @zkpay/* packages must share one major.minor release, found: ${[...catalog.entries()].map(([name, ver]) => `${name}@${ver}`).join(', ')}`,
    });
  }

  return catalog;
}

function checkPackageJsonCatalogUsage(rootDir: string, violations: Violation[]): void {
  const sdkPackageSet = new Set<string>(SDK_PACKAGES);
  const files = listFiles(rootDir, 'package.json', 'apps/*/package.json', 'packages/*/package.json');
  for (const file of files) {
    const parsed: unknown = JSON.parse(readFile(rootDir, file));
    if (!isRecord(parsed)) continue;
    for (const section of DEP_SECTIONS) {
      const deps = parsed[section];
      if (!isRecord(deps)) continue;
      for (const [name, spec] of Object.entries(deps)) {
        if (sdkPackageSet.has(name) && spec !== 'catalog:') {
          violations.push({
            file,
            message: `"${name}" in ${section} must use "catalog:", found ${JSON.stringify(spec)}`,
          });
        }
      }
    }
  }
}

function readSdkReleaseConstants(rootDir: string, violations: Violation[]): Map<string, string> {
  const constants = new Map<string, string>();
  const filePath = path.join(rootDir, SDK_RELEASE_FILE);
  if (!fs.existsSync(filePath)) {
    violations.push({ file: SDK_RELEASE_FILE, message: 'missing centralized SDK release constants file' });
    return constants;
  }

  const source = readFile(rootDir, SDK_RELEASE_FILE);
  const tree = ts.createSourceFile(SDK_RELEASE_FILE, source, ts.ScriptTarget.Latest, true);
  for (const statement of tree.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const isExported = statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
    if (!isExported) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.initializer === undefined) continue;
      if (ts.isStringLiteralLike(declaration.initializer)) {
        constants.set(declaration.name.text, declaration.initializer.text);
      }
    }
  }
  return constants;
}

function checkSdkReleaseModule(
  rootDir: string,
  catalog: ReadonlyMap<string, string>,
  violations: Violation[],
): void {
  const constants = readSdkReleaseConstants(rootDir, violations);
  const checkoutVersion = constants.get('CHECKOUT_VERSION');
  const recoverCliVersion = constants.get('RECOVER_CLI_VERSION');

  if (checkoutVersion === undefined || !SEMVER.test(checkoutVersion)) {
    violations.push({
      file: SDK_RELEASE_FILE,
      message: 'exported CHECKOUT_VERSION must be an exact semver string literal',
    });
  } else {
    const catalogCheckout = catalog.get('@zkpay/checkout');
    if (catalogCheckout !== undefined && checkoutVersion !== catalogCheckout) {
      violations.push({
        file: SDK_RELEASE_FILE,
        message: `CHECKOUT_VERSION "${checkoutVersion}" must match catalog "@zkpay/checkout" "${catalogCheckout}"`,
      });
    }
  }

  if (recoverCliVersion === undefined || !SEMVER.test(recoverCliVersion)) {
    violations.push({
      file: SDK_RELEASE_FILE,
      message: 'exported RECOVER_CLI_VERSION must be an exact semver string literal',
    });
  } else {
    const catalogRegistry = catalog.get('@zkpay/registry');
    if (catalogRegistry !== undefined && minorOf(recoverCliVersion) !== minorOf(catalogRegistry)) {
      violations.push({
        file: SDK_RELEASE_FILE,
        message: `RECOVER_CLI_VERSION "${recoverCliVersion}" must share the major.minor release of catalog "@zkpay/registry" "${catalogRegistry}"`,
      });
    }
  }
}

export function checkSdkVersions(rootDir: string): Violation[] {
  const violations: Violation[] = [];
  const catalog = readCatalog(rootDir, violations);
  checkPackageJsonCatalogUsage(rootDir, violations);
  checkSdkReleaseModule(rootDir, catalog, violations);

  const sourceFiles = listSources(rootDir, 'ts', 'tsx', 'md', 'html').filter(
    (file) => file !== SDK_RELEASE_FILE,
  );
  violations.push(...findInLines(rootDir, sourceFiles, HARDCODED_VERSION_RULES));
  return violations;
}

if (import.meta.main) {
  report(
    checkSdkVersions(process.cwd()),
    'all @zkpay/* packages use the workspace catalog and no UI or guide hardcodes SDK versions',
  );
}
