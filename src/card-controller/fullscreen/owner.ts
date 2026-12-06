/**
 * Which element is really shown fullscreen.
 *
 * `document.fullscreenElement` is retargeted to the outermost shadow host
 * (e.g. Home Assistant's `home-assistant` element), so on a dashboard with
 * several cards it cannot tell which card went fullscreen. Each shadow root
 * reports its own `fullscreenElement`, so follow those down to the real one.
 *
 * Returns `undefined` when the browser has no standard Fullscreen API
 * (`document.fullscreenElement` missing), so callers can fall back.
 */
export const getDeepFullscreenElement = (
  root: DocumentOrShadowRoot = document,
): Element | null | undefined => {
  if (!('fullscreenElement' in root) || root.fullscreenElement === undefined) {
    return undefined;
  }
  let element = root.fullscreenElement;
  while (element?.shadowRoot?.fullscreenElement) {
    element = element.shadowRoot.fullscreenElement;
  }
  return element ?? null;
};

/**
 * Whether `element` itself is the fullscreen element, rather than just some
 * element on the page. Without the standard API this cannot be told, so it
 * answers `true` (the page is fullscreen, as before).
 */
export const isOwnFullscreen = (
  element: Element,
  root: DocumentOrShadowRoot = document,
): boolean => {
  const fullscreen = getDeepFullscreenElement(root);
  return fullscreen === undefined || fullscreen === element;
};
