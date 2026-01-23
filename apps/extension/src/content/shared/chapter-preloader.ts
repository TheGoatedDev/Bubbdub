import type { PanelInfo } from "@bubbdub/shared";
import type { PanelDetector } from "./panel-detector";

/**
 * Result of chapter preloading
 */
export interface PreloadResult {
	panels: PanelInfo[];
	totalImages: number;
}

/**
 * Callbacks for preload progress updates
 */
export interface PreloadCallbacks {
	onProgress?: (message: string) => void;
}

/**
 * Delay helper
 */
function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Create the loading overlay element
 */
function createLoadingOverlay(): HTMLElement {
	const overlay = document.createElement("div");
	overlay.id = "bubbdub-preload-overlay";

	overlay.innerHTML = `
    <div class="bubbdub-loader">
      <div class="bubbdub-spinner"></div>
      <p id="bubbdub-preload-status">Loading chapter for dubbing...</p>
    </div>
  `;

	// Apply styles
	const style = document.createElement("style");
	style.textContent = `
    #bubbdub-preload-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0.6);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 9999999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      backdrop-filter: blur(32px);
    }

    #bubbdub-preload-overlay .bubbdub-loader {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
      color: #fff;
    }

    #bubbdub-preload-overlay .bubbdub-spinner {
      width: 48px;
      height: 48px;
      border: 4px solid rgba(255, 255, 255, 0.2);
      border-top-color: #7c3aed;
      border-radius: 50%;
      animation: bubbdub-spin 1s linear infinite;
    }

    #bubbdub-preload-overlay p {
      margin: 0;
      font-size: 16px;
      color: #ccc;
    }

    @keyframes bubbdub-spin {
      to { transform: rotate(360deg); }
    }
  `;

	overlay.appendChild(style);
	return overlay;
}

/**
 * Update the loading overlay status message
 */
function updateOverlayStatus(overlay: HTMLElement, message: string): void {
	const statusEl = overlay.querySelector("#bubbdub-preload-status");
	if (statusEl) {
		statusEl.textContent = message;
	}
}

/**
 * Scroll through the entire page to trigger lazy loading
 */
async function scrollThroughPage(
	overlay: HTMLElement,
	callbacks?: PreloadCallbacks,
): Promise<void> {
	const scrollHeight = document.documentElement.scrollHeight;
	const viewportHeight = window.innerHeight;
	const scrollStep = viewportHeight * 0.8;

	let currentY = 0;
	const totalSteps = Math.ceil(scrollHeight / scrollStep);
	let step = 0;

	while (currentY < scrollHeight) {
		window.scrollTo({ top: currentY, behavior: "instant" });
		step++;

		const progress = Math.min(100, Math.round((step / totalSteps) * 100));
		const message = `Scanning page... ${progress}%`;
		updateOverlayStatus(overlay, message);
		callbacks?.onProgress?.(message);

		// Brief pause to trigger lazy load observers
		await delay(50);
		currentY += scrollStep;
	}

	// Scroll to bottom to ensure last panels load
	window.scrollTo({ top: scrollHeight, behavior: "instant" });
	await delay(100);
}

/**
 * Per-image timeout in milliseconds
 */
const IMAGE_LOAD_TIMEOUT_MS = 10000;

/**
 * Wait for all images in the container to load
 */
async function waitForAllImages(
	containerSelector: string,
	overlay: HTMLElement,
	callbacks?: PreloadCallbacks,
): Promise<void> {
	const message = "Waiting for images to load...";
	updateOverlayStatus(overlay, message);
	callbacks?.onProgress?.(message);

	// Find all images in the containers
	const selectors = containerSelector.split(",").map((s) => s.trim());
	const images: HTMLImageElement[] = [];

	for (const selector of selectors) {
		const container = document.querySelector(selector);
		if (container) {
			const imgs = container.querySelectorAll("img");
			images.push(...Array.from(imgs));
		}
	}

	if (images.length === 0) {
		// Do NOT fall back to all images on page - that would include ads, navigation icons, etc.
		console.warn(
			`[Bubbdub] No images found in container selector: ${containerSelector}. ` +
				"Check that the selector matches the current page structure.",
		);
		return;
	}

	// Wait for all images to load (with per-image timeout)
	let loaded = 0;
	const total = images.length;

	await Promise.all(
		images.map((img, index) => {
			if (img.complete) {
				loaded++;
				return Promise.resolve();
			}

			// Wrap image load in a timeout to avoid blocking forever
			return new Promise<void>((resolve) => {
				let settled = false;

				const settle = (timedOut = false) => {
					if (settled) return;
					settled = true;

					if (timedOut) {
						console.warn(
							`[Bubbdub] Image ${index + 1}/${total} timed out after ${IMAGE_LOAD_TIMEOUT_MS}ms: ${img.src?.slice(0, 100)}`,
						);
					}

					loaded++;
					const progress = Math.round((loaded / total) * 100);
					updateOverlayStatus(overlay, `Loading images... ${progress}%`);
					resolve();
				};

				img.onload = () => settle();
				img.onerror = () => settle(); // Resolve even on error to not block

				// Timeout fallback - treat as loaded if it takes too long
				setTimeout(() => settle(true), IMAGE_LOAD_TIMEOUT_MS);
			});
		}),
	);
}

/**
 * Preload the entire chapter by scrolling through the page
 * and waiting for all images to load.
 *
 * This ensures panels are detected with correct positions.
 */
export async function preloadChapter(
	detector: PanelDetector,
	containerSelector: string,
	callbacks?: PreloadCallbacks,
): Promise<PreloadResult> {
	// 1. Create and show loading overlay
	const overlay = createLoadingOverlay();
	document.body.appendChild(overlay);

	// 2. Store original scroll position
	const originalScrollY = window.scrollY;

	try {
		// 3. Scroll through entire page to trigger lazy loading
		await scrollThroughPage(overlay, callbacks);

		// 4. Wait for all images to load
		await waitForAllImages(containerSelector, overlay, callbacks);

		// 5. Wait for layout stabilization (requestAnimationFrame + delay)
		// This ensures the browser has painted all images and layout is stable
		await new Promise<void>((resolve) => {
			requestAnimationFrame(() => {
				// Wait for next paint, then add extra delay for any CSS transitions
				setTimeout(resolve, 250);
			});
		});

		// 6. Detect all panels (now with correct bounds)
		const message = "Detecting panels...";
		updateOverlayStatus(overlay, message);
		callbacks?.onProgress?.(message);

		const result = detector.detect();

		// 7. Restore scroll position
		window.scrollTo({ top: originalScrollY, behavior: "instant" });

		return {
			panels: result.panels,
			totalImages: result.panels.length,
		};
	} catch (error) {
		// Restore scroll position even on error
		window.scrollTo({ top: originalScrollY, behavior: "instant" });
		throw error;
	} finally {
		// 8. Remove overlay (always, even on error)
		overlay.remove();
	}
}

/**
 * Create a "Start Dubbing" button element
 */
export function createStartButton(onStart: () => Promise<void>): HTMLElement {
	const button = document.createElement("button");
	button.id = "bubbdub-start-btn";
	button.textContent = "Start Dubbing";

	// Apply styles
	const style = document.createElement("style");
	style.id = "bubbdub-start-btn-styles";
	style.textContent = `
    #bubbdub-start-btn {
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%);
      color: #fff;
      border: none;
      padding: 14px 28px;
      font-size: 16px;
      font-weight: 600;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border-radius: 12px;
      cursor: pointer;
      z-index: 999998;
      box-shadow: 0 4px 20px rgba(124, 58, 237, 0.4);
      transition: transform 0.2s, box-shadow 0.2s;
    }

    #bubbdub-start-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 24px rgba(124, 58, 237, 0.5);
    }

    #bubbdub-start-btn:active {
      transform: translateY(0);
    }

    #bubbdub-start-btn:disabled {
      background: #4b5563;
      cursor: not-allowed;
      transform: none;
      box-shadow: none;
    }
  `;

	// Add styles to head if not already present
	if (!document.getElementById("bubbdub-start-btn-styles")) {
		document.head.appendChild(style);
	}

	button.onclick = async () => {
		button.disabled = true;
		button.textContent = "Loading...";
		try {
			await onStart();
		} finally {
			// Remove button after start (UI will show playback controls)
			button.remove();
		}
	};

	return button;
}
