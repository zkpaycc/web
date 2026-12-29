declare module 'virtual:page-copies' {
  const copies: readonly import('./site.ts').PageCopy[];
  export default copies;
}
