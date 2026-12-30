/** Any other address would tell its server who opens this page. */
export function iconOf(icon: unknown): { readonly icon?: string } {
  return typeof icon === 'string' && icon.startsWith('data:image/') ? { icon } : {};
}

export function browserWindow(): Window | undefined {
  return typeof window === 'undefined' ? undefined : window;
}
