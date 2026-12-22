export const ZKPAY_HOSTS = ['zkpay.cc', '*.zkpay.cc'] as const;

export function isZkpayHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ZKPAY_HOSTS.some((pattern) =>
    pattern.startsWith('*.')
      ? lower.endsWith(pattern.slice(1))
      : lower === pattern,
  );
}
