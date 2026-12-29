import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { ExternalLink } from '@zkpay/ui/components/link';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import { Page } from '../components/Page.tsx';

type Mode = 'single' | 'channel';
type Framework = 'nextjs' | 'express' | 'html' | 'python' | 'go' | 'php';

const FRAMEWORKS: readonly { readonly id: Framework; readonly label: string }[] = [
  { id: 'nextjs', label: 'Next.js / React' },
  { id: 'express', label: 'Express' },
  { id: 'html', label: 'Plain HTML' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'php', label: 'PHP' },
];

function snippetFor(
  framework: Framework,
  mode: Mode,
  merchantId: string,
  evmDest: string,
  solanaDest: string,
): string {
  const destHint = evmDest !== '' ? evmDest : solanaDest !== '' ? solanaDest : '0xYOUR_DESTINATION';
  const network = evmDest !== '' ? 'base-sepolia' : 'solana-devnet';

  if (mode === 'channel') {
    switch (framework) {
      case 'html':
        return `<script type="module" src="https://unpkg.com/@zkpay/checkout/dist/browser.js"></script>\n<zkpay-channel\n  payment-id="zkpay1_YOUR_CHANNEL_ID"\n  expected-destination="${destHint}"\n></zkpay-channel>`;
      case 'nextjs':
        return `// app/api/deposit-channel/route.ts\nimport { createZkpay } from '@zkpay/sdk';\n\nconst zkpay = createZkpay({\n  apiKey: process.env.ZKPAY_API_KEY,\n  destinations: { ${evmDest !== '' ? `evm: '${evmDest}'` : `solana: '${destHint}'`} },\n});\n\nexport async function POST(req: Request) {\n  const { customerId } = await req.json();\n  const channel = await zkpay.getOrCreateChannel({\n    network: '${network}',\n    asset: 'USDC',\n    referenceId: \`customer:\${customerId}\`,\n  });\n  return Response.json({ paymentId: channel.payment.id, address: channel.depositAddress });\n}`;
      case 'express':
        return `import express from 'express';\nimport { createZkpay } from '@zkpay/sdk';\n\nconst zkpay = createZkpay({\n  apiKey: process.env.ZKPAY_API_KEY,\n  destinations: { ${evmDest !== '' ? `evm: '${evmDest}'` : `solana: '${destHint}'`} },\n});\n\napp.post('/deposit-channel', express.json(), async (req, res) => {\n  const channel = await zkpay.getOrCreateChannel({\n    network: '${network}',\n    asset: 'USDC',\n    referenceId: \`customer:\${req.body.customerId}\`,\n  });\n  res.json({ paymentId: channel.payment.id, address: channel.depositAddress });\n});`;
      case 'python':
        return `import os, requests\n\nres = requests.post(\n    "https://api.zkpay.cc/v2/payments",\n    headers={"Authorization": f"Bearer {os.environ['ZKPAY_API_KEY']}"},\n    json={\n        "network": "${network}",\n        "asset": "USDC",\n        "kind": "per_customer",\n        "reuse_channel": True,\n        "reference_id": "customer:user_123",\n    },\n)\nprint(res.json()["deposit_address"])`;
      case 'go':
        return `// POST https://api.zkpay.cc/v2/payments\n// ZKPAY_MERCHANT_ID=${merchantId}\nbody := map[string]any{\n  "network":       "${network}",\n  "asset":         "USDC",\n  "kind":          "per_customer",\n  "reuse_channel": true,\n  "reference_id":  "customer:user_123",\n}`;
      case 'php':
        return `// POST https://api.zkpay.cc/v2/payments\n$payload = [\n  'network' => '${network}',\n  'asset' => 'USDC',\n  'kind' => 'per_customer',\n  'reuse_channel' => true,\n  'reference_id' => 'customer:user_123',\n];`;
    }
  }

  switch (framework) {
    case 'html':
      return `<script type="module" src="https://unpkg.com/@zkpay/checkout/dist/browser.js"></script>\n<zkpay-pay-button\n  payment-id="zkpay1_YOUR_PAYMENT_ID"\n  display-amount="25.00"\n  asset="USDC"\n></zkpay-pay-button>`;
    case 'nextjs':
      return `// Server route: app/api/checkout/route.ts\nimport { createZkpay, parseAssetAmount } from '@zkpay/sdk';\n\nconst zkpay = createZkpay({\n  apiKey: process.env.ZKPAY_API_KEY,\n  destinations: { ${evmDest !== '' ? `evm: '${evmDest}'` : `solana: '${destHint}'`} },\n});\n\nexport async function POST() {\n  const amount = parseAssetAmount('25.00', '${network}', 'USDC');\n  const { checkoutUrl } = await zkpay.createPayment({\n    network: '${network}',\n    asset: 'USDC',\n    amount,\n    returnOn: 'detected',\n    autoRedirectSeconds: 5,\n    redirectUrl: 'https://shop.example/thanks',\n    cancelUrl: 'https://shop.example/cart',\n  });\n  return Response.json({ checkoutUrl });\n}`;
    case 'express':
      return `import express from 'express';\nimport { createZkpay, parseAssetAmount } from '@zkpay/sdk';\n\nconst zkpay = createZkpay({\n  apiKey: process.env.ZKPAY_API_KEY,\n  destinations: { ${evmDest !== '' ? `evm: '${evmDest}'` : `solana: '${destHint}'`} },\n});\nconst knownOrders = new Set<string>();\n\napp.post('/checkout', async (_req, res) => {\n  const { payment, checkoutUrl } = await zkpay.createPayment({\n    network: '${network}',\n    asset: 'USDC',\n    amount: parseAssetAmount('25.00', '${network}', 'USDC'),\n    redirectUrl: 'https://shop.example/thanks',\n  });\n  knownOrders.add(payment.id);\n  res.json({ checkoutUrl });\n});\n\napp.post('/webhooks/zkpay', express.raw({ type: 'application/json' }), async (req, res) => {\n  const { event } = await zkpay.verifyWebhook(req.body, req.headers, {\n    isMyPayment: (id) => knownOrders.has(id),\n    expectedMerchantId: process.env.ZKPAY_MERCHANT_ID ?? '',\n  });\n  if (event.type === 'payment.confirmed') {\n    // fulfill order\n  }\n  res.sendStatus(204);\n});`;
    case 'python':
      return `import os, requests\n\nres = requests.post(\n    "https://api.zkpay.cc/v2/payments",\n    headers={"Authorization": f"Bearer {os.environ['ZKPAY_API_KEY']}"},\n    json={\n        "network": "${network}",\n        "asset": "USDC",\n        "amount": "25000000",\n        "return_on": "detected",\n        "auto_redirect_seconds": 5,\n        "redirect_url": "https://shop.example/thanks",\n        "cancel_url": "https://shop.example/cart",\n    },\n)\nprint(res.json()["checkout_url"])`;
    case 'go':
      return `// POST https://api.zkpay.cc/v2/payments\n// ZKPAY_MERCHANT_ID=${merchantId}\nbody := map[string]any{\n  "network":               "${network}",\n  "asset":                 "USDC",\n  "amount":                "25000000",\n  "return_on":             "detected",\n  "auto_redirect_seconds": 5,\n  "redirect_url":          "https://shop.example/thanks",\n}`;
    case 'php':
      return `// POST https://api.zkpay.cc/v2/payments\n$payload = [\n  'network' => '${network}',\n  'asset' => 'USDC',\n  'amount' => '25000000',\n  'return_on' => 'detected',\n  'auto_redirect_seconds' => 5,\n  'redirect_url' => 'https://shop.example/thanks',\n];`;
  }
}

export default function QuickstartScreen(): ReactElement {
  const { merchant, destinations } = useAccount();
  const [mode, setMode] = useState<Mode>('single');
  const [framework, setFramework] = useState<Framework>('nextjs');

  const evmDest = destinations.find((d) => d.status === 'active' && d.family === 'eip155');
  const solanaDest = destinations.find((d) => d.status === 'active' && d.family === 'solana');
  const evmAddress = evmDest === undefined ? '' : addressOf(evmDest.destination);
  const solanaAddress = solanaDest === undefined ? '' : addressOf(solanaDest.destination);

  const envBlock = [
    `ZKPAY_MERCHANT_ID=${merchant.id}`,
    evmAddress === '' ? undefined : `ZKPAY_DEST_EVM=${evmAddress}`,
    solanaAddress === '' ? undefined : `ZKPAY_DEST_SOLANA=${solanaAddress}`,
  ]
    .filter((line): line is string => line !== undefined)
    .join('\n');

  const snippet = snippetFor(framework, mode, merchant.id, evmAddress, solanaAddress);

  return (
    <Page
      title="Quickstart"
      intro="Copy-ready integration snippets pre-filled with your merchant ID and active destination wallet."
    >
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Your configuration</CardTitle>
          <CardDescription>Keep these values in your backend environment.</CardDescription>
        </CardHeader>
        <CardContent className="gap-3">
          <pre className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs">
            <code>{envBlock}</code>
          </pre>
          <div>
            <CopyButton value={envBlock} label="Copy env values" variant="outline" size="sm" />
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-3xl">
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Integration mode">
              <Button
                type="button"
                size="sm"
                variant={mode === 'single' ? 'default' : 'outline'}
                onClick={() => {
                  setMode('single');
                }}
              >
                One-time checkout
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === 'channel' ? 'default' : 'outline'}
                onClick={() => {
                  setMode('channel');
                }}
              >
                Payment channel
              </Button>
            </div>
            <ExternalLink href="https://docs.zkpay.cc/integrations" className="text-sm font-medium">
              Full integration guides
            </ExternalLink>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Framework">
            {FRAMEWORKS.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={framework === item.id ? 'secondary' : 'ghost'}
                onClick={() => {
                  setFramework(item.id);
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="gap-3">
          <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-xs/relaxed">
            <code>{snippet}</code>
          </pre>
          <div>
            <CopyButton value={snippet} label="Copy snippet" size="sm" />
          </div>
        </CardContent>
      </Card>
    </Page>
  );
}
