export function openLinkedAnswer(): void {
  const linked = document.getElementById(window.location.hash.slice(1));
  if (linked instanceof HTMLDetailsElement) linked.open = true;
}
