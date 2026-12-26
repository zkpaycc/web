if ('document' in globalThis) {
  const { configure } = await import('@testing-library/react');
  configure({
    /** In milliseconds. A part of a page that loads late needs more than the usual second on a busy machine. */
    asyncUtilTimeout: 5_000,
    /** A text is looked for where people see it. A test finds what a screen reader is told by the role "status". */
    defaultIgnore: 'script, style, [data-slot="live-region"] *',
  });
}
