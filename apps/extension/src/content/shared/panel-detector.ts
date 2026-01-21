import type {
  Platform,
  PanelInfo,
  PanelDetectionResult,
  PanelDetectorConfig,
  BoundingBox,
} from '@bubbdub/shared';

/**
 * Default detection config
 */
const DEFAULT_CONFIG: PanelDetectorConfig = {
  minPanelHeight: 100,
  minPanelWidth: 200,
  includePartialPanels: true,
};

/**
 * Generate unique panel ID
 */
function generatePanelId(platform: Platform, index: number, src: string): string {
  // Use a hash of the src for stability across page loads
  const srcHash = src.split('/').pop()?.split('?')[0] || String(index);
  return `${platform}-${srcHash}-${index}`;
}

/**
 * Get bounding box for an element
 */
function getBoundingBox(element: HTMLElement): BoundingBox {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + window.scrollX,
    y: rect.top + window.scrollY,
    width: rect.width,
    height: rect.height,
  };
}

/**
 * Check if element is in viewport
 */
function isInViewport(element: HTMLElement, partial = true): boolean {
  const rect = element.getBoundingClientRect();
  const windowHeight = window.innerHeight;

  if (partial) {
    return rect.top < windowHeight && rect.bottom > 0;
  }
  return rect.top >= 0 && rect.bottom <= windowHeight;
}

/**
 * Base panel detector interface
 */
export interface PanelDetector {
  platform: Platform;
  detect(config?: PanelDetectorConfig): PanelDetectionResult;
  detectVisible(config?: PanelDetectorConfig): PanelInfo[];
  getSeriesId(): string | undefined;
  getChapterNumber(): number | undefined;
}

/**
 * Create a panel detector for a specific platform
 */
export function createPanelDetector(
  platform: Platform,
  selectors: {
    panelSelector: string;
    seriesIdSelector?: string;
    chapterSelector?: string;
  }
): PanelDetector {
  return {
    platform,

    detect(config = DEFAULT_CONFIG): PanelDetectionResult {
      const panels: PanelInfo[] = [];
      const elements = document.querySelectorAll<HTMLImageElement>(
        selectors.panelSelector
      );

      elements.forEach((element, index) => {
        const bounds = getBoundingBox(element);

        // Filter by size
        if (
          bounds.height < (config.minPanelHeight || 0) ||
          bounds.width < (config.minPanelWidth || 0)
        ) {
          return;
        }

        // Skip if not visible and not including partial panels
        if (!config.includePartialPanels && !isInViewport(element, false)) {
          return;
        }

        panels.push({
          id: generatePanelId(platform, index, element.src),
          platform,
          index,
          element,
          src: element.src,
          bounds,
          processed: false,
        });
      });

      return {
        platform,
        panels,
        seriesId: this.getSeriesId(),
        chapterNumber: this.getChapterNumber(),
      };
    },

    detectVisible(config = DEFAULT_CONFIG): PanelInfo[] {
      const result = this.detect(config);
      return result.panels.filter((panel) => {
        if (!panel.element) return false;
        return isInViewport(panel.element, config.includePartialPanels);
      });
    },

    getSeriesId(): string | undefined {
      if (!selectors.seriesIdSelector) return undefined;
      const element = document.querySelector(selectors.seriesIdSelector);
      return element?.textContent?.trim() || undefined;
    },

    getChapterNumber(): number | undefined {
      if (!selectors.chapterSelector) return undefined;
      const element = document.querySelector(selectors.chapterSelector);
      const text = element?.textContent?.trim();
      if (!text) return undefined;
      const match = text.match(/\d+/);
      return match ? parseInt(match[0], 10) : undefined;
    },
  };
}

/**
 * Observe for new panels being loaded (infinite scroll)
 */
export function observePanels(
  containerSelector: string,
  onPanelsChanged: (panels: PanelInfo[]) => void,
  detector: PanelDetector
): () => void {
  const container = document.querySelector(containerSelector);
  if (!container) {
    console.warn('[Bubbdub] Panel container not found:', containerSelector);
    return () => {};
  }

  const observer = new MutationObserver(() => {
    const visiblePanels = detector.detectVisible();
    onPanelsChanged(visiblePanels);
  });

  observer.observe(container, {
    childList: true,
    subtree: true,
  });

  // Also observe scroll for lazy-loaded images
  let scrollTimeout: ReturnType<typeof setTimeout>;
  const scrollHandler = () => {
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      const visiblePanels = detector.detectVisible();
      onPanelsChanged(visiblePanels);
    }, 150);
  };

  window.addEventListener('scroll', scrollHandler, { passive: true });

  // Return cleanup function
  return () => {
    observer.disconnect();
    window.removeEventListener('scroll', scrollHandler);
    clearTimeout(scrollTimeout);
  };
}
