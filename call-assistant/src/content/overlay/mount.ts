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
  setupDrag(root);
  return host;
}

function setupDrag(root: HTMLElement) {
  let dragging = false;
  let ox = 0, oy = 0;

  root.addEventListener("mousedown", (e) => {
    const target = e.composedPath()[0] as HTMLElement;
    if (!target?.closest?.(".title")) return;
    dragging = true;
    const rect = root.getBoundingClientRect();
    root.style.bottom = "auto";
    root.style.right = "auto";
    root.style.top = rect.top + "px";
    root.style.left = rect.left + "px";
    ox = e.clientX - rect.left;
    oy = e.clientY - rect.top;
    e.preventDefault();
  });

  document.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    root.style.left = (e.clientX - ox) + "px";
    root.style.top = (e.clientY - oy) + "px";
  });

  document.addEventListener("mouseup", () => { dragging = false; });
}

export function unmountOverlay(): void {
  document.querySelector(TAG)?.remove();
}

export function getOverlayRoot(): HTMLElement | null {
  const host = document.querySelector<HTMLElement>(TAG);
  return (host?.shadowRoot?.getElementById("root") as HTMLElement) ?? null;
}
