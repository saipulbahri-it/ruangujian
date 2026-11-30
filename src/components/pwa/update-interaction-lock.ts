"use client";

/** Freeze application siblings, not the browser keyboard or an artificial modal.
 * Native inert removes controls from pointer, keyboard, and accessibility focus.
 * Existing inert values and the prior focus are restored after the short check. */
export function lockApplicationInteractions(
  root: HTMLElement,
  previousFocus: HTMLElement | null = null,
) {
  const document = root.ownerDocument;
  const focused =
    previousFocus ||
    (document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null);
  const originals = new Map<HTMLElement, boolean>();
  const freeze = (element: Element) => {
    if (!(element instanceof HTMLElement)) return;
    if (!originals.has(element)) originals.set(element, element.inert);
    element.inert = true;
  };
  const reconcile = () => {
    // Also handles a provider nested in a future layout/container.
    let branch: HTMLElement = root;
    while (branch.parentElement) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch) freeze(sibling);
      }
      branch = branch.parentElement;
      if (branch === document.body) break;
    }
    for (const child of root.children) {
      if (!child.hasAttribute("data-pwa-lock-status")) freeze(child);
    }
  };
  reconcile();
  const observer = new MutationObserver(reconcile);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    for (const [element, inert] of originals) element.inert = inert;
    // Allow React to re-enable the triggering button before restoring focus.
    requestAnimationFrame(() => {
      if (focused?.isConnected && !focused.closest("[inert]")) {
        focused.focus({ preventScroll: true });
      }
    });
  };
}
