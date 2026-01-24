import {
  DialogParser,
  TTSEngine,
  PlaybackController,
} from '@bubbdub/shared';
import type { PanelInfo, ProcessedDialog, VoiceAssignment, AvailableVoice } from '@bubbdub/shared';
import { createPanelDetector, observePanels, type ObserverControls } from '../shared/panel-detector';
import { likelyHasDialog } from '../shared/image-capturer';
import { PlaybackUI } from '../shared/playback-ui';
import { preloadChapter, createStartButton } from '../shared/chapter-preloader';
import { scrollPanelOverDuration, type ScrollController } from '../shared/auto-scroller';
import { processPanelsParallel } from '../shared/parallel-processor';
import {
  requestDialogExtractionByUrl,
  onContentMessage,
} from '../../lib/messaging';
import { storage } from '../../lib/storage';

console.log('[Bubbdub] MangaDex content script loaded');

/**
 * MangaDex panel detector configuration
 * Note: MangaDex uses a React-based reader with dynamic loading
 */
const mangadexDetector = createPanelDetector('mangadex', {
  // MangaDex reader container and images
  panelSelector: '.reader-main img, [class*="reader"] img, .page img',
  seriesIdSelector: '[class*="title"] a, .manga-title',
  chapterSelector: '[class*="chapter-title"], .chapter-title',
});

/**
 * Container selector for MangaDex panels
 */
const CONTAINER_SELECTOR = '.reader-main, [class*="reader"], body';

/**
 * Get the user's selected voice or a sensible default
 */
async function getSelectedVoice(): Promise<AvailableVoice> {
  const voices = speechSynthesis.getVoices();
  const savedURI = await storage.getSelectedVoice();

  if (savedURI) {
    const saved = voices.find((v) => v.voiceURI === savedURI);
    if (saved) {
      return {
        name: saved.name,
        lang: saved.lang,
        localService: saved.localService,
        default: saved.default,
        voiceURI: saved.voiceURI,
      };
    }
  }

  // Fallback to browser default English voice
  const englishVoices = voices.filter((v) => v.lang.startsWith('en'));
  const defaultVoice = englishVoices.find((v) => v.default) || englishVoices[0] || voices[0];

  if (defaultVoice) {
    return {
      name: defaultVoice.name,
      lang: defaultVoice.lang,
      localService: defaultVoice.localService,
      default: defaultVoice.default,
      voiceURI: defaultVoice.voiceURI,
    };
  }

  // Ultimate fallback - empty voice (TTS engine will use browser default)
  return {
    name: '',
    lang: 'en-US',
    localService: true,
    default: true,
    voiceURI: '',
  };
}

/**
 * Main content script class for MangaDex
 */
class MangaDexContent {
  private detector = mangadexDetector;
  private parser = new DialogParser();
  private ttsEngine: TTSEngine;
  private playbackController: PlaybackController;
  private ui = new PlaybackUI();
  private observerControls: ObserverControls | null = null;
  private messageCleanup: (() => void) | null = null;
  private processedPanelUrls = new Set<string>();
  private startButton: HTMLElement | null = null;
  private isInitialized = false;
  private isTtsReady = false;
  private autoScrollEnabled = true;
  private selectedVoice: AvailableVoice | null = null;
  private currentScrollController: ScrollController | null = null;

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
        // Pause observer during playback to prevent feedback loops
        if (state === 'playing') {
          this.observerControls?.pause();
        } else {
          this.observerControls?.resume();
        }
      },
      onDialogChange: (dialog) => {
        this.ui.update({
          playbackState: this.playbackController.getState(),
          currentSpeaker: dialog.line.speaker,
          currentText: dialog.line.text,
          progress: this.playbackController.getProgress(),
        });
      },
      onPanelChange: (panel, index) => {
        // Cancel any existing scroll animation
        this.currentScrollController?.cancel();
        // Start a new scroll animation based on dialog duration
        const duration = this.playbackController.getPanelDuration(index);
        this.currentScrollController = scrollPanelOverDuration(
          panel,
          duration,
          this.autoScrollEnabled
        );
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
    console.log('[Bubbdub] Initializing MangaDex content script');

    // MangaDex needs to wait for React to render panels first
    await this.waitForReader();

    // Warm up TTS engine to avoid Chrome first-utterance issues
    await this.ttsEngine.warmup();

    // Load the user's selected voice
    this.selectedVoice = await getSelectedVoice();
    console.log('[Bubbdub] Using voice:', this.selectedVoice.name || '(browser default)');

    // Mark TTS as ready after warmup completes
    this.isTtsReady = true;

    // Show "Start Dubbing" button
    this.showStartButton();

    this.messageCleanup = onContentMessage((message) => {
      // Guard: ignore playback controls until TTS is ready
      if (!this.isTtsReady) {
        console.log('[Bubbdub] Ignoring message - TTS not ready yet');
        return;
      }

      if (message.type === 'PLAYBACK_CONTROL') {
        switch (message.payload.command) {
          case 'play':
            if (!this.isInitialized) {
              this.startDubbing();
            } else {
              this.play();
            }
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

    console.log('[Bubbdub] MangaDex content script initialized');
  }

  /**
   * Wait for the MangaDex reader to load
   */
  private async waitForReader(): Promise<void> {
    const maxAttempts = 20;
    const delayMs = 500;

    for (let i = 0; i < maxAttempts; i++) {
      const panels = this.detector.detect().panels;
      if (panels.length > 0) {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    console.warn('[Bubbdub] Reader may not have loaded completely');
  }

  /**
   * Show the "Start Dubbing" button
   */
  private showStartButton(): void {
    this.startButton = createStartButton(() => this.startDubbing());
    document.body.appendChild(this.startButton);
  }

  /**
   * Start dubbing - preload chapter and begin playback
   */
  private async startDubbing(): Promise<void> {
    console.log('[Bubbdub] Starting dubbing...');

    // Preload entire chapter
    const { panels } = await preloadChapter(
      this.detector,
      CONTAINER_SELECTOR,
      {
        onProgress: (msg) => console.log(`[Bubbdub] ${msg}`),
      }
    );

    console.log(`[Bubbdub] Preloaded ${panels.length} panels`);
    this.playbackController.setTotalPanels(panels.length);

    // Create and configure UI
    this.ui.create();
    this.ui.onControl({
      onPlay: () => this.play(),
      onPause: () => this.pause(),
      onNext: () => this.next(),
      onPrevious: () => this.previous(),
      onStop: () => this.stop(),
      onScrollToggle: (enabled) => {
        this.autoScrollEnabled = enabled;
      },
    });

    // Process all panels
    const panelsToProcess = panels.filter((panel) => {
      if (!panel.element) return false;
      return likelyHasDialog(panel.element);
    });

    console.log(`[Bubbdub] Processing ${panelsToProcess.length} panels with dialog`);

    // Clear any previous extractions
    this.parser.clearExtractions();

    // Extract dialog from all panels in parallel
    console.log('[Bubbdub] Extracting dialog from panels...');
    await processPanelsParallel(
      panelsToProcess,
      (panel) => this.processPanel(panel, true), // storeOnly = true
      {
        concurrency: 5,
        onProgress: (done, total) => {
          console.log(`[Bubbdub] Processed ${done}/${total} panels`);
        },
      }
    );

    // Build playback queue
    console.log('[Bubbdub] Building playback queue...');
    await this.buildPlaybackQueue(panelsToProcess);

    // Small delay to ensure queue is fully populated
    await new Promise<void>((resolve) => setTimeout(resolve, 50));

    // Show playback controls and start playing
    this.ui.show();
    this.isInitialized = true;

    // Start playback
    this.playbackController.play();

    // Trigger scroll for initial panel
    const initialPanel = this.playbackController.getCurrentPanel();
    if (initialPanel && this.autoScrollEnabled) {
      const duration = this.playbackController.getCurrentPanelDuration();
      this.currentScrollController = scrollPanelOverDuration(
        initialPanel,
        duration,
        this.autoScrollEnabled
      );
    }

    // Observe for dynamic changes (if chapter has infinite scroll)
    this.observerControls = observePanels(
      CONTAINER_SELECTOR,
      (newPanels) => this.onPanelsChanged(newPanels),
      this.detector
    );
  }

  /**
   * Create a voice assignment for a speaker
   */
  private createVoiceAssignment(speaker: string): VoiceAssignment {
    return {
      characterName: speaker,
      voice: this.selectedVoice!,
      rate: 1.0,
      pitch: 1.0,
      volume: 1.0,
    };
  }

  /**
   * Build playback queue from stored extractions
   */
  private async buildPlaybackQueue(panels: PanelInfo[]): Promise<void> {
    const extractions = this.parser.getPanelExtractions();

    for (const panel of panels) {
      const extraction = extractions.get(panel.index);
      if (!extraction || !this.parser.hasDialog(extraction)) {
        continue;
      }

      const processedDialogs: ProcessedDialog[] = extraction.dialogLines.map(
        (line, index) => {
          const voice = this.createVoiceAssignment(line.speaker || 'Unknown');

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

      if (processedDialogs.length > 0) {
        this.playbackController.addToQueue(panel, processedDialogs);
      }
    }
  }

  private async onPanelsChanged(panels: PanelInfo[]): Promise<void> {
    // Use URL (without query params) to deduplicate, not panel ID (which includes counter)
    const toProcess = panels.filter((panel) => {
      const urlWithoutQuery = panel.src.split('?')[0];
      if (this.processedPanelUrls.has(urlWithoutQuery)) return false;
      if (!panel.element) return false;
      // Verify element is still in the DOM (not stale reference)
      if (!document.contains(panel.element)) return false;
      return likelyHasDialog(panel.element);
    });

    if (toProcess.length === 0) return;

    for (const panel of toProcess) {
      await this.processPanel(panel);
    }
  }

  /**
   * Process a single panel
   * @param panel Panel to process
   * @param storeOnly If true, only store extraction (don't add to queue)
   */
  private async processPanel(panel: PanelInfo, storeOnly = false): Promise<void> {
    try {
      // Track by URL (without query params) to prevent duplicate processing
      const urlWithoutQuery = panel.src.split('?')[0];
      this.processedPanelUrls.add(urlWithoutQuery);

      console.log(`[Bubbdub] Extracting dialog from: ${panel.src.substring(0, 80)}...`);
      const response = await requestDialogExtractionByUrl(panel.id, panel.src);

      if (response.type === 'ERROR') {
        console.error('[Bubbdub] Extraction error:', response.payload.message);
        return;
      }

      if (response.type === 'EXTRACT_DIALOG_RESULT') {
        const { extraction } = response.payload;

        const processed = this.parser.processPanel(panel, extraction);
        if (!processed) return;

        // Store extraction
        this.parser.storeExtraction(panel.index, processed);

        if (!this.parser.hasDialog(processed)) {
          return;
        }

        // If storeOnly, don't add to queue yet
        if (storeOnly) {
          return;
        }

        const processedDialogs: ProcessedDialog[] = processed.dialogLines.map(
          (line, index) => {
            const voice = this.createVoiceAssignment(line.speaker || 'Unknown');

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
    this.currentScrollController?.cancel();
    this.playbackController.stop();
  }

  next(): void {
    this.playbackController.next();
  }

  previous(): void {
    this.playbackController.previous();
  }

  destroy(): void {
    this.messageCleanup?.();
    this.observerControls?.cleanup();
    this.currentScrollController?.cancel();
    this.ui.destroy();
    this.ttsEngine.stop();
    this.playbackController.clearQueue();
  }
}

// Prevent multiple initializations (CRXJS HMR can cause this in dev mode)
const INIT_FLAG = '__BUBBDUB_MANGADEX_INITIALIZED__';

if ((window as unknown as Record<string, boolean>)[INIT_FLAG]) {
  console.log('[Bubbdub] MangaDex content script already initialized, skipping');
} else {
  (window as unknown as Record<string, boolean>)[INIT_FLAG] = true;

  const content = new MangaDexContent();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => content.initialize());
  } else {
    content.initialize();
  }

  window.addEventListener('unload', () => content.destroy());
}
