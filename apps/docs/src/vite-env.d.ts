interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css';

declare module 'virtual:guides' {
  const guides: readonly import('./guide.ts').Guide[];
  export default guides;
}
