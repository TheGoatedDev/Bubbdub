/**
 * Supported manga/manhwa platforms
 */
export type Platform = 'webtoon' | 'tapas' | 'mangadex';

/**
 * Bounding box for a detected panel
 */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Information about a detected panel
 */
export interface PanelInfo {
  /** Unique identifier for this panel */
  id: string;
  /** Platform this panel is from */
  platform: Platform;
  /** Panel index on the page (0-indexed) */
  index: number;
  /** Image element reference (not serializable) */
  element?: HTMLImageElement;
  /** Image source URL */
  src: string;
  /** Bounding box on page */
  bounds: BoundingBox;
  /** Whether dialog has been extracted for this panel */
  processed: boolean;
  /** Extracted dialog (populated after processing) */
  dialog?: import('./dialog').DialogExtraction;
}

/**
 * Result of panel detection on a page
 */
export interface PanelDetectionResult {
  /** Detected platform */
  platform: Platform;
  /** All detected panels in reading order */
  panels: PanelInfo[];
  /** Series/chapter identifier if available */
  seriesId?: string;
  /** Chapter number if available */
  chapterNumber?: number;
}

/**
 * Configuration for panel detection
 */
export interface PanelDetectorConfig {
  /** Minimum panel height to consider */
  minPanelHeight?: number;
  /** Minimum panel width to consider */
  minPanelWidth?: number;
  /** Whether to include partially visible panels */
  includePartialPanels?: boolean;
}
