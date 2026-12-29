if ('document' in globalThis) {
  const { configure } = await import('@testing-library/react');
  configure({
    asyncUtilTimeout: 5_000,
    /** To find what a screen reader is told, look for the role "status". */
    defaultIgnore: 'script, style, [data-slot="live-region"] *',
  });
}
