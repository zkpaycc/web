import { describe, expect, it } from 'vitest';
import { AGENT_NOTES } from './agents.ts';

describe('AGENT_NOTES', () => {
  it('names the networks that the registry has open', () => {
    expect(AGENT_NOTES[0]).toBe(
      'The networks open today are Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet and Sui Testnet. The API refuses the others.',
    );
  });
});
