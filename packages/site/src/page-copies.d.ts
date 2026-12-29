declare module 'virtual:page-copies' {
  const copies: readonly import('./page-copy.ts').PageCopy[];
  export default copies;
}
