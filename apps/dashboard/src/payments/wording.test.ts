import { describe, expect, it } from 'vitest';
import {
  EXCEPTION_OPTIONS,
  forwardLabel,
  isException,
  isPaymentStatus,
  kindLabel,
  PAYMENT_STATUS_OPTIONS,
  resolutionLabel,
  transferLabel,
  wordsForException,
  wordsForPayment,
} from './wording.ts';

describe('wordsForPayment', () => {
  it('has a meaning for every state that can be searched for', () => {
    for (const { value } of PAYMENT_STATUS_OPTIONS) {
      expect(isPaymentStatus(value)).toBe(true);
      expect(wordsForPayment({ status: value, transfers: [] }).meaning).toMatch(/\.$/);
    }
  });

  it('shows a state that is new in the API under its own name', () => {
    expect(wordsForPayment({ status: 'under_review', transfers: [] })).toEqual({
      label: 'under review',
      meaning: '',
    });
  });

  it('does not take the name of an object member for a state', () => {
    expect(isPaymentStatus('constructor')).toBe(false);
  });
});

describe('wordsForException', () => {
  it('says what the merchant can do, for every reason', () => {
    for (const { value } of EXCEPTION_OPTIONS) {
      expect(isException(value)).toBe(true);
      expect(wordsForException(value).meaning).toMatch(/\.$/);
    }
  });
});

describe('labels', () => {
  it('show a name that is new in the API as it is', () => {
    expect(forwardLabel('in_review')).toBe('in review');
    expect(resolutionLabel('written_off')).toBe('written off');
    expect(transferLabel('under_review')).toBe('under review');
    expect(kindLabel('per_till')).toBe('per till');
    expect(wordsForException('too_new')).toEqual({ label: 'too new', meaning: '' });
  });
});
