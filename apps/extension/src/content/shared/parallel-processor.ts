import type { PanelInfo } from "@bubbdub/shared";

interface ProcessorOptions {
	/** Maximum concurrent requests (default: 5) */
	concurrency?: number;
	/** Progress callback */
	onProgress?: (completed: number, total: number) => void;
}

/**
 * Process panels in parallel with concurrency limit.
 *
 * Unlike Promise.all, this limits how many panels are processed concurrently
 * to avoid overwhelming the LLM API while still being faster than sequential.
 */
export async function processPanelsParallel(
	panels: PanelInfo[],
	processOne: (panel: PanelInfo) => Promise<void>,
	options?: ProcessorOptions,
): Promise<void> {
	const { concurrency = 100, onProgress } = options ?? {};
	const total = panels.length;

	if (total === 0) return;

	let completed = 0;
	let nextIndex = 0;

	// Worker function that processes panels from the queue
	async function worker(): Promise<void> {
		while (nextIndex < total) {
			const index = nextIndex++;
			const panel = panels[index];

			try {
				await processOne(panel);
			} catch (error) {
				// Log but continue - one failure shouldn't stop others
				console.error(`[Bubbdub] Panel processing failed:`, error);
			}

			completed++;
			onProgress?.(completed, total);
		}
	}

	// Start workers up to concurrency limit
	const workers = Array.from({ length: Math.min(concurrency, total) }, () =>
		worker(),
	);

	// Wait for all workers to complete
	await Promise.all(workers);
}
