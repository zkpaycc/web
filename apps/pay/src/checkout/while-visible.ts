export function repeatWhileVisible(task: () => void, everyMs: number): () => void {
  const timer = setInterval(() => {
    if (!document.hidden) task();
  }, everyMs);
  return () => {
    clearInterval(timer);
  };
}
