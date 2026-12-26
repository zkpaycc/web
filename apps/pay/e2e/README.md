# Browser tests of the pay app

`pnpm test:e2e` builds the app three times and opens the builds in Chromium and in WebKit, the engine of Safari:

| Port | Build | What it stands for |
| --- | --- | --- |
| 4173 | hosted, without the address of a zkpay API | the page when zkpay doesn't exist |
| 4273 | hosted, with an API at `api.zkpay.invalid` | pay.zkpay.cc |
| 4373 | the single HTML file | a mirror |

No test reaches a real host. `mockNetworks` in `network.ts` answers for every blockchain and for zkpay, and records each request to a host in `zkpay-hosts.ts`.

`screens.ts` lists every screen of the app in the states that change what is on it. A new screen or state gets a row there. It then has to pass the accessibility rules in every theme, answer to a finger and to the Tab key, and fit a narrow phone with letters twice as large in every language, without a word of English in the Arabic page.

## The local-first gate

`local-first.spec.ts` proves that a payment can be checked, paid and forwarded without zkpay. It opens the checkout, the record, the forward page and the create tool of all three artifacts, and fails when a part that works without zkpay is missing, or when the page asks a zkpay host for anything.

- A new part of the record or the forward page carries `data-source="local"` and a test id such as `explorer-record-balances`. Add its name to `LOCAL_PARTS`.
- A new page gets its own step in the test, for every artifact.
- A new family of networks gets a payment in `PAYMENTS` in `screens.ts`, an answer in `network.ts`, and a place in the list of networks that the gate walks through.
