import crypto from 'node:crypto';

export interface SessionState {
  id: string;
  userId: string;
  cacheKey: string;
  platform: 'webtoon' | 'tapas' | 'mangadex';
  series: string;
  chapter: string;
  panelCount: number;
  uploadedPanels: Set<number>;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
  createdAt: Date;
  expiresAt: Date;
}

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

class SessionStore {
  private sessions = new Map<string, SessionState>();
  private timeouts = new Map<string, NodeJS.Timeout>();

  create(params: Omit<SessionState, 'id' | 'uploadedPanels' | 'status' | 'createdAt' | 'expiresAt'>): SessionState {
    const id = crypto.randomUUID();
    const now = new Date();

    const session: SessionState = {
      ...params,
      id,
      uploadedPanels: new Set(),
      status: 'pending',
      createdAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TIMEOUT_MS),
    };

    this.sessions.set(id, session);

    // Auto-expire after timeout
    const timeout = setTimeout(() => {
      this.delete(id);
      console.log(`Session ${id} expired`);
    }, SESSION_TIMEOUT_MS);

    this.timeouts.set(id, timeout);

    return session;
  }

  get(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  markPanelUploaded(sessionId: string, panelIndex: number): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.uploadedPanels.add(panelIndex);
    return true;
  }

  updateStatus(sessionId: string, status: SessionState['status'], error?: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.status = status;
    if (error) session.error = error;
    return true;
  }

  isComplete(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return session ? session.uploadedPanels.size === session.panelCount : false;
  }

  delete(sessionId: string): void {
    this.sessions.delete(sessionId);
    const timeout = this.timeouts.get(sessionId);
    if (timeout) {
      clearTimeout(timeout);
      this.timeouts.delete(sessionId);
    }
  }

  // For testing/debugging
  getSessionCount(): number {
    return this.sessions.size;
  }
}

// Singleton instance
export const sessionStore = new SessionStore();
export { SessionStore };
