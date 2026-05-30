export function getDomOverlay(): HTMLDivElement {
  let overlay = document.getElementById("dom-overlay") as HTMLDivElement | null;
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "dom-overlay";
    overlay.className = "dom-overlay";
    document.body.appendChild(overlay);
  }
  return overlay;
}

export function clearDomOverlay(): void {
  const overlay = getDomOverlay();
  overlay.replaceChildren();
  overlay.className = "dom-overlay";
}

export function setOverlayMode(mode: string): HTMLDivElement {
  const overlay = getDomOverlay();
  overlay.className = `dom-overlay ${mode}`;
  return overlay;
}
