import type { PanelInfo } from '@bubbdub/shared';

/**
 * Controller for canceling an active scroll animation
 */
export interface ScrollController {
  cancel: () => void;
  isActive: () => boolean;
}

// Track the current scroll animation so we can cancel it
let activeScrollController: ScrollController | null = null;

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
 * Easing function for smooth scroll animation (ease-in-out)
 */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

/**
 * Cancel any active scroll animation
 */
export function cancelActiveScroll(): void {
  if (activeScrollController) {
    activeScrollController.cancel();
    activeScrollController = null;
  }
}

/**
 * Scroll through a panel from top to bottom over a specified duration.
 * The scroll starts with the top of the panel visible and ends with the bottom visible.
 *
 * @param panel - The panel to scroll through
 * @param durationMs - How long the scroll should take in milliseconds
 * @param enabled - Whether auto-scrolling is enabled
 * @param headerOffset - Optional manual header offset (auto-detected if not provided)
 * @returns A controller to cancel the scroll animation
 */
export function scrollPanelOverDuration(
  panel: PanelInfo,
  durationMs: number,
  enabled: boolean,
  headerOffset?: number
): ScrollController {
  // Cancel any existing scroll animation
  cancelActiveScroll();

  // Create a no-op controller if disabled or invalid
  const noopController: ScrollController = {
    cancel: () => {},
    isActive: () => false,
  };

  if (!enabled) return noopController;

  // Guard against missing bounds
  if (!panel.bounds) {
    return noopController;
  }

  // Calculate header height (use provided offset or auto-detect)
  const effectiveHeaderOffset = headerOffset ?? getFixedHeaderHeight();

  // Calculate available viewport height (excluding fixed header)
  const availableHeight = window.innerHeight - effectiveHeaderOffset;

  // Start position: top of panel aligned just below the header
  const startY = panel.bounds.y - effectiveHeaderOffset;

  // End position: bottom of panel aligned with bottom of viewport
  // This means: panel.bounds.y + panel.bounds.height = scrollY + window.innerHeight
  // So: scrollY = panel.bounds.y + panel.bounds.height - window.innerHeight
  const endY = panel.bounds.y + panel.bounds.height - window.innerHeight;

  // If the panel fits entirely in the viewport, just center it
  if (panel.bounds.height <= availableHeight) {
    const centerY =
      panel.bounds.y -
      effectiveHeaderOffset -
      availableHeight / 2 +
      panel.bounds.height / 2;

    window.scrollTo({
      top: Math.max(0, centerY),
      behavior: 'smooth',
    });

    return noopController;
  }

  // Calculate scroll distance
  const scrollDistance = endY - startY;

  // If no significant scroll needed, skip animation
  if (Math.abs(scrollDistance) < 10) {
    return noopController;
  }

  // Ensure minimum duration for very short dialogs
  const effectiveDuration = Math.max(durationMs, 500);

  let animationFrameId: number | null = null;
  let isCanceled = false;
  const startTime = performance.now();

  const controller: ScrollController = {
    cancel: () => {
      isCanceled = true;
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    },
    isActive: () => !isCanceled && animationFrameId !== null,
  };

  activeScrollController = controller;

  // Jump to start position immediately
  window.scrollTo({
    top: Math.max(0, startY),
    behavior: 'instant',
  });

  // Animate the scroll
  function animate() {
    if (isCanceled) return;

    const elapsed = performance.now() - startTime;
    const progress = Math.min(elapsed / effectiveDuration, 1);

    // Apply easing
    const easedProgress = easeInOutCubic(progress);

    // Calculate current scroll position
    const currentY = startY + scrollDistance * easedProgress;

    window.scrollTo({
      top: Math.max(0, currentY),
      behavior: 'instant',
    });

    if (progress < 1) {
      animationFrameId = requestAnimationFrame(animate);
    } else {
      animationFrameId = null;
      if (activeScrollController === controller) {
        activeScrollController = null;
      }
    }
  }

  // Start animation on next frame
  animationFrameId = requestAnimationFrame(animate);

  return controller;
}

/**
 * Scroll to center a panel in the viewport, accounting for fixed headers
 * @param panel - The panel to scroll to
 * @param enabled - Whether auto-scrolling is enabled
 * @param headerOffset - Optional manual header offset (auto-detected if not provided)
 * @deprecated Use scrollPanelOverDuration for duration-based scrolling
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
