import React, { useState, useEffect } from 'react';
import type { PlaybackState } from '@bubbdub/shared';
import { storage } from '../lib/storage';
import { sendPlaybackCommand } from '../lib/messaging';

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: '320px',
    padding: '16px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    backgroundColor: '#1a1a2e',
    color: '#eee',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '16px',
  },
  logo: {
    fontSize: '24px',
  },
  title: {
    fontSize: '18px',
    fontWeight: 'bold',
    margin: 0,
  },
  subtitle: {
    fontSize: '12px',
    color: '#888',
    margin: 0,
  },
  section: {
    marginBottom: '16px',
  },
  sectionTitle: {
    fontSize: '12px',
    color: '#888',
    textTransform: 'uppercase' as const,
    marginBottom: '8px',
  },
  controls: {
    display: 'flex',
    justifyContent: 'center',
    gap: '8px',
  },
  button: {
    background: '#2d2d44',
    border: 'none',
    color: '#fff',
    width: '48px',
    height: '48px',
    borderRadius: '12px',
    cursor: 'pointer',
    fontSize: '20px',
    transition: 'background 0.2s',
  },
  buttonHover: {
    background: '#3d3d5c',
  },
  status: {
    textAlign: 'center' as const,
    padding: '12px',
    backgroundColor: '#2d2d44',
    borderRadius: '8px',
  },
  statusIndicator: {
    display: 'inline-block',
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    marginRight: '8px',
  },
  statusText: {
    fontSize: '14px',
  },
  speakerInfo: {
    marginTop: '8px',
    fontSize: '12px',
    color: '#888',
  },
  speakerName: {
    color: '#7c3aed',
    fontWeight: 'bold',
  },
  warning: {
    padding: '12px',
    backgroundColor: '#44392d',
    borderRadius: '8px',
    fontSize: '13px',
    lineHeight: '1.4',
  },
  link: {
    color: '#7c3aed',
    cursor: 'pointer',
    textDecoration: 'underline',
  },
  footer: {
    borderTop: '1px solid #2d2d44',
    paddingTop: '12px',
    marginTop: '16px',
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '12px',
  },
};

export function App() {
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [currentSpeaker, setCurrentSpeaker] = useState<string | null>(null);
  const [hoveredButton, setHoveredButton] = useState<string | null>(null);

  useEffect(() => {
    // Check if API key is configured
    storage.hasApiKey().then(setHasApiKey);

    // Listen for playback state updates
    const listener = (message: unknown) => {
      const msg = message as { type: string; payload?: { state?: PlaybackState; currentSpeaker?: string } };
      if (msg.type === 'PLAYBACK_STATE' && msg.payload) {
        setPlaybackState(msg.payload.state || 'idle');
        setCurrentSpeaker(msg.payload.currentSpeaker || null);
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const openOptions = () => {
    chrome.runtime.openOptionsPage();
  };

  const handleControl = (command: 'play' | 'pause' | 'stop' | 'next' | 'previous') => {
    sendPlaybackCommand(command);

    // Optimistically update state
    if (command === 'play') setPlaybackState('playing');
    if (command === 'pause') setPlaybackState('paused');
    if (command === 'stop') setPlaybackState('idle');
  };

  const getStatusColor = () => {
    switch (playbackState) {
      case 'playing':
        return '#22c55e';
      case 'paused':
        return '#eab308';
      case 'loading':
        return '#3b82f6';
      case 'error':
        return '#ef4444';
      default:
        return '#666';
    }
  };

  const getStatusText = () => {
    switch (playbackState) {
      case 'playing':
        return 'Playing';
      case 'paused':
        return 'Paused';
      case 'loading':
        return 'Loading...';
      case 'error':
        return 'Error';
      default:
        return 'Ready';
    }
  };

  const buttonStyle = (id: string) => ({
    ...styles.button,
    ...(hoveredButton === id ? styles.buttonHover : {}),
  });

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span style={styles.logo}>🎙️</span>
        <div>
          <h1 style={styles.title}>Bubbdub</h1>
          <p style={styles.subtitle}>Manga/Manhwa Auto-Dubbing</p>
        </div>
      </div>

      {hasApiKey === false && (
        <div style={styles.warning}>
          ⚠️ API key not configured.{' '}
          <span style={styles.link} onClick={openOptions}>
            Open settings
          </span>{' '}
          to add your OpenRouter API key.
        </div>
      )}

      {hasApiKey && (
        <>
          <div style={styles.section}>
            <div style={styles.sectionTitle}>Playback</div>
            <div style={styles.controls}>
              <button
                style={buttonStyle('prev')}
                onClick={() => handleControl('previous')}
                onMouseEnter={() => setHoveredButton('prev')}
                onMouseLeave={() => setHoveredButton(null)}
                title="Previous"
              >
                ⏮
              </button>
              <button
                style={buttonStyle('play')}
                onClick={() =>
                  handleControl(playbackState === 'playing' ? 'pause' : 'play')
                }
                onMouseEnter={() => setHoveredButton('play')}
                onMouseLeave={() => setHoveredButton(null)}
                title={playbackState === 'playing' ? 'Pause' : 'Play'}
              >
                {playbackState === 'playing' ? '⏸' : '▶'}
              </button>
              <button
                style={buttonStyle('next')}
                onClick={() => handleControl('next')}
                onMouseEnter={() => setHoveredButton('next')}
                onMouseLeave={() => setHoveredButton(null)}
                title="Next"
              >
                ⏭
              </button>
              <button
                style={buttonStyle('stop')}
                onClick={() => handleControl('stop')}
                onMouseEnter={() => setHoveredButton('stop')}
                onMouseLeave={() => setHoveredButton(null)}
                title="Stop"
              >
                ⏹
              </button>
            </div>
          </div>

          <div style={styles.section}>
            <div style={styles.sectionTitle}>Status</div>
            <div style={styles.status}>
              <span
                style={{
                  ...styles.statusIndicator,
                  backgroundColor: getStatusColor(),
                }}
              />
              <span style={styles.statusText}>{getStatusText()}</span>
              {currentSpeaker && (
                <div style={styles.speakerInfo}>
                  Speaking: <span style={styles.speakerName}>{currentSpeaker}</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div style={styles.footer}>
        <span style={styles.link} onClick={openOptions}>
          ⚙️ Settings
        </span>
        <span style={{ color: '#666' }}>v1.0.0</span>
      </div>
    </div>
  );
}
