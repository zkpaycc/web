if ('document' in globalThis) {
  const { configure } = await import('@testing-library/react');
  /** In milliseconds. A part of a page that loads late needs more than the usual second on a busy machine. */
  configure({ asyncUtilTimeout: 5_000 });
}
