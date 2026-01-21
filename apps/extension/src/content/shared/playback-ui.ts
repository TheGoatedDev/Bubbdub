import type { PlaybackState } from '@bubbdub/shared';

/**
 * Create an element with attributes and children
 */
function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
  children?: (HTMLElement | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
  }
  if (children) {
    for (const child of children) {
      if (typeof child === 'string') {
        el.appendChild(document.createTextNode(child));
      } else {
        el.appendChild(child);
      }
    }
  }
  return el;
}

/**
 * Playback UI overlay component
 */
export class PlaybackUI {
  private container: HTMLDivElement | null = null;
  private isVisible = false;
  private styleElement: HTMLStyleElement | null = null;

  /**
   * Create the UI overlay
   */
  create(): void {
    if (this.container) return;

    this.container = this.buildUI();
    this.applyStyles();

    document.body.appendChild(this.container);
    this.attachEventListeners();
  }

  /**
   * Build the UI using DOM methods
   */
  private buildUI(): HTMLDivElement {
    const container = createElement('div', { id: 'bubbdub-playback-ui' });

    // Controls section
    const controls = createElement('div', { class: 'bubbdub-controls' });
    controls.appendChild(createElement('button', { id: 'bubbdub-prev-btn', title: 'Previous' }, ['⏮']));
    controls.appendChild(createElement('button', { id: 'bubbdub-play-btn', title: 'Play/Pause' }, ['▶']));
    controls.appendChild(createElement('button', { id: 'bubbdub-next-btn', title: 'Next' }, ['⏭']));
    controls.appendChild(createElement('button', { id: 'bubbdub-stop-btn', title: 'Stop' }, ['⏹']));
    container.appendChild(controls);

    // Info section
    const info = createElement('div', { class: 'bubbdub-info' });

    const speakerRow = createElement('div', { class: 'bubbdub-speaker-row' });
    speakerRow.appendChild(createElement('span', { id: 'bubbdub-status', class: 'bubbdub-status bubbdub-status-idle' }));
    speakerRow.appendChild(createElement('span', { id: 'bubbdub-speaker' }, ['-']));
    speakerRow.appendChild(createElement('span', { id: 'bubbdub-progress' }, ['0/0']));
    info.appendChild(speakerRow);

    info.appendChild(createElement('div', { id: 'bubbdub-text', class: 'bubbdub-text' }));
    container.appendChild(info);

    // Close button
    container.appendChild(createElement('button', { id: 'bubbdub-close-btn', class: 'bubbdub-close', title: 'Hide' }, ['×']));

    return container;
  }

  /**
   * Show the UI
   */
  show(): void {
    if (!this.container) this.create();
    if (this.container) {
      this.container.style.display = 'flex';
      this.isVisible = true;
    }
  }

  /**
   * Hide the UI
   */
  hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
      this.isVisible = false;
    }
  }

  /**
   * Toggle visibility
   */
  toggle(): void {
    if (this.isVisible) {
      this.hide();
    } else {
      this.show();
    }
  }

  /**
   * Update the UI state
   */
  update(state: {
    playbackState: PlaybackState;
    currentSpeaker?: string;
    currentText?: string;
    progress?: { current: number; total: number; panelProgress: string };
  }): void {
    if (!this.container) return;

    // Update play/pause button
    const playBtn = this.container.querySelector('#bubbdub-play-btn');
    if (playBtn) {
      playBtn.textContent = state.playbackState === 'playing' ? '⏸' : '▶';
    }

    // Update speaker
    const speakerEl = this.container.querySelector('#bubbdub-speaker');
    if (speakerEl) {
      speakerEl.textContent = state.currentSpeaker || '-';
    }

    // Update current text
    const textEl = this.container.querySelector('#bubbdub-text');
    if (textEl) {
      textEl.textContent = state.currentText || '';
    }

    // Update progress (show panel progress, not dialog progress)
    const progressEl = this.container.querySelector('#bubbdub-progress');
    if (progressEl && state.progress) {
      progressEl.textContent = state.progress.panelProgress;
    }

    // Update status indicator
    const statusEl = this.container.querySelector('#bubbdub-status');
    if (statusEl) {
      statusEl.className = `bubbdub-status bubbdub-status-${state.playbackState}`;
    }
  }

  /**
   * Set callbacks for UI events
   */
  onControl(callbacks: {
    onPlay?: () => void;
    onPause?: () => void;
    onNext?: () => void;
    onPrevious?: () => void;
    onStop?: () => void;
  }): void {
    if (!this.container) return;

    const playBtn = this.container.querySelector('#bubbdub-play-btn');
    const nextBtn = this.container.querySelector('#bubbdub-next-btn');
    const prevBtn = this.container.querySelector('#bubbdub-prev-btn');
    const stopBtn = this.container.querySelector('#bubbdub-stop-btn');

    playBtn?.addEventListener('click', () => {
      const isPlaying = playBtn.textContent === '⏸';
      if (isPlaying) {
        callbacks.onPause?.();
      } else {
        callbacks.onPlay?.();
      }
    });

    nextBtn?.addEventListener('click', () => callbacks.onNext?.());
    prevBtn?.addEventListener('click', () => callbacks.onPrevious?.());
    stopBtn?.addEventListener('click', () => callbacks.onStop?.());
  }

  /**
   * Destroy the UI
   */
  destroy(): void {
    this.container?.remove();
    this.styleElement?.remove();
    this.container = null;
    this.styleElement = null;
    this.isVisible = false;
  }

  /**
   * Apply styles
   */
  private applyStyles(): void {
    if (this.styleElement) return;

    this.styleElement = document.createElement('style');
    this.styleElement.textContent = `
      #bubbdub-playback-ui {
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: #1a1a2e;
        color: #eee;
        border-radius: 12px;
        padding: 12px 16px;
        display: none;
        flex-direction: column;
        gap: 8px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        z-index: 999999;
        min-width: 280px;
        max-width: 400px;
      }

      #bubbdub-playback-ui .bubbdub-controls {
        display: flex;
        gap: 8px;
        justify-content: center;
      }

      #bubbdub-playback-ui button {
        background: #2d2d44;
        border: none;
        color: #fff;
        width: 36px;
        height: 36px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 16px;
        transition: background 0.2s;
      }

      #bubbdub-playback-ui button:hover {
        background: #3d3d5c;
      }

      #bubbdub-playback-ui .bubbdub-close {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 24px;
        height: 24px;
        font-size: 14px;
        padding: 0;
      }

      #bubbdub-playback-ui .bubbdub-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      #bubbdub-playback-ui .bubbdub-speaker-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      #bubbdub-playback-ui #bubbdub-speaker {
        font-weight: bold;
        color: #7c3aed;
        flex: 1;
      }

      #bubbdub-playback-ui #bubbdub-progress {
        color: #888;
        font-size: 12px;
      }

      #bubbdub-playback-ui .bubbdub-text {
        color: #ccc;
        font-size: 13px;
        line-height: 1.4;
        max-height: 60px;
        overflow-y: auto;
      }

      #bubbdub-playback-ui .bubbdub-status {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      #bubbdub-playback-ui .bubbdub-status-idle {
        background: #666;
      }

      #bubbdub-playback-ui .bubbdub-status-playing {
        background: #22c55e;
        animation: bubbdub-pulse 1s infinite;
      }

      #bubbdub-playback-ui .bubbdub-status-paused {
        background: #eab308;
      }

      #bubbdub-playback-ui .bubbdub-status-loading {
        background: #3b82f6;
        animation: bubbdub-pulse 0.5s infinite;
      }

      #bubbdub-playback-ui .bubbdub-status-error {
        background: #ef4444;
      }

      @keyframes bubbdub-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
    `;

    document.head.appendChild(this.styleElement);
  }

  /**
   * Attach event listeners
   */
  private attachEventListeners(): void {
    if (!this.container) return;

    const closeBtn = this.container.querySelector('#bubbdub-close-btn');
    closeBtn?.addEventListener('click', () => this.hide());

    // Allow dragging the UI
    this.makeDraggable();
  }

  /**
   * Make the UI draggable
   */
  private makeDraggable(): void {
    if (!this.container) return;

    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    const onMouseDown = (e: MouseEvent) => {
      // Don't drag if clicking buttons
      if ((e.target as HTMLElement).tagName === 'BUTTON') return;

      isDragging = true;
      offsetX = e.clientX - this.container!.getBoundingClientRect().left;
      offsetY = e.clientY - this.container!.getBoundingClientRect().top;
      this.container!.style.cursor = 'grabbing';
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging || !this.container) return;

      const x = e.clientX - offsetX;
      const y = e.clientY - offsetY;

      this.container.style.left = `${x}px`;
      this.container.style.top = `${y}px`;
      this.container.style.right = 'auto';
      this.container.style.bottom = 'auto';
    };

    const onMouseUp = () => {
      isDragging = false;
      if (this.container) {
        this.container.style.cursor = 'default';
      }
    };

    this.container.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }
}
