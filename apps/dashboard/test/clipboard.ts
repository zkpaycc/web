import { onTestFinished } from 'vitest';

/** Collects what the page copies, until the end of the test. */
export function copiedTexts(): readonly string[] {
  const texts: string[] = [];
  const writeText = (text: string): Promise<void> => {
    texts.push(text);
    return Promise.resolve();
  };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });
  return texts;
}
