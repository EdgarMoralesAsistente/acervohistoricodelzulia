export type SyncEventSource = 'public' | 'admin';

export interface SyncChangeMessage {
  source: SyncEventSource;
  timestamp: number;
}

const CHANNEL_NAME = 'ahez-live-sync';
const STORAGE_KEY = 'ahez-live-sync-event';

export function notifySyncChange(source: SyncEventSource): void {
  const payload: SyncChangeMessage = {
    source,
    timestamp: Date.now(),
  };

  if (typeof window === 'undefined') return;

  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel restriction errors
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota/privacy mode errors
  }
}

export function subscribeSyncChange(
  listener: (message: SyncChangeMessage) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let channel: BroadcastChannel | null = null;

  try {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<SyncChangeMessage>) => {
        if (event.data && (event.data.source === 'public' || event.data.source === 'admin')) {
          listener(event.data);
        }
      };
    }
  } catch {
    channel = null;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as SyncChangeMessage;
      if (parsed && (parsed.source === 'public' || parsed.source === 'admin')) {
        listener(parsed);
      }
    } catch {
      // Ignore malformed storage payload
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close error
      }
    }
  };
}
