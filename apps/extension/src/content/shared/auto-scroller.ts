import type { PanelInfo } from '@bubbdub/shared';

/**
 * Calculate the total height of fixed/sticky headers at the top of the page
 */
function getFixedHeaderHeight(): number {
  const selectors = [
    'header',
    'nav',
    '[style*="position: fixed"]',
    '[style*="position: sticky"]',
  ];

  let maxBottom = 0;

  for (const selector of selectors) {
    try {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const style = window.getComputedStyle(el);
        const position = style.position;

        // Check if element is fixed or sticky at top
        if (position === 'fixed' || position === 'sticky') {
          const rect = el.getBoundingClientRect();
          // Only consider elements at the top of the viewport
          if (rect.top >= 0 && rect.top < 100) {
            maxBottom = Math.max(maxBottom, rect.bottom);
          }
        }
      }
    } catch {
      // Skip invalid selectors
    }
  }

  return maxBottom;
}

/**
 * Check if a panel is fully visible in the viewport, accounting for fixed headers
 */
function isPanelVisible(panel: PanelInfo, headerOffset: number = 0): boolean {
  // Guard against missing bounds
  if (!panel.bounds) {
    return false;
  }

  const viewportTop = window.scrollY + headerOffset;
  const viewportBottom = window.scrollY + window.innerHeight;
  const panelTop = panel.bounds.y;
  const panelBottom = panelTop + panel.bounds.height;

  return panelTop >= viewportTop && panelBottom <= viewportBottom;
}

/**
 * Scroll to center a panel in the viewport, accounting for fixed headers
 * @param panel - The panel to scroll to
 * @param enabled - Whether auto-scrolling is enabled
 * @param headerOffset - Optional manual header offset (auto-detected if not provided)
 */
export function scrollToPanel(
  panel: PanelInfo,
  enabled: boolean,
  headerOffset?: number
): void {
  if (!enabled) return;

  // Guard against missing bounds
  if (!panel.bounds) {
    return;
  }

  // Calculate header height (use provided offset or auto-detect)
  const effectiveHeaderOffset = headerOffset ?? getFixedHeaderHeight();

  // Skip if panel is already fully visible
  if (isPanelVisible(panel, effectiveHeaderOffset)) return;

  // Calculate available viewport height (excluding fixed header)
  const availableHeight = window.innerHeight - effectiveHeaderOffset;

  // Target Y: position panel in center of available viewport
  // Formula: panel.y - headerOffset - (availableHeight / 2) + (panelHeight / 2)
  const targetY =
    panel.bounds.y -
    effectiveHeaderOffset -
    availableHeight / 2 +
    panel.bounds.height / 2;

  window.scrollTo({
    top: Math.max(0, targetY),
    behavior: 'smooth',
  });
}
