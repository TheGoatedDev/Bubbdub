import {
  DialogParser,
  VoiceManager,
  TTSEngine,
  PlaybackController,
} from '@bubbdub/shared';
import type { PanelInfo, ProcessedDialog } from '@bubbdub/shared';
import { createPanelDetector, observePanels } from '../shared/panel-detector';
import { likelyHasDialog } from '../shared/image-capturer';
import { PlaybackUI } from '../shared/playback-ui';
import { requestDialogExtractionByUrl, onContentMessage } from '../../lib/messaging';

console.log('[Bubbdub] Webtoon content script loaded');

/**
 * Webtoon panel detector configuration
 */
const webtoonDetector = createPanelDetector('webtoon', {
  // Webtoon uses img tags inside the viewer container
  panelSelector: '#_imageList img, .viewer_img img, .viewer_lst img',
  seriesIdSelector: '.subj_info .subj',
  chapterSelector: '.subj_info .tx',
});

/**
 * Main content script class for Webtoon
 */
class WebtoonContent {
  private detector = webtoonDetector;
  private parser = new DialogParser();
  private voiceManager = new VoiceManager();
  private ttsEngine: TTSEngine;
  private playbackController: PlaybackController;
  private ui = new PlaybackUI();
  private cleanup: (() => void) | null = null;
  private processedPanels = new Set<string>();

  constructor() {
    // Set up TTS engine with callbacks
    this.ttsEngine = new TTSEngine({
      onStart: (text) => {
        console.log('[Bubbdub] Speaking:', text.substring(0, 50) + '...');
      },
      onEnd: () => {
        console.log('[Bubbdub] Finished speaking');
      },
      onError: (error) => {
        console.error('[Bubbdub] TTS Error:', error);
      },
    });

    // Set up playback controller
    this.playbackController = new PlaybackController({
      onStateChange: (state) => {
        this.ui.update({ playbackState: state });
      },
      onDialogChange: (dialog, index) => {
        this.ui.update({
          playbackState: this.playbackController.getState(),
          currentSpeaker: dialog.line.speaker,
          currentText: dialog.line.text,
          progress: this.playbackController.getProgress(),
        });
      },
      onComplete: () => {
        console.log('[Bubbdub] Playback complete');
      },
      onError: (error) => {
        console.error('[Bubbdub] Playback error:', error);
      },
    });

    // Connect TTS to playback controller
    this.playbackController.setSpeakFunction(
      (dialog) => this.speakDialog(dialog),
      () => this.ttsEngine.stop()
    );
  }

  /**
   * Initialize the content script
   */
  async initialize(): Promise<void> {
    console.log('[Bubbdub] Initializing Webtoon content script');

    // Predetect all panels immediately to show accurate total in progress bar
    const initialDetection = this.detector.detect();
    this.playbackController.setTotalPanels(initialDetection.panels.length);
    console.log(`[Bubbdub] Detected ${initialDetection.panels.length} total panels`);

    // Initialize voice manager
    await this.voiceManager.initialize();

    // Set series ID for voice persistence
    const seriesId = this.detector.getSeriesId();
    if (seriesId) {
      this.voiceManager.setSeriesId(seriesId);
    }

    // Create and configure UI
    this.ui.create();
    this.ui.onControl({
      onPlay: () => this.play(),
      onPause: () => this.pause(),
      onNext: () => this.next(),
      onPrevious: () => this.previous(),
      onStop: () => this.stop(),
    });

    // Start observing panels
    this.startObserving();

    // Listen for messages from popup/background
    onContentMessage((message) => {
      if (message.type === 'PLAYBACK_CONTROL') {
        switch (message.payload.command) {
          case 'play':
            this.play();
            break;
          case 'pause':
            this.pause();
            break;
          case 'stop':
            this.stop();
            break;
          case 'next':
            this.next();
            break;
          case 'previous':
            this.previous();
            break;
        }
      }
    });

    // Show UI
    this.ui.show();

    console.log('[Bubbdub] Webtoon content script initialized');
  }

  /**
   * Start observing for panel changes
   */
  private startObserving(): void {
    this.cleanup = observePanels(
      '#_imageList, .viewer_img, .viewer_lst',
      (panels) => this.onPanelsChanged(panels),
      this.detector
    );

    // Initial detection
    const initialPanels = this.detector.detectVisible();
    this.onPanelsChanged(initialPanels);
  }

  /**
   * Handle panel changes (scroll, new panels loaded)
   */
  private async onPanelsChanged(panels: PanelInfo[]): Promise<void> {
    // Filter to unprocessed panels that likely have dialog
    const toProcess = panels.filter((panel) => {
      if (this.processedPanels.has(panel.id)) return false;
      if (!panel.element) return false;
      return likelyHasDialog(panel.element);
    });

    if (toProcess.length === 0) return;

    console.log(`[Bubbdub] Processing ${toProcess.length} new panels`);

    // Process panels sequentially to maintain order
    for (const panel of toProcess) {
      await this.processPanel(panel);
    }
  }

  /**
   * Process a single panel
   */
  private async processPanel(panel: PanelInfo): Promise<void> {
    try {
      this.processedPanels.add(panel.id);

      // Get context from previous dialog
      const currentDialog = this.playbackController.getCurrentDialog();
      const context = currentDialog
        ? `Previous speaker: ${currentDialog.line.speaker || 'Unknown'}\nPrevious line: ${currentDialog.line.text}`
        : undefined;

      // Request dialog extraction from background (uses declarativeNetRequest to add Referer)
      console.log(`[Bubbdub] Extracting dialog from: ${panel.src.substring(0, 80)}...`);
      const response = await requestDialogExtractionByUrl(panel.id, panel.src, context);

      if (response.type === 'ERROR') {
        console.error('[Bubbdub] Extraction error:', response.payload.message);
        return;
      }

      if (response.type === 'EXTRACT_DIALOG_RESULT') {
        const { extraction } = response.payload;

        if (!this.parser.hasDialog(extraction)) {
          console.log(`[Bubbdub] No dialog in panel ${panel.id}`);
          return;
        }

        // Process the extraction
        const processed = this.parser.processPanel(panel, extraction);
        if (!processed) return;

        // Convert to processed dialogs with voice assignments
        const processedDialogs: ProcessedDialog[] = processed.dialogLines.map(
          (line, index) => {
            const character = processed.characters?.find(
              (c) => c.name === line.speaker
            );
            const voice = this.voiceManager.getVoiceForCharacter(
              line.speaker || 'Unknown',
              character
            );

            return {
              id: `${panel.id}-${index}`,
              line,
              voice,
              estimatedDuration: this.ttsEngine.estimateDuration(
                line.text,
                voice.rate
              ),
            };
          }
        );

        // Add to playback queue
        this.playbackController.addToQueue(panel, processedDialogs);

        console.log(
          `[Bubbdub] Added ${processedDialogs.length} dialogs from panel ${panel.id}`
        );
      }
    } catch (error) {
      console.error(`[Bubbdub] Error processing panel ${panel.id}:`, error);
    }
  }

  /**
   * Speak a processed dialog
   */
  private async speakDialog(dialog: ProcessedDialog): Promise<void> {
    await this.ttsEngine.speak(dialog.line, dialog.voice);
  }

  /**
   * Play controls
   */
  play(): void {
    this.playbackController.play();
  }

  pause(): void {
    this.playbackController.pause();
    this.ttsEngine.pause();
  }

  stop(): void {
    this.playbackController.stop();
  }

  next(): void {
    this.playbackController.next();
  }

  previous(): void {
    this.playbackController.previous();
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.cleanup?.();
    this.ui.destroy();
    this.ttsEngine.stop();
    this.playbackController.clearQueue();
  }
}

// Initialize when DOM is ready
const content = new WebtoonContent();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => content.initialize());
} else {
  content.initialize();
}

// Cleanup on page unload
window.addEventListener('unload', () => content.destroy());
