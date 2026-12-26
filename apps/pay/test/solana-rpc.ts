const ANSWERS: Readonly<Record<string, unknown>> = {
  getMinimumBalanceForRentExemption: 890_880,
  getLatestBlockhash: { value: { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k', lastValidBlockHeight: 9_999 } },
  getEpochInfo: { absoluteSlot: 1, blockHeight: 1 },
  getSignatureStatuses: { context: { slot: 1 }, value: [{ err: null, confirmationStatus: 'confirmed' }] },
};

export function solanaNode(signature: string, others: Readonly<Record<string, unknown>> = {}): typeof fetch {
  return (_url, init) => {
    const { method } = JSON.parse(init?.body as string) as { readonly method: string };
    const result = method === 'sendTransaction' ? signature : (others[method] ?? ANSWERS[method] ?? { value: null });
    return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result }));
  };
}
