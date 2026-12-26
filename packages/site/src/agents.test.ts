import { getSnapshot } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { AGENT_NOTES, openNetworkNames } from './agents.ts';

describe('AGENT_NOTES', () => {
  it('names the networks that the registry has open', () => {
    expect(AGENT_NOTES[0]).toBe(
      'The networks open today are Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet and Sui Testnet. The API refuses the others.',
    );
  });

  it('leaves out a network that takes no new payments any more', () => {
    const snapshot = getSnapshot();
    const schemeDeployments = snapshot.schemeDeployments.map((deployment) =>
      deployment.scheme === 'eip155/1' ? { ...deployment, status: 'issuance-closed' } : deployment,
    );

    expect(openNetworkNames({ ...snapshot, schemeDeployments })).toBe('Solana Devnet and Sui Testnet');
  });
});
