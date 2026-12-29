export const API_PATH = '/api';
/** On the page of the API reference, the list of its routes is drawn in here. */
export const API_MENU_ID = 'api-menu';

export function markdownPath(path: string): string {
  return path === '/' ? '/index.md' : `${path}.md`;
}
