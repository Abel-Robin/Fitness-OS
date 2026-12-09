/**
 * Screen wake lock and rest-timer notifications, with every platform API
 * injected so the controller is testable and degrades silently when unsupported.
 */

export interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}

export interface WakeLockNavigatorLike {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
}

export interface WakeLockController {
  readonly supported: boolean;
  readonly held: boolean;
  start(): Promise<boolean>;
  stop(): Promise<void>;
  onVisibilityChange(hidden: boolean): Promise<void>;
}

export function createWakeLockController(nav: WakeLockNavigatorLike): WakeLockController {
  let sentinel: WakeLockSentinelLike | null = null;
  let wantLock = false;

  async function acquire(): Promise<boolean> {
    if (!nav.wakeLock) return false;
    try {
      sentinel = await nav.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
      });
      return true;
    } catch {
      sentinel = null;
      return false;
    }
  }

  async function release(): Promise<void> {
    const current = sentinel;
    sentinel = null;
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        /* the platform may already have released it */
      }
    }
  }

  return {
    get supported() {
      return Boolean(nav.wakeLock);
    },
    get held() {
      return Boolean(sentinel && !sentinel.released);
    },
    async start() {
      wantLock = true;
      return acquire();
    },
    async stop() {
      wantLock = false;
      await release();
    },
    async onVisibilityChange(hidden) {
      if (hidden) {
        // The platform may release a hidden tab at any time; release explicitly
        // and re-acquire when the tab is visible again.
        await release();
        return;
      }
      if (wantLock && !sentinel) await acquire();
    },
  };
}

export interface NotificationCtorLike {
  new (title: string, options?: { body?: string; tag?: string }): unknown;
  permission: 'default' | 'granted' | 'denied';
  requestPermission?: () => Promise<'default' | 'granted' | 'denied'>;
}

export interface RestNotifier {
  readonly supported: boolean;
  requestPermission(): Promise<'default' | 'granted' | 'denied'>;
  notifyOnce(key: string, title: string, body: string, hidden: boolean): boolean;
  firedKeys(): string[];
}

/** Permission is only ever requested from an explicit call in a user gesture. */
export function createRestNotifier(ctor: NotificationCtorLike | undefined): RestNotifier {
  const fired = new Set<string>();
  return {
    get supported() {
      return Boolean(ctor);
    },
    async requestPermission() {
      if (!ctor) return 'denied';
      if (ctor.permission === 'granted') return 'granted';
      if (!ctor.requestPermission) return ctor.permission;
      return ctor.requestPermission();
    },
    notifyOnce(key, title, body, hidden) {
      if (!ctor || ctor.permission !== 'granted') return false;
      if (!hidden) return false;
      if (fired.has(key)) return false;
      fired.add(key);
      try {
        new ctor(title, { body, tag: key });
        return true;
      } catch {
        fired.delete(key);
        return false;
      }
    },
    firedKeys() {
      return [...fired];
    },
  };
}
