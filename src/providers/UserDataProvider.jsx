import { cacheAccountState, mergeWorkspace, placeTasksOnce, readAccountCache, sameData, syncAccountState } from '../lib/accountSync';
import { browserLocalStorage as localStorage } from '../lib/browserStorage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CITY } from '../features/location/cities';
import { supabase } from '../lib/supabase';
import { readJson, removeKey, scopedKey, storageKeys, writeJson } from '../lib/storage';
import { getLocalDateKey } from '../lib/date';
import { normalizeTasks, normalizeArchivedTasks, normalizeHistory, publicSettings } from '../lib/userState';
import { useAuth } from './AuthProvider.jsx';

const UserDataContext = createContext(null);

const DEFAULT_SPOTIFY_PLAYLIST = 'spotify:playlist:0vvXsWCC9xrXsKd4JyS05a';

const getDefaultSettings = ({ userId }) => {
  const savedSpotifyClientId =
    localStorage.getItem(storageKeys.spotifyClientId) ||
    import.meta.env.VITE_SPOTIFY_CLIENT_ID ||
    'c017309c2bfc4c9f9c6794e18c79f250';

  const tokenKey = scopedKey(userId, storageKeys.spotifyToken);
  const refreshTokenKey = scopedKey(userId, storageKeys.spotifyRefreshToken);
  const expiresAtKey = scopedKey(userId, storageKeys.spotifyExpiresAt);
  const playlistKey = scopedKey(userId, storageKeys.spotifySelectedPlaylistUri);

  const savedSpotifyToken = localStorage.getItem(tokenKey);
  const savedSpotifyRefreshToken = localStorage.getItem(refreshTokenKey);
  const savedSpotifyExpiresAt = localStorage.getItem(expiresAtKey);
  const savedSpotifySelectedPlaylistUri =
    localStorage.getItem(playlistKey) || DEFAULT_SPOTIFY_PLAYLIST;

  return {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sound: 'beep',
    alarmVolume: 70,
    alarmRepeat: 3,
    tickingSound: 'none',
    tickingVolume: 50,
    autoStartBreaks: false,
    autoStartPomodoros: false,
    musicProvider: 'lofi',
    dailyGoal: 120, // 2 hours in minutes
    weeklyGoal: 600,
    activeTaskId: null,
    shortcutsEnabled: true,
    shortcutToggle: 'Space',
    shortcutReset: 'r',
    shortcutMute: 'm',
    vibrationEnabled: true,
    customPresets: [],
    atmosphereCollections: [],
    routines: [],

    // Spotify preferences + local-only secrets
    spotifyClientId: savedSpotifyClientId,
    spotifySelectedPlaylistUri: savedSpotifySelectedPlaylistUri,
    spotifyToken: savedSpotifyToken || null,
    spotifyRefreshToken: savedSpotifyRefreshToken || null,
    spotifyTokenExpiresAt: savedSpotifyExpiresAt ? Number(savedSpotifyExpiresAt) : null,
  };
};

const sanitizeSettingsForDb = (settings, { customLocations, favoriteCities } = {}) => {
  const {
    spotifyToken: _spotifyToken,
    spotifyRefreshToken: _spotifyRefreshToken,
    spotifyTokenExpiresAt: _spotifyTokenExpiresAt,
    _customLocations: _storedCustomLocations,
    _favoriteCities: _storedFavoriteCities,
    ...rest
  } = settings || {};

  // Keep UI-only location data in settings JSONB so a fresh deployment does
  // not depend on optional database columns being present.
  if (customLocations && typeof customLocations === 'object' && Object.keys(customLocations).length > 0) {
    rest._customLocations = customLocations;
  }
  if (Array.isArray(favoriteCities) && favoriteCities.length > 0) {
    rest._favoriteCities = favoriteCities;
  }

  return rest;
};

const mergeSettings = ({ defaults, persisted }) => {
  if (!persisted || typeof persisted !== 'object') return defaults;
  return {
    ...defaults,
    ...publicSettings(persisted),

    // Ensure spotify secrets always come from localStorage-scoped defaults.
    spotifyToken: defaults.spotifyToken,
    spotifyRefreshToken: defaults.spotifyRefreshToken,
    spotifyTokenExpiresAt: defaults.spotifyTokenExpiresAt,
  };
};

const isEffectivelyEmpty = (value, type) => {
  if (type === 'array') return !Array.isArray(value) || value.length === 0;
  if (type === 'object') return !value || typeof value !== 'object' || Object.keys(value).length === 0;
  return value == null;
};

// Turns a database row into the exact shape the app holds in memory. The same value is the
// base of the three-way merge, so defaults and cleanups never look like local edits.
const normalizeRow = (userId, row) => {
  const { _customLocations, _favoriteCities, ...persisted } = row.settings || {};
  const settings = mergeSettings({ defaults: getDefaultSettings({ userId }), persisted });
  return placeTasksOnce({
    ...row,
    user_id: userId,
    city: row.city || DEFAULT_CITY,
    tasks: normalizeTasks(row.tasks),
    archived_tasks: normalizeArchivedTasks(row.archived_tasks),
    pomodoro_history: normalizeHistory(row.pomodoro_history),
    settings: sanitizeSettingsForDb(settings, { customLocations: _customLocations, favoriteCities: _favoriteCities }),
  });
};

const fetchOrCreateRow = async (userId) => {
  const { data, error } = await supabase
    .from('user_state')
    .select('user_id, city, tasks, archived_tasks, pomodoro_history, settings, updated_at')
    .eq('user_id', userId)
    .abortSignal(AbortSignal.timeout(10_000))
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  const insert = await supabase.from('user_state').insert({
    user_id: userId, city: DEFAULT_CITY, tasks: [], archived_tasks: [], pomodoro_history: {}, settings: {},
  }).select().single();
  if (insert.error) throw insert.error;
  return insert.data;
};

export const UserDataProvider = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState('local');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const [tasks, setTasks] = useState([]);
  const [archivedTasks, setArchivedTasks] = useState([]);
  const [pomodoroHistory, setPomodoroHistory] = useState({});
  const [favoriteCities, setFavoriteCities] = useState([]);
  const [customLocations, setCustomLocations] = useState({});
  const [city, setCity] = useState(DEFAULT_CITY);
  const [settings, setSettings] = useState(() => mergeSettings({ defaults: getDefaultSettings({ userId: null }), persisted: readJson(storageKeys.settings, {}) }));

  const debounceRef = useRef(null);
  const accountBaseRef = useRef(null);
  const [syncRetry, setSyncRetry] = useState(0);
  useEffect(() => {
    const retry = () => setSyncRetry(n => n + 1);
    window.addEventListener('online', retry);
    const timer = window.setInterval(retry, 15000);
    return () => { window.removeEventListener('online', retry); window.clearInterval(timer); };
  }, []);
  const lastLoadedUserIdRef = useRef(null);

  const applyRow = useCallback((row) => {
    const { _customLocations, _favoriteCities, ...persisted } = row.settings;
    accountBaseRef.current = row;
    lastLoadedUserIdRef.current = row.user_id;
    setTasks(row.tasks);
    setArchivedTasks(row.archived_tasks);
    setPomodoroHistory(row.pomodoro_history);
    setCity(row.city);
    setFavoriteCities(_favoriteCities || []);
    setCustomLocations(_customLocations || {});
    setSettings(mergeSettings({ defaults: getDefaultSettings({ userId: row.user_id }), persisted }));
    setLastSyncedAt(row.updated_at || null);
  }, []);

  useEffect(() => {
    const updateStorageStatus = event => {
      if (!userId && event.detail?.kind === 'local') setSyncStatus(event.detail.persistent ? 'local' : 'temporary');
    };
    window.addEventListener('browser-storage-state', updateStorageStatus);
    return () => window.removeEventListener('browser-storage-state', updateStorageStatus);
  }, [userId]);

  // Load user state from DB (or guest state from localStorage).
  useEffect(() => {
    let cancelled = false;

    const loadGuest = () => {
      lastLoadedUserIdRef.current = null;
      setSyncStatus(localStorage.persistent ? 'local' : 'temporary');
      setLastSyncedAt(null);
      setTasks(normalizeTasks(readJson(storageKeys.tasks, [])));
      setArchivedTasks(normalizeArchivedTasks(readJson(storageKeys.archivedTasks, [])));
      setPomodoroHistory(normalizeHistory(readJson(storageKeys.history, {})));
      const favorites = readJson(storageKeys.favoriteCities, []);
      setFavoriteCities(Array.isArray(favorites) ? favorites.filter(id => typeof id === 'string') : []);
      const locations = readJson(storageKeys.customLocations, {});
      setCustomLocations(locations && typeof locations === 'object' && !Array.isArray(locations) ? Object.fromEntries(Object.entries(locations).filter(([, location]) => location && typeof location.id === 'string' && typeof location.name === 'string')) : {});
      setCity(localStorage.getItem(storageKeys.city) || DEFAULT_CITY);
      setSettings(mergeSettings({ defaults: getDefaultSettings({ userId: null }), persisted: readJson(storageKeys.settings, {}) }));
    };

    const run = async () => {
      setLoading(true);
      try {
        if (!userId) {
          loadGuest();
          return;
        }

        const cached = readAccountCache(userId);
        let base;
        try {
          base = normalizeRow(userId, await fetchOrCreateRow(userId));
        } catch (error) {
          console.warn('Account unavailable; working from this device', error);
          // `unconfirmed` makes the sync effect fetch the real row before it saves anything.
          // Without a cache the base is empty, so offline work merges in as additions.
          base = { ...normalizeRow(userId, cached?.row || {}), unconfirmed: true };
        }
        if (cancelled) return;
        let row = cached?.pending ? normalizeRow(userId, mergeWorkspace(cached.row, cached.pending, base)) : base;

        // One-time migration of guest data into an empty account.
        const guest = {
          tasks: normalizeTasks(readJson(storageKeys.tasks, [])),
          archived_tasks: normalizeArchivedTasks(readJson(storageKeys.archivedTasks, [])),
          pomodoro_history: normalizeHistory(readJson(storageKeys.history, {})),
        };
        const guestFavorites = readJson(storageKeys.favoriteCities, []);
        const shouldMigrate =
          !base.unconfirmed &&
          isEffectivelyEmpty(row.tasks, 'array') &&
          isEffectivelyEmpty(row.archived_tasks, 'array') &&
          isEffectivelyEmpty(row.pomodoro_history, 'object') &&
          isEffectivelyEmpty(row.settings._favoriteCities, 'array') &&
          (!isEffectivelyEmpty(guest.tasks, 'array') ||
            !isEffectivelyEmpty(guest.archived_tasks, 'array') ||
            !isEffectivelyEmpty(guest.pomodoro_history, 'object') ||
            !isEffectivelyEmpty(guestFavorites, 'array'));

        if (shouldMigrate) {
          row = normalizeRow(userId, { ...row, ...guest, settings: { ...row.settings, _favoriteCities: guestFavorites } });
          // Queue the migrated data before clearing the guest keys, so a failed save cannot lose it.
          cacheAccountState(userId, base, row);
          removeKey(storageKeys.tasks);
          removeKey(storageKeys.archivedTasks);
          removeKey(storageKeys.history);
          removeKey(storageKeys.favoriteCities);
        }

        applyRow(row);
        accountBaseRef.current = base;
        setSyncStatus(base.unconfirmed ? 'offline' : 'synced');
      } catch (err) {
        console.warn('Failed to load user state', err);
        if (!cancelled) {
          setSyncStatus('error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [userId, applyRow]);

  // Persist guest data to localStorage (no DB).
  // Each of these must wait for the initial load, exactly like the city and DB
  // effects below: on mount the state is still empty, so an unguarded write
  // overwrites the stored data before loadGuest() has read it back.
  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.tasks, tasks);
  }, [userId, loading, tasks]);

  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.archivedTasks, archivedTasks);
  }, [userId, loading, archivedTasks]);

  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.history, pomodoroHistory);
  }, [userId, loading, pomodoroHistory]);

  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.favoriteCities, favoriteCities);
  }, [userId, loading, favoriteCities]);

  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.customLocations, customLocations);
  }, [userId, loading, customLocations]);

  useEffect(() => {
    if (userId || loading) return;
    if (city) localStorage.setItem(storageKeys.city, city);
  }, [userId, city, loading]);

  useEffect(() => {
    if (userId || loading) return;
    writeJson(storageKeys.settings, publicSettings(settings));
  }, [userId, loading, settings]);

  // Persist the queue before contacting the server. Never share it across accounts.
  useEffect(() => {
    if (!userId || loading || lastLoadedUserIdRef.current !== userId) return;
    let cancelled = false;
    const base = accountBaseRef.current;
    const payload = { user_id: userId, city: city || DEFAULT_CITY, tasks: normalizeTasks(tasks),
      archived_tasks: normalizeArchivedTasks(archivedTasks), pomodoro_history: normalizeHistory(pomodoroHistory),
      settings: sanitizeSettingsForDb(settings, { customLocations, favoriteCities }) };
    const unchanged = Object.keys(payload).every(key => sameData(payload[key], base?.[key]));
    if (!unchanged) cacheAccountState(userId, base, payload);
    else if (readAccountCache(userId)?.pending) cacheAccountState(userId, base);
    if (unchanged && !base?.unconfirmed) return;
    debounceRef.current = setTimeout(async () => {
      const waiting = unchanged ? 'offline' : 'queued';
      if (!navigator.onLine) { setSyncStatus(waiting); return; }
      setSyncStatus('syncing');
      try {
        // A cached row carries its revision, so the save itself detects anything newer.
        const remote = base.unconfirmed && (unchanged || !base.updated_at) ? await fetchOrCreateRow(userId) : base;
        const saved = unchanged ? remote : await syncAccountState(supabase, userId, base, payload, remote);
        if (cancelled) return;
        const row = normalizeRow(userId, saved);
        cacheAccountState(userId, row);
        applyRow(row);
        setSyncStatus('synced');
      } catch (err) {
        if (!cancelled) { console.warn('Changes retained for retry', err); setSyncStatus(waiting); }
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(debounceRef.current); };
  }, [userId, loading, tasks, archivedTasks, pomodoroHistory, favoriteCities, customLocations, city, settings, syncRetry, applyRow]);

  useEffect(() => {
    if (!userId || loading) return undefined;
    let cancelled = false;
    const channel = supabase.channel(`user-state-sync:${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'user_state', filter: `user_id=eq.${userId}` }, ({ new: row }) => {
        if (cancelled || !row?.updated_at || row.updated_at === accountBaseRef.current?.updated_at) return;
        if (readAccountCache(userId)?.pending) return;
        const next = normalizeRow(userId, row);
        cacheAccountState(userId, next);
        applyRow(next);
        setSyncStatus('synced');
      })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [loading, userId, applyRow]);

  const persistSpotifySecretsToLocalStorage = useCallback(({ token, refreshToken, expiresAt }) => {
    const tokenKey = scopedKey(userId, storageKeys.spotifyToken);
    const refreshTokenKey = scopedKey(userId, storageKeys.spotifyRefreshToken);
    const expiresAtKey = scopedKey(userId, storageKeys.spotifyExpiresAt);

    if (token) localStorage.setItem(tokenKey, token);
    if (refreshToken) localStorage.setItem(refreshTokenKey, refreshToken);
    if (expiresAt) localStorage.setItem(expiresAtKey, String(expiresAt));
  }, [userId]);

  const clearSpotifySecretsFromLocalStorage = useCallback((id) => {
    const tokenKey = scopedKey(id, storageKeys.spotifyToken);
    const refreshTokenKey = scopedKey(id, storageKeys.spotifyRefreshToken);
    const expiresAtKey = scopedKey(id, storageKeys.spotifyExpiresAt);

    removeKey(tokenKey);
    removeKey(refreshTokenKey);
    removeKey(expiresAtKey);
  }, []);

  const value = useMemo(() => {
    const incompleteTasks = (Array.isArray(tasks) ? tasks : []).filter((task) => !task.completed);
    const activeTask = incompleteTasks.find((task) => task.id === settings.activeTaskId) || incompleteTasks[0] || null;

    return {
      loading,
      userId,
      syncStatus,
      lastSyncedAt,

      tasks,
      setTasks,

      activeTask,

      archivedTasks,
      setArchivedTasks,

      pomodoroHistory,
      setPomodoroHistory,

      city,
      setCity,

      setFavoriteCities,
      setCustomLocations,
      favoriteCities, // expose to consumers
      toggleFavorite: (cityId) => {
        setFavoriteCities((prev) => {
          const s = new Set(prev);
          if (s.has(cityId)) s.delete(cityId);
          else s.add(cityId);
          return Array.from(s);
        });
      },

      customLocations,
      addCustomLocation: (name, videoId) => {
        const key = `custom_${videoId}`;
        setCustomLocations((prev) => ({
          ...prev,
          [key]: { name, id: videoId, category: 'Custom' }
        }));
        return key;
      },
      removeCustomLocation: (key) => {
        setCustomLocations((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      },

      settings,
      setSettings,

      persistSpotifySecretsToLocalStorage,
      clearSpotifySecretsFromLocalStorage,

      getTodayProgress: () => {
        const today = getLocalDateKey();
        const sessions = pomodoroHistory[today] || [];
        return sessions.reduce((acc, session) => acc + (session.duration || 0), 0);
      },
    };
  }, [loading, userId, syncStatus, lastSyncedAt, tasks, archivedTasks, pomodoroHistory, favoriteCities, customLocations, city, settings, persistSpotifySecretsToLocalStorage, clearSpotifySecretsFromLocalStorage]);

  return <UserDataContext.Provider value={value}>{children}</UserDataContext.Provider>;
};

export const useUserData = () => {
  const ctx = useContext(UserDataContext);
  if (!ctx) {
    throw new Error('useUserData must be used within UserDataProvider');
  }
  return ctx;
};
