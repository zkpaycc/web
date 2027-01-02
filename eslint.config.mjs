import path from 'node:path';
import js from '@eslint/js';
import tailwindcss from 'eslint-plugin-better-tailwindcss';
import { getDefaultSelectors } from 'eslint-plugin-better-tailwindcss/defaults';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import tseslint from 'typescript-eslint';

const CLASS_CONSTANTS = { kind: 'variable', name: '_CLASSES$', match: [{ type: 'strings' }] };

const NOT_MIRRORED = '^(?:.*:)?-?(?:(?:scroll-)?[mp][tb]|top|bottom|border-[tb]|(?:min-|max-)?[hw]|size)(?:-|$)';

const NETWORK_ID = '(?:eip155:\\d+|solana:[1-9A-HJ-NP-Za-km-z]{32}|sui:(?:mainnet|testnet|devnet))(?:$|[:\\/])';
const FROM_THE_REGISTRY = 'Read networks from the registry, so that a new one needs no change here.';
const NO_NETWORK_ID = [`Literal[value=/^${NETWORK_ID}/]`, `TemplateElement[value.raw=/^${NETWORK_ID}/]`].map(
  (selector) => ({ selector, message: FROM_THE_REGISTRY }),
);
const NO_NAMED_NETWORK = [
  "ImportDeclaration[source.value='@zkpay/registry'] > ImportSpecifier[imported.name='NETWORKS']",
  "ImportDeclaration[source.value='@zkpay/registry'] > ImportNamespaceSpecifier",
  "ExportNamedDeclaration[source.value='@zkpay/registry'] > ExportSpecifier[local.name='NETWORKS']",
].map((selector) => ({ selector, message: FROM_THE_REGISTRY }));

const FILES_THAT_CHOOSE_A_NETWORK = [
  'packages/ui/src/lib/suggested-networks.ts',
  'apps/pay/src/sanctions-check.ts',
  'packages/wallets/src/verified.ts',
];

const DESIGN_SYSTEM_FILES = [
  'packages/ui/{src,gallery}/**/*.{ts,tsx}',
  'apps/{pay,dashboard}/src/**/*.{ts,tsx}',
];
const SITE_FILES = ['packages/site/src/**/*.{ts,tsx}', 'apps/{docs,homepage}/src/**/*.{ts,tsx}'];

const EXACT_VALUE_NAME =
  /^(?:address|depositAddress|destination|paymentId|paymentRef|txHash|tx_hash|hash|digest|signature|owner_signature|id|ref)$|(?:Address|PaymentId|PaymentRef|TxHash|TransactionHash|Signature)$/;
const ALLOWED_EXACT_VALUE_HELPER = /^(?:has|is|check|spell|format|short|shorten|copy|open|show|hide|validate|maybe)/;
const MESSAGE_OBJECT_NAMES = new Set([
  'text',
  'strings',
  'messages',
  'labels',
  'record',
  'receipt',
  'details',
  'explorer',
  'create',
  'lookup',
  'problem',
]);
const SAFE_JSX_WRAPPERS = new Set([
  'CopyValue',
  'IdText',
  'AddressBlock',
  'PaymentRef',
  'TransactionLink',
  'Code',
  'bdi',
  'code',
  'pre',
]);

/**
 * @typedef {{ type: string; name?: string; computed?: boolean; object?: AstNode; property?: AstNode; parent?: AstNode; openingElement?: { name: AstNode }; left?: AstNode; properties?: AstNode[]; value?: AstNode; params?: AstNode[]; key?: AstNode; expression?: AstNode; expressions?: AstNode[] }} AstNode
 */

/** @param {string} name */
function isExactValueIdentifier(name) {
  return EXACT_VALUE_NAME.test(name) && !ALLOWED_EXACT_VALUE_HELPER.test(name);
}

/** @param {AstNode | undefined} node */
function rootObjectName(node) {
  let current = node;
  while (current?.type === 'MemberExpression') current = current.object;
  return current?.type === 'Identifier' ? (current.name ?? '') : '';
}

/** @param {AstNode | undefined} node @returns {string | null} */
function expressionExactName(node) {
  if (!node) return null;
  if (node.type === 'Identifier' && typeof node.name === 'string' && isExactValueIdentifier(node.name)) {
    return node.name;
  }
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property?.type === 'Identifier' &&
    typeof node.property.name === 'string' &&
    !MESSAGE_OBJECT_NAMES.has(rootObjectName(node.object)) &&
    isExactValueIdentifier(node.property.name)
  ) {
    return node.property.name;
  }
  return null;
}

/** @param {{ name: AstNode } | undefined} openingElement @returns {string} */
function jsxElementName(openingElement) {
  const name = openingElement?.name;
  if (!name) return '';
  if (name.type === 'JSXIdentifier') return name.name ?? '';
  if (name.type === 'JSXMemberExpression') return name.property?.name ?? '';
  return '';
}

/** @param {AstNode} node @returns {boolean} */
function isInsideSafeWrapper(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === 'JSXElement' && SAFE_JSX_WRAPPERS.has(jsxElementName(current.openingElement))) {
      return true;
    }
  }
  return false;
}

/** @type {import('eslint').ESLint.Plugin} */
const zkpayPlugin = {
  rules: {
    'no-bare-exact-values-in-messages': {
      meta: {
        type: 'problem',
        docs: { description: 'Refuse an address, id, ref, transaction hash or signature in an i18n message.' },
        schema: [],
      },
      create(context) {
        /** @param {AstNode | undefined} param */
        function checkParam(param) {
          if (!param) return;
          if (param.type === 'Identifier' && typeof param.name === 'string' && isExactValueIdentifier(param.name)) {
            context.report({
              node: /** @type {import('estree').Node} */ (/** @type {unknown} */ (param)),
              message: `A message never takes "${param.name}". Show it beside the text in CopyValue, IdText or bdi.`,
            });
          } else if (param.type === 'AssignmentPattern') {
            checkParam(param.left);
          } else if (param.type === 'ObjectPattern' && param.properties) {
            for (const prop of param.properties) {
              if (prop.type === 'Property') checkParam(prop.value);
            }
          }
        }
        /** @param {unknown} rawNode */
        function checkFn(rawNode) {
          const node = /** @type {AstNode} */ (rawNode);
          if (
            node.parent?.type === 'Property' &&
            node.parent.key?.type === 'Identifier' &&
            node.parent.key.name === 'spellAddress'
          ) {
            return;
          }
          for (const param of node.params ?? []) checkParam(param);
        }
        return { ArrowFunctionExpression: checkFn, FunctionExpression: checkFn };
      },
    },
    'no-bare-exact-values-in-jsx': {
      meta: {
        type: 'problem',
        docs: { description: 'Refuse a bare address, id, ref, transaction hash or signature in JSX.' },
        schema: [],
      },
      create(context) {
        return {
          /** @param {unknown} rawNode */
          JSXExpressionContainer(rawNode) {
            const node = /** @type {AstNode} */ (rawNode);
            if (node.parent?.type !== 'JSXElement' && node.parent?.type !== 'JSXFragment') return;
            if (isInsideSafeWrapper(node)) return;
            const expr = node.expression;
            const direct = expressionExactName(expr);
            if (direct !== null && expr) {
              context.report({
                node: /** @type {import('estree').Node} */ (/** @type {unknown} */ (expr)),
                message: `"${direct}" must sit in CopyValue, IdText or bdi, never bare in JSX.`,
              });
              return;
            }
            if (expr?.type === 'TemplateLiteral' && expr.expressions) {
              for (const part of expr.expressions) {
                const found = expressionExactName(part);
                if (found !== null) {
                  context.report({
                    node: /** @type {import('estree').Node} */ (/** @type {unknown} */ (part)),
                    message: `"${found}" must sit in CopyValue, IdText or bdi, never bare in JSX.`,
                  });
                }
              }
            }
          },
        };
      },
    },
  },
};

export default defineConfig(
  includeIgnoreFile(path.join(import.meta.dirname, '.gitignore')),
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.mjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
          minimumDescriptionLength: 10,
        },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^(?:ethers|siwe)(?:/|$)', message: 'Use viem, our one library for EVM chains.' }] },
      ],
    },
  },
  {
    files: ['{apps,packages}/*/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...NO_NETWORK_ID,
        ...NO_NAMED_NETWORK,
        {
          selector: 'Literal[value=/^0xef0100$/i]',
          message: 'Import isEip7702Delegation from @zkpay/chains/evm instead of hard-coding the prefix.',
        },
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.object.name='bcs'][callee.property.name='struct'] > Literal.arguments:first-child[value=/^(?:Swept|FeesCollected)$/]",
          message: 'Import Sui Swept/FeesCollected event parsers from @zkpay/chains/sui.',
        },
        {
          selector:
            "Literal[value=/^(?:Swept\\(address,address,address,bytes32,uint256,uint256,bool\\)|Received\\(address,address,address,uint256\\)|0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef)$/i]",
          message: 'Import EVM_EVENT_TOPICS from @zkpay/chains/evm instead of hard-coding event signatures or topics.',
        },
      ],
    },
  },
  {
    files: ['apps/dashboard/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^(?:ethers|siwe)(?:/|$)', message: 'Use viem, our one library for EVM chains.' },
            {
              regex: '^(?:@zkpay/chains(?:/|$)|@zkpay/sdk/(?:evm|solana|sui)(?:/|$))',
              message: 'Dashboard stays chain-agnostic; use @zkpay/sdk and @zkpay/core instead.',
            },
          ],
        },
      ],
    },
  },
  {
    files: FILES_THAT_CHOOSE_A_NETWORK,
    rules: { 'no-restricted-syntax': ['error', ...NO_NETWORK_ID] },
  },
  {
    files: [...DESIGN_SYSTEM_FILES, ...SITE_FILES],
    plugins: { 'better-tailwindcss': tailwindcss },
    settings: {
      'better-tailwindcss': {
        entryPoint: 'packages/ui/src/styles/globals.css',
        selectors: [...getDefaultSelectors(), CLASS_CONSTANTS],
      },
    },
    rules: {
      'better-tailwindcss/no-unknown-classes': ['error', { ignore: ['^not-prose$'] }],
      'better-tailwindcss/no-conflicting-classes': 'error',
      'better-tailwindcss/no-concatenated-classes': 'error',
      'better-tailwindcss/no-deprecated-classes': 'error',
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
      'better-tailwindcss/enforce-canonical-classes': 'error',
      'better-tailwindcss/enforce-consistent-class-order': 'error',
      'better-tailwindcss/enforce-logical-properties': ['error', { ignore: [NOT_MIRRORED] }],
    },
  },
  {
    files: SITE_FILES,
    settings: { 'better-tailwindcss': { entryPoint: 'packages/site/src/site.css' } },
  },
  {
    files: ['apps/homepage/src/**/*.{ts,tsx}'],
    settings: { 'better-tailwindcss': { entryPoint: 'apps/homepage/src/homepage.css' } },
  },
  {
    files: ['apps/pay/src/**/*.{ts,tsx}'],
    settings: { 'better-tailwindcss': { entryPoint: 'apps/pay/src/pay.css' } },
  },
  {
    files: ['packages/i18n/src/{pay,ui}.*.ts'],
    plugins: { zkpay: zkpayPlugin },
    rules: { 'zkpay/no-bare-exact-values-in-messages': 'error' },
  },
  {
    files: ['apps/{pay,dashboard}/src/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    plugins: { zkpay: zkpayPlugin },
    rules: { 'zkpay/no-bare-exact-values-in-jsx': 'error' },
  },
);
