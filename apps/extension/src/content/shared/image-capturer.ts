import type { PanelInfo } from '@bubbdub/shared';

/**
 * Maximum image dimension for LLM (to reduce token usage)
 */
const MAX_DIMENSION = 1024;

/**
 * Fetch image from URL and convert to base64 data URL
 * Uses fetch with credentials to access images from the page context
 */
export async function fetchImageAsDataUrl(url: string): Promise<string> {
  console.log('[Bubbdub] Fetching image in content script:', url.substring(0, 80));

  // Use 'same-origin' credentials - the CDN uses wildcard CORS which conflicts with 'include'
  const response = await fetch(url, {
    credentials: 'same-origin',
    mode: 'cors',
  });

  console.log('[Bubbdub] Content script fetch status:', response.status);

  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
  }

  const blob = await response.blob();
  console.log('[Bubbdub] Content script blob size:', blob.size, 'type:', blob.type);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      console.log('[Bubbdub] Content script data URL length:', result.length);
      resolve(result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Capture a panel image as base64
 */
export async function capturePanel(panel: PanelInfo): Promise<string> {
  // If we have the element, use it directly
  if (panel.element) {
    return captureImageElement(panel.element);
  }

  // Otherwise, load the image from src
  return captureImageFromUrl(panel.src);
}

/**
 * Capture from an HTMLImageElement
 */
async function captureImageElement(img: HTMLImageElement): Promise<string> {
  // Wait for image to load if needed
  if (!img.complete) {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image failed to load'));
    });
  }

  return imageToBase64(img);
}

/**
 * Capture from a URL
 */
async function captureImageFromUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const base64 = imageToBase64(img);
        resolve(base64);
      } catch (error) {
        reject(error);
      }
    };

    img.onerror = () => {
      reject(new Error(`Failed to load image: ${url}`));
    };

    img.src = url;
  });
}

/**
 * Convert image element to base64 with optional resizing
 */
function imageToBase64(img: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Failed to get canvas context');
  }

  // Calculate dimensions (resize if too large)
  let { width, height } = img;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  canvas.width = width;
  canvas.height = height;

  // Draw and convert
  ctx.drawImage(img, 0, 0, width, height);

  // Use JPEG for smaller size (most panels are photos/illustrations)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

  // Return just the base64 part (remove data:image/jpeg;base64, prefix)
  return dataUrl.split(',')[1];
}

/**
 * Batch capture multiple panels
 */
export async function capturePanels(
  panels: PanelInfo[]
): Promise<Map<string, string>> {
  const results = new Map<string, string>();

  // Capture in parallel with concurrency limit
  const CONCURRENCY = 3;
  for (let i = 0; i < panels.length; i += CONCURRENCY) {
    const batch = panels.slice(i, i + CONCURRENCY);
    const captures = await Promise.allSettled(
      batch.map(async (panel) => ({
        id: panel.id,
        data: await capturePanel(panel),
      }))
    );

    for (const result of captures) {
      if (result.status === 'fulfilled') {
        results.set(result.value.id, result.value.data);
      }
    }
  }

  return results;
}

/**
 * Check if an image is likely to have dialog (heuristic)
 * Returns false for images that are likely just art/backgrounds
 */
export function likelyHasDialog(img: HTMLImageElement): boolean {
  // Very small images are unlikely to have readable text
  if (img.naturalWidth < 200 || img.naturalHeight < 100) {
    return false;
  }

  // Very wide/short images might be dividers
  const aspectRatio = img.naturalWidth / img.naturalHeight;
  if (aspectRatio > 5) {
    return false;
  }

  return true;
}
