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

console.log('[Bubbdub] Tapas content script loaded');

/**
 * Tapas panel detector configuration
 */
const tapasDetector = createPanelDetector('tapas', {
  // Tapas uses img tags inside article content
  panelSelector: '.js-episode-article img.content__img, .episode-article img',
  seriesIdSelector: '.info__title',
  chapterSelector: '.info__episode',
});

/**
 * Main content script class for Tapas
 */
class TapasContent {
  private detector = tapasDetector;
  private parser = new DialogParser();
  private voiceManager = new VoiceManager();
  private ttsEngine: TTSEngine;
  private playbackController: PlaybackController;
  private ui = new PlaybackUI();
  private cleanup: (() => void) | null = null;
  private processedPanels = new Set<string>();

  constructor() {
    this.ttsEngine = new TTSEngine({
      onStart: (text) => {
        console.log('[Bubbdub] Speaking:', text.substring(0, 50) + '...');
      },
      onError: (error) => {
        console.error('[Bubbdub] TTS Error:', error);
      },
    });

    this.playbackController = new PlaybackController({
      onStateChange: (state) => {
        this.ui.update({ playbackState: state });
      },
      onDialogChange: (dialog) => {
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
    });

    this.playbackController.setSpeakFunction(
      (dialog) => this.speakDialog(dialog),
      () => this.ttsEngine.stop()
    );
  }

  async initialize(): Promise<void> {
    console.log('[Bubbdub] Initializing Tapas content script');

    // Predetect all panels immediately to show accurate total in progress bar
    const initialDetection = this.detector.detect();
    this.playbackController.setTotalPanels(initialDetection.panels.length);
    console.log(`[Bubbdub] Detected ${initialDetection.panels.length} total panels`);

    await this.voiceManager.initialize();

    const seriesId = this.detector.getSeriesId();
    if (seriesId) {
      this.voiceManager.setSeriesId(seriesId);
    }

    this.ui.create();
    this.ui.onControl({
      onPlay: () => this.play(),
      onPause: () => this.pause(),
      onNext: () => this.next(),
      onPrevious: () => this.previous(),
      onStop: () => this.stop(),
    });

    this.startObserving();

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

    this.ui.show();
    console.log('[Bubbdub] Tapas content script initialized');
  }

  private startObserving(): void {
    this.cleanup = observePanels(
      '.js-episode-article, .episode-article',
      (panels) => this.onPanelsChanged(panels),
      this.detector
    );

    const initialPanels = this.detector.detectVisible();
    this.onPanelsChanged(initialPanels);
  }

  private async onPanelsChanged(panels: PanelInfo[]): Promise<void> {
    const toProcess = panels.filter((panel) => {
      if (this.processedPanels.has(panel.id)) return false;
      if (!panel.element) return false;
      return likelyHasDialog(panel.element);
    });

    if (toProcess.length === 0) return;

    for (const panel of toProcess) {
      await this.processPanel(panel);
    }
  }

  private async processPanel(panel: PanelInfo): Promise<void> {
    try {
      this.processedPanels.add(panel.id);

      const currentDialog = this.playbackController.getCurrentDialog();
      const context = currentDialog
        ? `Previous speaker: ${currentDialog.line.speaker || 'Unknown'}\nPrevious line: ${currentDialog.line.text}`
        : undefined;

      console.log(`[Bubbdub] Extracting dialog from: ${panel.src.substring(0, 80)}...`);
      const response = await requestDialogExtractionByUrl(panel.id, panel.src, context);

      if (response.type === 'ERROR') {
        console.error('[Bubbdub] Extraction error:', response.payload.message);
        return;
      }

      if (response.type === 'EXTRACT_DIALOG_RESULT') {
        const { extraction } = response.payload;

        if (!this.parser.hasDialog(extraction)) {
          return;
        }

        const processed = this.parser.processPanel(panel, extraction);
        if (!processed) return;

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

        this.playbackController.addToQueue(panel, processedDialogs);
      }
    } catch (error) {
      console.error(`[Bubbdub] Error processing panel ${panel.id}:`, error);
    }
  }

  private async speakDialog(dialog: ProcessedDialog): Promise<void> {
    await this.ttsEngine.speak(dialog.line, dialog.voice);
  }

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

  destroy(): void {
    this.cleanup?.();
    this.ui.destroy();
    this.ttsEngine.stop();
    this.playbackController.clearQueue();
  }
}

const content = new TapasContent();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => content.initialize());
} else {
  content.initialize();
}

window.addEventListener('unload', () => content.destroy());
