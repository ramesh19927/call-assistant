export function setBody(...els: Element[]): void {
  while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
  for (const el of els) document.body.appendChild(el);
}

export function div(attrs: Record<string, string> = {}): HTMLDivElement {
  const d = document.createElement("div");
  for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
  return d;
}

export function el(tag: string, attrs: Record<string, string> = {}): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
