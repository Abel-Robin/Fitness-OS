import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Profile, UserSettings } from '@/lib/types';
import { getSessionUser, signOut as doSignOut } from '@/lib/auth';
import { ensureExerciseLibrary } from '@/lib/data/exercises';
import { settingsFor } from '@/lib/data/settings';
import { getVersion, subscribe } from '@/lib/store';
import { cloud } from '@/lib/backend';
import { uid } from '@/lib/utils';

interface Toast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  user: Profile | null;
  settings: UserSettings;
  loading: boolean;
  signOut: () => void;
  refreshUser: () => Promise<void>;
  toasts: Toast[];
  toast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const FALLBACK_SETTINGS: UserSettings = {
  userId: '',
  unit: 'kg',
  theme: 'dark',
  defaultRestSec: 90,
  autoRestTimer: true,
  showRpe: false,
  rpeEnabled: false,
  weekStart: 'monday',
  timeFormat: '24',
  dateFormat: 'iso',
  equipmentProfileId: 'eqp_commercial',
  cues: { sound: true, haptics: true },
  digest: { enabled: false, muted: [] },
  wakeLock: false,
  restNotification: false,
  notifications: {
    workoutReminders: true,
    prAlerts: true,
    friendActivity: true,
    likesAndComments: true,
  },
  privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
  updatedAt: new Date().toISOString(),
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setVersion] = useState(getVersion());
  const [toasts, setToasts] = useState<Toast[]>([]);

  const refreshUser = useCallback(async () => {
    const profile = await getSessionUser();
    setUser(profile);
  }, []);

  useEffect(() => {
    let alive = true;
    ensureExerciseLibrary();
    refreshUser().finally(() => {
      if (alive) setLoading(false);
    });
    void cloud.boot();
    const unsubscribe = subscribe(() => {
      setVersion(getVersion());
      const current = user;
      if (current) {
        // Keep the in-memory profile in sync with writes.
        import('@/lib/store').then(({ db }) => {
          const fresh = db().profiles.find((p) => p.id === current.id) ?? null;
          setUser(fresh);
        });
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshUser]);

  const toast = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const signOut = useCallback(() => {
    doSignOut();
    setUser(null);
  }, []);

  const settings = useMemo(
    () => (user ? settingsFor(user.id) : FALLBACK_SETTINGS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, getVersion()],
  );

  const value: AppContextValue = {
    user,
    settings,
    loading,
    signOut,
    refreshUser,
    toasts,
    toast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function useCurrentUser(): Profile {
  const { user } = useApp();
  if (!user) throw new Error('No authenticated user');
  return user;
}
