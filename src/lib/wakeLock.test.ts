import { describe, expect, it, vi } from 'vitest';
import { createRestNotifier, createWakeLockController } from './wakeLock';

function fakeNav() {
  let releases = 0;
  let requests = 0;
  let listener: (() => void) | null = null;
  const nav = {
    wakeLock: {
      request: vi.fn(async () => {
        requests++;
        const sentinel = {
          released: false,
          listeners: [] as (() => void)[],
          addEventListener: (_type: string, fn: () => void) => {
            listener = fn;
            sentinel.listeners.push(fn);
          },
          release: async () => {
            releases++;
            sentinel.released = true;
            listener?.();
          },
        };
        return sentinel;
      }),
    },
  };
  return {
    nav,
    counts: () => ({ requests, releases }),
  };
}

describe('wake lock controller', () => {
  it('acquires, re-acquires on visibility change and releases on stop', async () => {
    const fake = fakeNav();
    const controller = createWakeLockController(fake.nav);
    expect(controller.supported).toBe(true);
    expect(controller.held).toBe(false);

    await controller.start();
    expect(controller.held).toBe(true);
    expect(fake.counts().requests).toBe(1);

    // Hidden tabs release on the platform side; becoming visible again reacquires.
    await controller.onVisibilityChange(true);
    await controller.onVisibilityChange(false);
    expect(fake.counts().requests).toBe(2);

    await controller.stop();
    expect(controller.held).toBe(false);
    expect(fake.counts().releases).toBe(2);
  });

  it('degrades silently when unsupported', async () => {
    const controller = createWakeLockController({});
    expect(controller.supported).toBe(false);
    expect(await controller.start()).toBe(false);
    await controller.stop();
    expect(controller.held).toBe(false);
  });

  it('keeps the lock released after stop even if the tab becomes visible', async () => {
    const fake = fakeNav();
    const controller = createWakeLockController(fake.nav);
    await controller.start();
    await controller.stop();
    await controller.onVisibilityChange(false);
    expect(controller.held).toBe(false);
    expect(fake.counts().requests).toBe(1);
  });
});

describe('rest notifier', () => {
  function fakeNotification(permission: 'default' | 'granted' | 'denied') {
    const calls: string[] = [];
    class Fake {
      static permission = permission;
      static requestPermission = vi.fn(async () => 'granted' as const);
      constructor(title: string) {
        calls.push(title);
      }
    }
    return { Fake: Fake as unknown as typeof globalThis.Notification, calls };
  }

  it('fires once per timer completion only while hidden', () => {
    const { Fake, calls } = fakeNotification('granted');
    const notifier = createRestNotifier(Fake);
    expect(notifier.notifyOnce('timer:1', 'Rest complete', 'Go', false)).toBe(false);
    expect(notifier.notifyOnce('timer:1', 'Rest complete', 'Go', true)).toBe(true);
    expect(notifier.notifyOnce('timer:1', 'Rest complete', 'Go', true)).toBe(false);
    expect(calls).toEqual(['Rest complete']);
    expect(notifier.firedKeys()).toEqual(['timer:1']);
  });

  it('never requests permission implicitly and does nothing when denied', () => {
    const { Fake, calls } = fakeNotification('denied');
    const notifier = createRestNotifier(Fake);
    expect(notifier.notifyOnce('timer:2', 'Rest complete', 'Go', true)).toBe(false);
    expect(calls).toEqual([]);
    expect(notifier.supported).toBe(true);
    expect(createRestNotifier(undefined).supported).toBe(false);
  });

  it('requests permission only when the caller asks from a gesture', async () => {
    const { Fake } = fakeNotification('default');
    const notifier = createRestNotifier(Fake);
    expect(await notifier.requestPermission()).toBe('granted');
    expect(
      (Fake as unknown as { requestPermission: () => void }).requestPermission,
    ).toHaveBeenCalledTimes(1);
  });
});
