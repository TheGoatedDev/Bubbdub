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
 * Simple string hash for generating unique IDs
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * Unique counter for panel ID generation to avoid any collisions
 */
let panelIdCounter = 0;

/**
 * Generate unique panel ID based on position (for stability)
 */
function generatePanelId(platform: Platform, src: string, yPosition: number): string {
  // Use a hash of the full URL path (excluding query params for cache-busting)
  const urlWithoutQuery = src.split('?')[0];
  const srcHash = hashString(urlWithoutQuery);
  // Use exact Y position (no rounding) combined with counter for uniqueness
  const positionPart = Math.floor(yPosition);
  // Include counter to guarantee uniqueness even with identical src and position
  const uniqueCounter = panelIdCounter++;
  return `${platform}-${srcHash}-${positionPart}-${uniqueCounter}`;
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

      elements.forEach((element) => {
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
          id: generatePanelId(platform, element.src, bounds.y),
          platform,
          index: 0, // Will be reassigned after sorting
          element,
          src: element.src,
          bounds,
          processed: false,
        });
      });

      // Sort by document position (top to bottom)
      panels.sort((a, b) => a.bounds.y - b.bounds.y);

      // Reassign indices based on sorted order
      panels.forEach((panel, sortedIndex) => {
        panel.index = sortedIndex;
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
 * Observer controls returned from observePanels
 */
export interface ObserverControls {
  cleanup: () => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Observe for new panels being loaded (infinite scroll)
 * Returns controls to pause/resume observation (useful during playback to prevent feedback loops)
 */
export function observePanels(
  containerSelector: string,
  onPanelsChanged: (panels: PanelInfo[]) => void,
  detector: PanelDetector
): ObserverControls {
  const container = document.querySelector(containerSelector);
  if (!container) {
    console.warn('[Bubbdub] Panel container not found:', containerSelector);
    return {
      cleanup: () => {},
      pause: () => {},
      resume: () => {},
    };
  }

  let observer: MutationObserver | null = null;
  let debounceTimeout: ReturnType<typeof setTimeout> | null = null;
  let isCleanedUp = false;
  let isPaused = false;

  // Single debounced detection function used by both scroll and mutation observer
  const debouncedDetect = () => {
    if (isCleanedUp || isPaused) return;

    if (debounceTimeout) {
      clearTimeout(debounceTimeout);
    }

    debounceTimeout = setTimeout(() => {
      if (isCleanedUp || isPaused) return;

      try {
        const visiblePanels = detector.detectVisible();
        onPanelsChanged(visiblePanels);
      } catch (error) {
        console.error('[Bubbdub] Error detecting panels:', error);
      }
    }, 150);
  };

  // MutationObserver with error handling
  try {
    observer = new MutationObserver(() => {
      try {
        debouncedDetect();
      } catch (error) {
        console.error('[Bubbdub] Error in MutationObserver callback:', error);
      }
    });

    observer.observe(container, {
      childList: true,
      subtree: true,
    });
  } catch (error) {
    console.error('[Bubbdub] Failed to create MutationObserver:', error);
  }

  // Scroll handler uses same debounced detection
  const scrollHandler = () => {
    debouncedDetect();
  };

  window.addEventListener('scroll', scrollHandler, { passive: true });

  // Return controls object with cleanup, pause, and resume
  return {
    cleanup: () => {
      isCleanedUp = true;

      if (debounceTimeout) {
        clearTimeout(debounceTimeout);
        debounceTimeout = null;
      }

      if (observer) {
        try {
          observer.disconnect();
        } catch (error) {
          console.error('[Bubbdub] Error disconnecting observer:', error);
        }
        observer = null;
      }

      window.removeEventListener('scroll', scrollHandler);
    },
    pause: () => {
      isPaused = true;
    },
    resume: () => {
      isPaused = false;
    },
  };
}
