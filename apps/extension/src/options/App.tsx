import React, { useState, useEffect } from 'react';
import { storage, DEFAULT_MODEL, type PlaybackSettings } from '../lib/storage';

const AVAILABLE_MODELS = [
  { id: 'mistralai/ministral-14b-2512', name: 'Ministral 14B (Fast, Recommended)' },
  { id: 'google/gemini-2.0-flash-001', name: 'Gemini 2.0 Flash (Vision)' },
  { id: 'google/gemini-2.0-flash-lite-001', name: 'Gemini 2.0 Flash Lite (Fastest)' },
  { id: 'google/gemini-1.5-pro', name: 'Gemini 1.5 Pro (Quality)' },
  { id: 'anthropic/claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku (Vision)' },
  { id: 'anthropic/claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet (Best)' },
  { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini (Vision)' },
  { id: 'openai/gpt-4o', name: 'GPT-4o (Best Quality)' },
];

const styles: Record<string, React.CSSProperties> = {
  body: {
    margin: 0,
    padding: 0,
    backgroundColor: '#0f0f1a',
    minHeight: '100vh',
  },
  container: {
    maxWidth: '600px',
    margin: '0 auto',
    padding: '32px 24px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    color: '#eee',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '32px',
  },
  logo: {
    fontSize: '36px',
  },
  title: {
    fontSize: '28px',
    fontWeight: 'bold',
    margin: 0,
  },
  subtitle: {
    fontSize: '14px',
    color: '#888',
    margin: 0,
  },
  card: {
    backgroundColor: '#1a1a2e',
    borderRadius: '12px',
    padding: '20px',
    marginBottom: '20px',
  },
  cardTitle: {
    fontSize: '16px',
    fontWeight: 'bold',
    marginBottom: '16px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  field: {
    marginBottom: '16px',
  },
  label: {
    display: 'block',
    fontSize: '13px',
    color: '#888',
    marginBottom: '6px',
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    backgroundColor: '#2d2d44',
    border: '1px solid #3d3d5c',
    borderRadius: '8px',
    color: '#eee',
    fontSize: '14px',
    boxSizing: 'border-box' as const,
  },
  select: {
    width: '100%',
    padding: '10px 12px',
    backgroundColor: '#2d2d44',
    border: '1px solid #3d3d5c',
    borderRadius: '8px',
    color: '#eee',
    fontSize: '14px',
    cursor: 'pointer',
  },
  slider: {
    width: '100%',
    marginTop: '8px',
  },
  sliderValue: {
    float: 'right' as const,
    color: '#7c3aed',
    fontWeight: 'bold',
  },
  button: {
    padding: '10px 20px',
    backgroundColor: '#7c3aed',
    border: 'none',
    borderRadius: '8px',
    color: '#fff',
    fontSize: '14px',
    fontWeight: 'bold',
    cursor: 'pointer',
    transition: 'background 0.2s',
  },
  buttonSecondary: {
    padding: '10px 20px',
    backgroundColor: '#2d2d44',
    border: 'none',
    borderRadius: '8px',
    color: '#fff',
    fontSize: '14px',
    cursor: 'pointer',
    marginLeft: '8px',
  },
  success: {
    color: '#22c55e',
    fontSize: '13px',
    marginTop: '8px',
  },
  error: {
    color: '#ef4444',
    fontSize: '13px',
    marginTop: '8px',
  },
  hint: {
    fontSize: '12px',
    color: '#666',
    marginTop: '4px',
  },
  link: {
    color: '#7c3aed',
    textDecoration: 'none',
  },
  checkbox: {
    marginRight: '8px',
    accentColor: '#7c3aed',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
  },
};

interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export function App() {
  const [apiKey, setApiKey] = useState('');
  const [maskedKey, setMaskedKey] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [playback, setPlayback] = useState<PlaybackSettings>({
    autoPlay: false,
    volume: 1.0,
    rate: 1.0,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [availableVoices, setAvailableVoices] = useState<VoiceOption[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>('');

  useEffect(() => {
    // Apply body styles
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.backgroundColor = '#0f0f1a';
    document.body.style.minHeight = '100vh';

    // Load existing settings
    loadSettings();

    // Load available voices
    loadVoices();

    // Listen for voices to become available (Chrome loads them async)
    speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, []);

  const loadVoices = () => {
    const voices = speechSynthesis.getVoices();
    // Filter to English voices for simplicity, sorted by name
    const englishVoices = voices
      .filter((v) => v.lang.startsWith('en'))
      .map((v) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    setAvailableVoices(englishVoices);
  };

  const loadSettings = async () => {
    const [key, savedModel, savedPlayback, savedVoice] = await Promise.all([
      storage.getApiKey(),
      storage.getModel(),
      storage.getPlaybackSettings(),
      storage.getSelectedVoice(),
    ]);

    if (key) {
      setMaskedKey('•'.repeat(Math.min(key.length, 20)) + key.slice(-4));
    }
    setModel(savedModel);
    setPlayback(savedPlayback);
    if (savedVoice) {
      setSelectedVoice(savedVoice);
    }
  };

  const saveApiKey = async () => {
    if (!apiKey.trim()) {
      setMessage({ type: 'error', text: 'Please enter an API key' });
      return;
    }

    setSaving(true);
    try {
      await storage.setApiKey(apiKey.trim());
      setMaskedKey('•'.repeat(Math.min(apiKey.length, 20)) + apiKey.slice(-4));
      setApiKey('');
      setMessage({ type: 'success', text: 'API key saved!' });
    } catch {
      setMessage({ type: 'error', text: 'Failed to save API key' });
    }
    setSaving(false);
  };

  const clearApiKey = async () => {
    await storage.removeApiKey();
    setMaskedKey('');
    setMessage({ type: 'success', text: 'API key removed' });
  };

  const saveModel = async (newModel: string) => {
    setModel(newModel);
    await storage.setModel(newModel);
    setMessage({ type: 'success', text: 'Model updated!' });
  };

  const savePlayback = async (updates: Partial<PlaybackSettings>) => {
    const newPlayback = { ...playback, ...updates };
    setPlayback(newPlayback);
    await storage.setPlaybackSettings(newPlayback);
  };

  const saveVoice = async (voiceURI: string) => {
    setSelectedVoice(voiceURI);
    await storage.setSelectedVoice(voiceURI);
    setMessage({ type: 'success', text: 'Voice updated!' });
  };

  const testVoice = () => {
    // Stop any current speech
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance('Hello! This is a test of the selected voice.');
    utterance.rate = playback.rate;
    utterance.volume = playback.volume;

    // Find the selected voice
    if (selectedVoice) {
      const voices = speechSynthesis.getVoices();
      const voice = voices.find((v) => v.voiceURI === selectedVoice);
      if (voice) {
        utterance.voice = voice;
      }
    }

    speechSynthesis.speak(utterance);
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span style={styles.logo}>🎙️</span>
        <div>
          <h1 style={styles.title}>Bubbdub Settings</h1>
          <p style={styles.subtitle}>Configure your manga/manhwa auto-dubbing experience</p>
        </div>
      </div>

      {/* API Key Section */}
      <div style={styles.card}>
        <div style={styles.cardTitle}>
          🔑 API Key
        </div>
        <div style={styles.field}>
          <label style={styles.label}>OpenRouter API Key</label>
          {maskedKey ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="text"
                value={maskedKey}
                readOnly
                style={{ ...styles.input, flex: 1, backgroundColor: '#1f1f35' }}
              />
              <button style={styles.buttonSecondary} onClick={clearApiKey}>
                Remove
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-or-v1-..."
                style={{ ...styles.input, flex: 1 }}
              />
              <button
                style={styles.button}
                onClick={saveApiKey}
                disabled={saving}
              >
                {saving ? '...' : 'Save'}
              </button>
            </div>
          )}
          <p style={styles.hint}>
            Get your API key from{' '}
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noopener noreferrer"
              style={styles.link}
            >
              openrouter.ai/keys
            </a>
          </p>
        </div>
        {message && (
          <p style={message.type === 'success' ? styles.success : styles.error}>
            {message.text}
          </p>
        )}
      </div>

      {/* Model Selection */}
      <div style={styles.card}>
        <div style={styles.cardTitle}>
          🤖 AI Model
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Vision Model for Dialog Extraction</label>
          <select
            value={model}
            onChange={(e) => saveModel(e.target.value)}
            style={styles.select}
          >
            {AVAILABLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <p style={styles.hint}>
            Smaller models are faster and cheaper. Larger models may extract dialog more accurately.
          </p>
        </div>
      </div>

      {/* Playback Settings */}
      <div style={styles.card}>
        <div style={styles.cardTitle}>
          🔊 Playback
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Voice</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <select
              value={selectedVoice}
              onChange={(e) => saveVoice(e.target.value)}
              style={{ ...styles.select, flex: 1 }}
            >
              <option value="">Browser Default</option>
              {availableVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
            <button style={styles.buttonSecondary} onClick={testVoice}>
              Test
            </button>
          </div>
          <p style={styles.hint}>
            Select a voice for dialog playback. All dialog will use this voice.
          </p>
        </div>

        <div style={styles.field}>
          <label style={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={playback.autoPlay}
              onChange={(e) => savePlayback({ autoPlay: e.target.checked })}
              style={styles.checkbox}
            />
            Auto-play when panels are detected
          </label>
        </div>

        <div style={styles.field}>
          <label style={styles.label}>
            Volume
            <span style={styles.sliderValue}>{Math.round(playback.volume * 100)}%</span>
          </label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={playback.volume}
            onChange={(e) => savePlayback({ volume: parseFloat(e.target.value) })}
            style={styles.slider}
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>
            Speech Rate
            <span style={styles.sliderValue}>{playback.rate}x</span>
          </label>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={playback.rate}
            onChange={(e) => savePlayback({ rate: parseFloat(e.target.value) })}
            style={styles.slider}
          />
        </div>
      </div>

      {/* Supported Sites */}
      <div style={styles.card}>
        <div style={styles.cardTitle}>
          📚 Supported Sites
        </div>
        <ul style={{ margin: 0, paddingLeft: '20px', color: '#888' }}>
          <li>Webtoons (webtoons.com)</li>
          <li>Tapas (tapas.io)</li>
          <li>MangaDex (mangadex.org)</li>
        </ul>
        <p style={{ ...styles.hint, marginTop: '12px' }}>
          Navigate to any supported site and open a chapter to start dubbing!
        </p>
      </div>
    </div>
  );
}
