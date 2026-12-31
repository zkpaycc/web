# Browser tests of the pay app

`pnpm test:e2e` builds the app three times and opens the builds in Chromium, WebKit (the engine of Safari), and Firefox (for copying checks):

| Port | Build | What it stands for |
| --- | --- | --- |
| 4173 | hosted, without the address of a zkpay API | the page when zkpay doesn't exist |
| 4273 | hosted, with an API at `api.zkpay.invalid` | pay.zkpay.cc |
| 4373 | the single HTML file | a mirror |

No test reaches a real host. `mockNetworks` in `network.ts` answers for each blockchain and for zkpay, and records each request to a host in `zkpay-hosts.ts`.

`screens.ts` lists each screen of the app in the states that change what is on it. A new screen or state gets a row there. `screens.spec.ts` then runs `checkScreen` from `@zkpay/ui/browser-checks` (single primary action and 4-theme accessibility checks in Chromium, Tab/focus-ring sweep, 8 widths, touch targets, and 200% zoom in English), layout-shift checks on initial views in Chromium, and Arabic RTL checks on a narrow phone with letters twice as large and zero English strings.

## The local-first gate

`local-first.spec.ts` runs one test per artifact (hosted, hosted while zkpay is down, and single-file mirror). It checks checkout, record, forward, and create flows across Base, Solana, and Sui, failing if any `data-source="local"` part is missing or if the page asks a zkpay host for anything. The hosted test also checks HTTP security headers, uppercase QR routes, and fragment links; the single-file mirror test checks hash-based CSP meta rules.

- A new part of the record or the forward page carries `data-source="local"` and a test id such as `explorer-record-balances`. Add its name to `LOCAL_PARTS`.
- A new page gets its own step in the test for each artifact.
- A new family of networks gets a payment in `PAYMENTS` in `screens.ts`, an answer in `network.ts`, and a place in the list of networks that the gate walks through.
