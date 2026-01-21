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
   * Add a panel to the queue
   */
  addToQueue(panel: PanelInfo, dialogs: ProcessedDialog[]): void {
    if (dialogs.length > 0) {
      this.queue.push({ panel, dialogs });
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
    if (!this.speakFn) {
      this.emitError(new Error('Speak function not set'));
      return;
    }

    if (this.queue.length === 0) {
      this.emitError(new Error('No dialogs in queue'));
      return;
    }

    if (this.state === 'paused') {
      // Resume handled by TTS engine directly
      this.setState('playing');
      return;
    }

    this.setState('playing');
    await this.playCurrentDialog();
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
    this.stopFn?.();
    this.setState('idle');
    this.currentPanelIndex = 0;
    this.currentDialogIndex = 0;
  }

  /**
   * Skip to next dialog
   */
  async next(): Promise<void> {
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
    if (this.state !== 'playing' || !this.speakFn) return;

    const item = this.queue[this.currentPanelIndex];
    if (!item) {
      this.callbacks.onComplete?.();
      this.setState('idle');
      return;
    }

    const dialog = item.dialogs[this.currentDialogIndex];
    if (!dialog) {
      await this.next();
      return;
    }

    // Emit progress
    const progress = this.getProgress();
    this.callbacks.onProgress?.(progress.current, progress.total);
    this.callbacks.onDialogChange?.(dialog, this.currentDialogIndex);

    try {
      await this.speakFn(dialog);

      // If still playing, advance to next
      if (this.state === 'playing') {
        await this.next();
      }
    } catch (error) {
      if (this.state === 'playing') {
        // Try to continue on error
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
