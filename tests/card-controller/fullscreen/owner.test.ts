import { afterEach, describe, expect, it } from 'vitest';

import {
  getDeepFullscreenElement,
  isOwnFullscreen,
} from '../../../src/card-controller/fullscreen/owner';

// @vitest-environment jsdom

const setFullscreenElement = (
  root: DocumentOrShadowRoot,
  element: Element | null | undefined,
): void => {
  Object.defineProperty(root, 'fullscreenElement', {
    value: element,
    configurable: true,
  });
};

const createHost = (): { host: HTMLElement; shadow: ShadowRoot } => {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  return { host, shadow };
};

describe('getDeepFullscreenElement', () => {
  // Leave the document as jsdom made it, without a `fullscreenElement`.
  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  it('should be undefined without the standard fullscreen API', () => {
    setFullscreenElement(document, undefined);
    expect(getDeepFullscreenElement()).toBeUndefined();
  });

  it('should be null when nothing is fullscreen', () => {
    setFullscreenElement(document, null);
    expect(getDeepFullscreenElement()).toBeNull();
  });

  it('should follow shadow roots down to the real fullscreen element', () => {
    const outer = createHost();
    const inner = createHost();
    const card = document.createElement('div');
    setFullscreenElement(document, outer.host);
    setFullscreenElement(outer.shadow, inner.host);
    setFullscreenElement(inner.shadow, card);

    expect(getDeepFullscreenElement()).toBe(card);
  });
});

describe('isOwnFullscreen', () => {
  // Leave the document as jsdom made it, without a `fullscreenElement`.
  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  it('should be true only for the card that is fullscreen', () => {
    const page = createHost();
    const fullscreenCard = document.createElement('div');
    const otherCard = document.createElement('div');
    setFullscreenElement(document, page.host);
    setFullscreenElement(page.shadow, fullscreenCard);

    expect(isOwnFullscreen(fullscreenCard)).toBe(true);
    expect(isOwnFullscreen(otherCard)).toBe(false);
  });

  it('should be false when nothing is fullscreen', () => {
    setFullscreenElement(document, null);
    expect(isOwnFullscreen(document.createElement('div'))).toBe(false);
  });

  it('should be true without the standard fullscreen API', () => {
    setFullscreenElement(document, undefined);
    expect(isOwnFullscreen(document.createElement('div'))).toBe(true);
  });
});
