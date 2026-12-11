/** A rendered rect, as Element.getBoundingClientRect returns it: viewport coordinates. */
export type PageRect = { left: number; top: number; width: number; height: number }

/**
 * Prefer the loaded base scan image's rect for tap conversion. It moves with the page
 * container's internal scroll, unlike the container itself. A missing/unloaded image
 * falls back to the container so taps still work when the scan request fails.
 */
export function tapRect(container: PageRect, baseScan: PageRect | null): PageRect {
  return baseScan && baseScan.width > 0 && baseScan.height > 0 ? baseScan : container
}

/** Convert a client point to the page's own printed units. */
export function pagePoint(clientX: number, clientY: number, rect: PageRect, W: number, H: number) {
  return {
    px: ((clientX - rect.left) / rect.width) * W,
    py: ((clientY - rect.top) / rect.height) * H,
  }
}
