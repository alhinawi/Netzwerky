/** A rendered rect, as Element.getBoundingClientRect returns it: viewport coordinates. */
export type PageRect = { left: number; top: number; width: number; height: number }

/**
 * A client point in the page's own printed units.
 *
 * The rect must be the page element's own rect (the box the printed W/H coordinates are
 * laid out in). That rect is in viewport coordinates, so it already carries the scroll of
 * every ancestor: a page wrapper that scrolls (a max-height, a changed overflow) moves the
 * page rect with it and the point stays on the word. A rect from an ancestor that does not
 * move with that scroll (an offsetParent that is not the page) would shift the point by the
 * scroll offset, which is the bug this replaced.
 */
export function pagePoint(clientX: number, clientY: number, rect: PageRect, W: number, H: number) {
  return {
    px: ((clientX - rect.left) / rect.width) * W,
    py: ((clientY - rect.top) / rect.height) * H,
  }
}
