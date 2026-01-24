import type { ProcessedDialog } from '../types/dialog';
import type { PanelInfo } from '../types/panel';
import type { PlaybackState } from '../types/messages';

/**
 * Event callbacks for playback controller
 */
export interface PlaybackCallbacks {
  onStateChange?: (state: PlaybackState) => void;
  onPanelChange?: (panel: PanelInfo, index: number) => void;
  onDialogChange?: (dialog: ProcessedDialog, index: number) => void;
  onProgress?: (current: number, total: number) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}

/**
 * Playback queue item
 */
interface QueueItem {
  panel: PanelInfo;
  dialogs: ProcessedDialog[];
}

/**
 * Controls the playback of dialog across panels
 */
export class PlaybackController {
  private state: PlaybackState = 'idle';
  private queue: QueueItem[] = [];
  private currentPanelIndex = 0;
  private currentDialogIndex = 0;
  private callbacks: PlaybackCallbacks = {};
  private speakFn: ((dialog: ProcessedDialog) => Promise<void>) | null = null;
  private stopFn: (() => void) | null = null;
  private totalDetectedPanels = 0;
  /** Flag to prevent auto-advance when TTS is intentionally stopped */
  private isIntentionallyStopping = false;
  /** Flag to prevent concurrent playback operations */
  private isProcessingPlayback = false;

  constructor(callbacks?: PlaybackCallbacks) {
    if (callbacks) {
      this.callbacks = callbacks;
    }
  }

  /**
   * Set the speak function (injected from TTS engine)
   */
  setSpeakFunction(
    speak: (dialog: ProcessedDialog) => Promise<void>,
    stop: () => void
  ): void {
    this.speakFn = speak;
    this.stopFn = stop;
  }

  /**
   * Set event callbacks
   */
  setCallbacks(callbacks: PlaybackCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  /**
   * Set total detected panels count (for accurate progress display)
   */
  setTotalPanels(count: number): void {
    this.totalDetectedPanels = count;
  }

  /**
   * Get current state
   */
  getState(): PlaybackState {
    return this.state;
  }

  /**
   * Get current panel info
   */
  getCurrentPanel(): PanelInfo | null {
    return this.queue[this.currentPanelIndex]?.panel || null;
  }

  /**
   * Get total estimated duration for the current panel's dialogs (in milliseconds)
   */
  getCurrentPanelDuration(): number {
    const item = this.queue[this.currentPanelIndex];
    if (!item) return 0;
    return item.dialogs.reduce((sum, d) => sum + (d.estimatedDuration ?? 0), 0);
  }

  /**
   * Get total estimated duration for a specific panel by index (in milliseconds)
   */
  getPanelDuration(panelIndex: number): number {
    const item = this.queue[panelIndex];
    if (!item) return 0;
    return item.dialogs.reduce((sum, d) => sum + (d.estimatedDuration ?? 0), 0);
  }

  /**
   * Get current dialog
   */
  getCurrentDialog(): ProcessedDialog | null {
    const item = this.queue[this.currentPanelIndex];
    return item?.dialogs[this.currentDialogIndex] || null;
  }

  /**
   * Get progress info
   */
  getProgress(): { current: number; total: number; panelProgress: string } {
    // Handle empty queue edge case
    if (this.queue.length === 0) {
      const totalPanels = this.totalDetectedPanels || 0;
      return {
        current: 0,
        total: 0,
        panelProgress: `0/${totalPanels}`,
      };
    }

    const totalDialogs = this.queue.reduce(
      (sum, item) => sum + item.dialogs.length,
      0
    );
    let current = 0;
    for (let i = 0; i < this.currentPanelIndex; i++) {
      current += this.queue[i].dialogs.length;
    }
    current += this.currentDialogIndex;

    // Use totalDetectedPanels if set, otherwise fall back to queue length
    const totalPanels = this.totalDetectedPanels || this.queue.length;

    return {
      current,
      total: totalDialogs,
      panelProgress: `${this.currentPanelIndex + 1}/${totalPanels}`,
    };
  }

  /**
   * Load panels and their dialogs into the queue
   */
  loadQueue(items: QueueItem[]): void {
    this.queue = items.filter((item) => item.dialogs.length > 0);
    this.currentPanelIndex = 0;
    this.currentDialogIndex = 0;
    this.setState('idle');
  }

  /**
   * Add a panel to the queue in document order
   * Uses binary search to insert at the correct position based on panel.index
   */
  addToQueue(panel: PanelInfo, dialogs: ProcessedDialog[]): void {
    if (dialogs.length === 0) return;

    // Prevent duplicates
    if (this.queue.some((item) => item.panel.id === panel.id)) return;

    const newItem: QueueItem = { panel, dialogs };

    // Binary search for insertion point based on panel.index
    // Use <= for stable sort: when indices are equal, insert after existing items
    let low = 0;
    let high = this.queue.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (this.queue[mid].panel.index <= panel.index) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }

    this.queue.splice(low, 0, newItem);

    // Adjust current position if we inserted before it
    // BUT only if we're not actively processing playback (to avoid race condition)
    if (low <= this.currentPanelIndex && this.state !== 'idle' && !this.isProcessingPlayback) {
      this.currentPanelIndex++;
    }
  }

  /**
   * Clear the queue
   */
  clearQueue(): void {
    this.stop();
    this.queue = [];
    this.currentPanelIndex = 0;
    this.currentDialogIndex = 0;
  }

  /**
   * Start or resume playback
   */
  async play(): Promise<void> {
    console.log('[PlaybackController] play() called, queue length:', this.queue.length, 'state:', this.state);

    // Prevent concurrent playback operations
    if (this.isProcessingPlayback) {
      console.log('[PlaybackController] Already processing playback, ignoring');
      return;
    }

    if (!this.speakFn) {
      this.emitError(new Error('Speak function not set'));
      return;
    }

    if (this.queue.length === 0) {
      console.log('[PlaybackController] Queue is empty!');
      this.emitError(new Error('No dialogs in queue'));
      return;
    }

    // Already playing - ignore duplicate play() calls
    if (this.state === 'playing') {
      console.log('[PlaybackController] Already playing, ignoring');
      return;
    }

    if (this.state === 'paused') {
      // Resume handled by TTS engine directly
      this.setState('playing');
      return;
    }

    // Handle recovery from error state - reset and allow playback to resume
    if (this.state === 'error') {
      console.log('[PlaybackController] Recovering from error state');
      // Don't reset position - allow resuming from where we were
    }

    this.isProcessingPlayback = true;
    try {
      this.setState('playing');

      // NOTE: We intentionally do NOT call onPanelChange here.
      // The auto-scroller should only scroll when the panel actually changes
      // via next()/previous(), not on initial play. This prevents scroll events
      // from triggering MutationObserver feedback loops.

      await this.playCurrentDialog();
    } finally {
      this.isProcessingPlayback = false;
    }
  }

  /**
   * Pause playback
   */
  pause(): void {
    if (this.state === 'playing') {
      this.setState('paused');
    }
  }

  /**
   * Stop playback completely
   */
  stop(): void {
    this.isIntentionallyStopping = true;
    this.stopFn?.();
    this.setState('idle');
    this.currentPanelIndex = 0;
    this.currentDialogIndex = 0;
    this.isIntentionallyStopping = false;
  }

  /**
   * Skip to next dialog
   */
  async next(): Promise<void> {
    this.isIntentionallyStopping = true;
    this.stopFn?.();

    const currentItem = this.queue[this.currentPanelIndex];
    if (!currentItem) return;

    if (this.currentDialogIndex < currentItem.dialogs.length - 1) {
      // Next dialog in same panel
      this.currentDialogIndex++;
    } else if (this.currentPanelIndex < this.queue.length - 1) {
      // Next panel
      this.currentPanelIndex++;
      this.currentDialogIndex = 0;
      this.callbacks.onPanelChange?.(
        this.queue[this.currentPanelIndex].panel,
        this.currentPanelIndex
      );
    } else {
      // End of queue
      this.setState('idle');
      this.callbacks.onComplete?.();
      return;
    }

    if (this.state === 'playing') {
      await this.playCurrentDialog();
    }
  }

  /**
   * Go to previous dialog
   */
  async previous(): Promise<void> {
    this.isIntentionallyStopping = true;
    this.stopFn?.();

    if (this.currentDialogIndex > 0) {
      // Previous dialog in same panel
      this.currentDialogIndex--;
    } else if (this.currentPanelIndex > 0) {
      // Previous panel (go to last dialog)
      this.currentPanelIndex--;
      const item = this.queue[this.currentPanelIndex];
      this.currentDialogIndex = item.dialogs.length - 1;
      this.callbacks.onPanelChange?.(item.panel, this.currentPanelIndex);
    }

    if (this.state === 'playing') {
      await this.playCurrentDialog();
    }
  }

  /**
   * Jump to specific panel
   */
  async jumpToPanel(panelIndex: number): Promise<void> {
    if (panelIndex < 0 || panelIndex >= this.queue.length) return;

    this.isIntentionallyStopping = true;
    this.stopFn?.();
    this.currentPanelIndex = panelIndex;
    this.currentDialogIndex = 0;

    this.callbacks.onPanelChange?.(
      this.queue[this.currentPanelIndex].panel,
      this.currentPanelIndex
    );

    if (this.state === 'playing') {
      await this.playCurrentDialog();
    }
  }

  /**
   * Play the current dialog
   */
  private async playCurrentDialog(): Promise<void> {
    console.log('[PlaybackController] playCurrentDialog() - state:', this.state, 'panelIdx:', this.currentPanelIndex, 'dialogIdx:', this.currentDialogIndex);

    if (this.state !== 'playing' || !this.speakFn) {
      console.log('[PlaybackController] Skipping - state not playing or no speakFn');
      return;
    }

    // Reset the intentional stop flag - we're starting fresh
    this.isIntentionallyStopping = false;

    const item = this.queue[this.currentPanelIndex];
    if (!item) {
      console.log('[PlaybackController] No item at panelIndex', this.currentPanelIndex, '- completing');
      this.callbacks.onComplete?.();
      this.setState('idle');
      return;
    }

    const dialog = item.dialogs[this.currentDialogIndex];
    if (!dialog) {
      console.log('[PlaybackController] No dialog at index', this.currentDialogIndex, '- advancing');
      await this.next();
      return;
    }

    console.log('[PlaybackController] Speaking dialog:', dialog.line.text.substring(0, 50) + '...');

    // Emit progress
    const progress = this.getProgress();
    this.callbacks.onProgress?.(progress.current, progress.total);
    this.callbacks.onDialogChange?.(dialog, this.currentDialogIndex);

    try {
      await this.speakFn(dialog);
      console.log('[PlaybackController] speakFn completed, state:', this.state, 'intentionallyStopping:', this.isIntentionallyStopping);

      // If still playing AND not intentionally stopped, advance to next
      // When next/previous/stop is called, they set isIntentionallyStopping
      // and handle advancement themselves
      if (this.state === 'playing' && !this.isIntentionallyStopping) {
        await this.next();
      }
    } catch (err) {
      console.log('[PlaybackController] speakFn error:', err);
      // Only continue on error if we're still playing and not intentionally stopped
      if (this.state === 'playing' && !this.isIntentionallyStopping) {
        await this.next();
      }
    }
  }

  /**
   * Update state and emit change
   */
  private setState(state: PlaybackState): void {
    this.state = state;
    this.callbacks.onStateChange?.(state);
  }

  /**
   * Emit an error
   */
  private emitError(error: Error): void {
    this.setState('error');
    this.callbacks.onError?.(error);
  }
}
