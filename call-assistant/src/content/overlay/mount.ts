import styles from "./styles.css?raw";

const TAG = "call-assistant-overlay";

export function mountOverlay(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(TAG);
  if (existing) return existing;
  const host = document.createElement(TAG);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  shadow.appendChild(style);
  const root = document.createElement("div");
  root.id = "root";
  shadow.appendChild(root);
  document.body.appendChild(host);
  return host;
}

export function unmountOverlay(): void {
  document.querySelector(TAG)?.remove();
}

export function getOverlayRoot(): HTMLElement | null {
  const host = document.querySelector<HTMLElement>(TAG);
  return (host?.shadowRoot?.getElementById("root") as HTMLElement) ?? null;
}
