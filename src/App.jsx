import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  lazy,
  Suspense,
} from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import KeyboardShortcutsModal from "./components/KeyboardShortcutsModal";
import WindowTitlebar from "./components/WindowTitlebar";
import { storage, secureStorage, STORAGE_KEYS } from "./utils/storage";
import {
  applyAccentColor,
  applyTheme,
  ACCENT_PRESETS,
} from "./utils/appearance";
import { collectBackupData } from "./utils/backup";
import { tmdbFetch, setApiErrorHandlers, imgUrl } from "./utils/api";
import { clearAppCaches } from "./utils/storage";
import {
  readDiscordRpcSettings,
  applyDiscordRpcEnabled,
  sendWatchingActivity,
  sendIdleActivity,
  clearActivity as clearDiscordActivity,
} from "./utils/discordPresence";
import { movieboxApi, MovieItem, ContentItem } from "./utils/movieboxApi";
import { getCustomHome, getCachedCustomHome, getSpotlightFeed, getCachedSpotlightFeed, getCachedDesktopServerConfig, getDesktopServerConfig } from "./utils/myflixApi";
import { isAdultCategory, isAdultItem } from "./utils/isAdultCategory";

import Sidebar from "./components/Sidebar";
import SearchModal from "./components/SearchModal";
import SetupScreen from "./components/SetupScreen";
import CloseConfirmModal from "./components/CloseConfirmModal";
import TelegramPopup from "./components/TelegramPopup";

// Lazy-loaded pages: each chunk is only downloaded when the user first visits
const HomePage = lazy(() => import("./pages/HomePage"));
const CategoriesPage = lazy(() => import("./pages/CategoriesPage"));
const MoviePage = lazy(() => import("./pages/MoviePage"));
const TVPage = lazy(() => import("./pages/TVPage"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const DownloadsPage = lazy(() => import("./pages/DownloadsPage"));
const MusicPage = lazy(() => import("./pages/MusicPage"));
const LiveTvPage = lazy(() => import("./pages/LiveTvPage"));
const SportsPage = lazy(() => import("./pages/SportsPage"));
const AnimePage = lazy(() => import("./pages/AnimePage"));

export default function App() {
  // apiKey loaded async from secure storage (OS keychain)
  const [apiKey, setApiKey] = useState(null);
  const [apiKeyLoaded, setApiKeyLoaded] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [apiKeyStatus, setApiKeyStatus] = useState("checking"); // 'checking' | 'ok' | 'invalid_token' | 'unreachable'
  const [page, setPage] = useState(() => storage.get("startPage") || "home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selected, setSelected] = useState(null);
  const [showSearch, setShowSearch] = useState(false);
  const [dlSearchOpen, setDlSearchOpen] = useState(false);
  const [librarySort, setLibrarySort] = useState(
    () => storage.get(STORAGE_KEYS.LIBRARY_SORT) || "manual",
  );
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [platform, setPlatform] = useState(null);

  // Navigation history stack for Ctrl+Z back navigation
  const [navStack, setNavStack] = useState([]);

  const [saved, setSaved] = useState(() => storage.get("saved") || {});
  // Separate order array for drag-and-drop reordering
  const [savedOrder, setSavedOrder] = useState(
    () => storage.get("savedOrder") || null,
  );
  const [progress, setProgress] = useState(() => storage.get("progress") || {});
  const [history, setHistory] = useState(() => storage.get("history") || []);
  const [watched, setWatched] = useState(() => storage.get("watched") || {});
  const [toast, setToast] = useState(null);
  const [showTelegramPopup, setShowTelegramPopup] = useState(true);
  // null | "checking" | { entries: object[] } | "none"
  const [episodeCheckStatus, setEpisodeCheckStatus] = useState(null);
  const episodeDismissTimerRef = useRef(null);

  // Parse mb_home_cache once on mount instead of 7 separate JSON.parse calls
  const initialHomeCacheRef = useRef(undefined);
  if (initialHomeCacheRef.current === undefined) {
    try {
      initialHomeCacheRef.current = JSON.parse(localStorage.getItem("mb_home_cache") || "null");
    } catch (_) {
      initialHomeCacheRef.current = null;
    }
  }
  const _initHome = initialHomeCacheRef.current;

  const [trending, setTrending] = useState(() => _initHome?.trending || []);
  const [trendingTV, setTrendingTV] = useState(() => _initHome?.trendingTV || []);
  const [trendingNow, setTrendingNow] = useState(() => _initHome?.trendingNow || []);
  const [onTheAirTV, setOnTheAirTV] = useState(() => _initHome?.onTheAirTV || []);
  const [movieboxCategories, setMovieboxCategories] = useState(() => _initHome?.movieboxCategories || []);
  const [tabOperatingSections, setTabOperatingSections] = useState(() => _initHome?.tabOperatingSections || []);
  const [loadingHome, setLoadingHome] = useState(() => !(_initHome?.trending?.length > 0));
  const tabOperatingLoadedRef = useRef(false); // guard: only load once
  const [offline, setOffline] = useState(() => !navigator.onLine);

  // Content Server toggle: 'server1' (MovieBox) | 'server4' (MovieLinkBD Direct) | 'server5' (Play4u Direct)
  // Server 2 & Server 3 (backend Workers) commented out for now.
  const [desktopServers, setDesktopServers] = useState(() => getCachedDesktopServerConfig());
  const userSelectedServerRef = useRef(false);
  const [contentServer, setContentServer] = useState(() => {
    const first = getCachedDesktopServerConfig().find((s) => s.enabled !== false);
    return first?.id || "server1";
  });
  const handleSelectServer = useCallback((srvId) => {
    userSelectedServerRef.current = true;
    setContentServer(srvId);
  }, []);
  // const [server2Sections, setServer2Sections] = useState(() => getCachedCustomHome("server2") || []);
  // const [server3Sections, setServer3Sections] = useState(() => getCachedCustomHome("server3") || []);
  const [server4Sections, setServer4Sections] = useState(() => getCachedCustomHome("server4") || []);
  const [server5Sections, setServer5Sections] = useState(() => getCachedCustomHome("server5") || []);
  const [spotlightFeed, setSpotlightFeed] = useState(() => getCachedSpotlightFeed());
  const [loadingCustomServer, setLoadingCustomServer] = useState(false);

  // Prefetch Server 4 (MovieLinkBD Direct), Server 5 (Play4u Direct), and Sports matches in background
  // Backend Spotlight (Pinned / New Releases) polling commented out for now.
  useEffect(() => {
    /*
    const syncSpotlight = () => {
      getSpotlightFeed(true)
        .then((feed) => {
          if (!feed) return;
          setSpotlightFeed((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(feed)) return prev;
            return feed;
          });
        })
        .catch(() => {});
      getDesktopServerConfig()
        .then((list) => {
          if (!Array.isArray(list) || list.length === 0) return;
          setDesktopServers((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
          const enabled = list.filter((s) => s.enabled !== false);
          if (enabled.length > 0) {
            setContentServer((cur) => {
              if (!userSelectedServerRef.current) return enabled[0].id;
              return enabled.some((s) => s.id === cur) ? cur : enabled[0].id;
            });
          }
        })
        .catch(() => {});
    };
    */

    // Start Server 4 & Server 5 homepage rows early (300ms) so Trending Now & Recently Updated appear quickly
    const tHomeRows = setTimeout(() => {
      getCustomHome("server5", true)
        .then((secs) => {
          if (Array.isArray(secs) && secs.length > 0) setServer5Sections(secs);
        })
        .catch(() => {});
      getCustomHome("server4", true)
        .then((secs) => {
          if (Array.isArray(secs) && secs.length > 0) setServer4Sections(secs);
        })
        .catch(() => {});
    }, 300);

    // Defer Sports prefetch (3000ms) so it does not compete with initial homepage load
    const tSports = setTimeout(() => {
      // Prefetch Sports config & default server matches for instant SportsPage open
      fetch("https://cienlive.pages.dev/api/v1/servers/config")
        .then((r) => (r.ok ? r.json() : null))
        .then((cfgJson) => {
          const enabled = Array.isArray(cfgJson?.config?.servers)
            ? cfgJson.config.servers.filter((s) => s.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0))
            : null;
          if (enabled?.length) {
            try { localStorage.setItem("cineflix_sports_servers_v1", JSON.stringify({ servers: enabled, defaultServer: cfgJson.config.defaultServer || enabled[0].id })); } catch {}
          }
          const defSrv = (enabled?.find((s) => s.id === cfgJson?.config?.defaultServer) || enabled?.[0])?.id || "server1";
          const ep = defSrv === "server1" ? "/api/v1/matches" : `/api/${encodeURIComponent(defSrv)}/matches`;
          return fetch(`https://cienlive.pages.dev${ep}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((mJson) => {
              const arr = Array.isArray(mJson?.data) ? mJson.data : Array.isArray(mJson?.matches) ? mJson.matches : null;
              if (arr) {
                try { localStorage.setItem("cineflix_sports_raw_v1", JSON.stringify({ srvId: defSrv, raw: arr, ts: Date.now() })); } catch {}
              }
            });
        })
        .catch(() => {});
    }, 3000);

    // const intervalId = setInterval(syncSpotlight, 30000);
    // window.addEventListener("focus", syncSpotlight);
    return () => {
      clearTimeout(tHomeRows);
      clearTimeout(tSports);
      // clearInterval(intervalId);
      // window.removeEventListener("focus", syncSpotlight);
    };
  }, []);

  useEffect(() => {
    if (contentServer !== "server4" && contentServer !== "server5") return;
    let alive = true;
    const currentList = contentServer === "server4" ? server4Sections : server5Sections;
    if (currentList.length === 0) setLoadingCustomServer(true);
    getCustomHome(contentServer, false)
      .then((secs) => {
        if (!alive || !Array.isArray(secs) || secs.length === 0) return;
        if (contentServer === "server4") setServer4Sections(secs);
        else setServer5Sections(secs);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingCustomServer(false);
      });
    return () => { alive = false; };
  }, [contentServer]);

  // ── Player accent + subtitle lang ─────────────────────────────────────────
  // Computed once here and passed as a prop to MoviePage / TVPage so neither
  // page needs to touch storage.  Refreshed via "cineflix:player-settings-changed".
  const readPlayerSettings = () => {
    const accentId = storage.get(STORAGE_KEYS.ACCENT_COLOR) || "red";
    const inPlayer = storage.get(STORAGE_KEYS.ACCENT_IN_PLAYER) !== false; // default true
    const accentHex = inPlayer
      ? (ACCENT_PRESETS.find((p) => p.id === accentId)?.color ?? null)
      : null;
    const subtitleLang = storage.get(STORAGE_KEYS.SUBTITLE_LANG) || null;
    return { accentColor: accentHex, subtitleLang };
  };
  const [playerSettings, setPlayerSettings] = useState(readPlayerSettings);

  // ── Discord Rich Presence ──────────────────────────────────────────────────
  // Off by default. `watchingEpisode` is filled in by TVPage (season/episode
  // of whatever is currently open) via onEpisodeChange; MoviePage needs no
  // extra data since title/poster already live on `selected`.
  const [discordSettings, setDiscordSettings] = useState(
    readDiscordRpcSettings,
  );
  const [watchingEpisode, setWatchingEpisode] = useState(null);
  const watchStartRef = useRef(null);

  // ── Scheduled backup: run on startup if due ─────────────────────────────────
  useEffect(() => {
    if (!window.electron?.onScheduledBackupRequested) return;
    const handler = window.electron.onScheduledBackupRequested(async () => {
      try {
        const settings = await window.electron.getScheduledBackupSettings();
        if (!settings?.enabled || !settings?.path) return;
        const data = collectBackupData();
        await window.electron.performScheduledBackup({ data, settings });
      } catch {
        // silently ignore errors on scheduled backup
      }
    });
    return () => window.electron.offScheduledBackupRequested(handler);
  }, []);

  // ── Post-update cache flush ───────────────────────────────────────────────
  // On every start, compare the running version against the last-seen version.
  // If they differ the app was just updated -> clear all caches to prevent problems
  useEffect(() => {
    if (!window.electron?.getAppVersion) return;
    window.electron.getAppVersion().then((version) => {
      const lastVersion = localStorage.getItem("cineflix_lastVersion");
      if (lastVersion && lastVersion !== version) {
        clearAppCaches();
      }
      localStorage.setItem("cineflix_lastVersion", version);
    });
  }, []);

  // ── Adult content default OFF migration ─────────────────────────────────────
  // One-time migration: reset adult content to OFF for existing users
  useEffect(() => {
    const migrationKey = "cineflix_adultContentMigrated_v1";
    if (!localStorage.getItem(migrationKey)) {
      storage.remove("adultContent");
      storage.remove("adultFilter");
      localStorage.setItem(migrationKey, "1");
      window.dispatchEvent(
        new CustomEvent("cineflix:adult-content-changed", { detail: false }),
      );
    }
  }, []);

  // ── Theme default to Dark Navy + Pink Accent migration ─────────────────────
  useEffect(() => {
    const migrationKey = "cineflix_themeMigrated_v2";
    if (!localStorage.getItem(migrationKey)) {
      storage.remove(STORAGE_KEYS.THEME);
      storage.remove(STORAGE_KEYS.ACCENT_COLOR);
      localStorage.setItem(migrationKey, "1");
      applyTheme("dark");
      applyAccentColor("pink");
    }
  }, []);

  // ── Startup: new-episode notification check ──────────────────────────────
  // Only runs once the API key has been loaded from secure storage (i.e. the
  // app is fully started and past the setup screen). Shows an in-app status
  // pill while checking, then either a result card or a brief "nothing new" message.
  useEffect(() => {
    if (!apiKeyLoaded) return;
    const notifyPref = storage.get(STORAGE_KEYS.NOTIFY_NEW_EPISODE);
    if (notifyPref === false || notifyPref === 0) return;

    let cancelled = false;

    async function checkNewEpisodes() {
      // Small grace period so the UI has fully painted before start
      await new Promise((r) => setTimeout(r, 1200));
      if (cancelled) return;

      if (!apiKey || cancelled) return;

      const tvSeries = Object.values(saved).filter(
        (item) => item && item.media_type === "tv" && item.id,
      );
      if (!tvSeries.length) return;

      // Only re-check entries older than 12 h
      const cache = storage.get(STORAGE_KEYS.EPISODE_RELEASE_CACHE) || {};
      const now = Date.now();
      const CACHE_TTL = 12 * 60 * 60 * 1000;
      const toCheck = tvSeries.filter(
        (s) => !cache[s.id] || now - (cache[s.id].checkedAt || 0) > CACHE_TTL,
      );

      if (!toCheck.length) {
        setEpisodeCheckStatus("none");
        episodeDismissTimerRef.current = setTimeout(() => {
          if (!cancelled) setEpisodeCheckStatus(null);
        }, 2000);
        return;
      }

      // Only show loading pill when there's actually something to check
      setEpisodeCheckStatus("checking");

      const BATCH = 3;
      // Each entry: { title, season, id, seriesItem }
      const newEpisodeEntries = [];

      for (let i = 0; i < toCheck.length && !cancelled; i += BATCH) {
        const batch = toCheck.slice(i, i + BATCH);
        await Promise.all(
          batch.map(async (series) => {
            try {
              const data = await tmdbFetch(`/tv/${series.id}`, apiKey);
              if (cancelled) return;

              const prev = cache[series.id] || {};
              const lastEp = data.last_episode_to_air;
              const lastDate = lastEp?.air_date || null;
              const isFirstCheck = !prev.checkedAt;

              // Parse air_date strings as local midnight to avoid UTC offset issues
              const parseLocalDate = (d) => {
                if (!d) return null;
                const [y, m, day] = d.split("-").map(Number);
                return new Date(y, m - 1, day);
              };

              const todayLocal = new Date();
              todayLocal.setHours(0, 0, 0, 0);
              const sevenDaysAgo = new Date(todayLocal);
              sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

              if (isFirstCheck) {
                // First time: notify if latest episode aired in last 7 days
                const lastParsed = parseLocalDate(lastDate);
                if (lastParsed && lastParsed >= sevenDaysAgo) {
                  newEpisodeEntries.push({
                    title:
                      series.title ||
                      series.name ||
                      data.name ||
                      "Unknown series",
                    season: lastEp?.season_number ?? null,
                    id: series.id,
                    seriesItem: series,
                  });
                }
              } else {
                // Subsequent checks: notify when last_episode_to_air changed
                // (new episode aired) compared to what got cached.
                // Migration: old cache entries only have nextEpDate, not lastEpDate.
                // In that case treat as first check to avoid false positives.
                const prevLastDate = prev.lastEpDate ?? null;
                const isMigratingOldCache =
                  prev.checkedAt && prevLastDate === null;

                if (isMigratingOldCache) {
                  // Just update the cache with lastEpDat
                } else {
                  const lastParsed = parseLocalDate(lastDate);
                  const prevParsed = parseLocalDate(prevLastDate);

                  const isNewEpisode =
                    lastDate &&
                    lastDate !== prevLastDate &&
                    lastParsed &&
                    lastParsed >= sevenDaysAgo &&
                    (!prevParsed || lastParsed > prevParsed);

                  if (isNewEpisode) {
                    newEpisodeEntries.push({
                      title:
                        series.title ||
                        series.name ||
                        data.name ||
                        "Unknown series",
                      season: lastEp?.season_number ?? null,
                      id: series.id,
                      seriesItem: series,
                    });
                  }
                }
              }

              cache[series.id] = {
                lastEpDate: lastDate,
                // keep nextEpDate for reference but don't use it for detection
                nextEpDate: data.next_episode_to_air?.air_date || null,
                checkedAt: now,
              };
            } catch {}
          }),
        );
        if (i + BATCH < toCheck.length && !cancelled) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }

      if (cancelled) return;

      storage.set(STORAGE_KEYS.EPISODE_RELEASE_CACHE, cache);

      if (newEpisodeEntries.length === 0) {
        setEpisodeCheckStatus("none");
        // Auto-dismiss after 2 s
        episodeDismissTimerRef.current = setTimeout(() => {
          if (!cancelled) setEpisodeCheckStatus(null);
        }, 2000);
        return;
      }

      // Show in-app result card
      setEpisodeCheckStatus({ entries: newEpisodeEntries });

      // Also fire OS notification
      if (window.electron?.showNotification) {
        const names = newEpisodeEntries.map((e) => e.title);
        const body =
          names.length === 1
            ? `${names[0]} has a new episode.`
            : `${names.slice(0, 3).join(", ")}${
                names.length > 3 ? ` and ${names.length - 3} more` : ""
              } have new episodes.`;
        window.electron.showNotification({
          title: "New episodes available",
          body,
          silent: false,
        });
      }
    }

    checkNewEpisodes().catch(() => {
      if (!cancelled) setEpisodeCheckStatus(null);
    });
    return () => {
      cancelled = true;
      clearTimeout(episodeDismissTimerRef.current);
    };
  }, [apiKeyLoaded]);

  // ── Downloads state ──────────────────────────────────────────────────────
  const [downloads, setDownloads] = useState([]);
  const [highlightDownload, setHighlightDownload] = useState(null);
  const [closeConfirm, setCloseConfirm] = useState(null); // { count }

  // ── Load API key from secure storage on startup ──
  // Auto-configures a built-in TMDB key if none is set (for MovieBox integration)
  useEffect(() => {
    let mounted = true;
    const BUILTIN_TMDB_KEY =
      "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiIwZGFlOWM4ODBhMDZhYmIwZDNlMWUzNDEzZjUwOTdmOSIsIm5iZiI6MTc4MDMxMjc5Ni41OTksInN1YiI6IjZhMWQ2YWRjNTQ0YzBkYTA4YzM1OTc1MiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.zlEEjJyOfvwfX05qJQ2mPIy5b-T3WkNaC6UQviWbDv0";
    secureStorage.get("apikey").then((val) => {
      if (!mounted) return;
      if (!val) {
        // No key set — auto-configure the built-in key and skip setup screen
        secureStorage
          .set("apikey", BUILTIN_TMDB_KEY)
          .catch(() => {});
        setApiKey(BUILTIN_TMDB_KEY);
      } else {
        setApiKey(val);
      }
      setApiKeyLoaded(true);
    }).catch(() => {
      // If secure storage fails entirely, still load with built-in key
      if (!mounted) return;
      setApiKey(BUILTIN_TMDB_KEY);
      setApiKeyLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // ── Detect platform for Windows titlebar ──────────────────────────────────
  useEffect(() => {
    if (!window.electron?.getPlatform) return;
    let mounted = true;
    window.electron.getPlatform().then((p) => {
      if (!mounted) return;
      setPlatform(p);
      if (p === "win32" || p === "linux") {
        document.documentElement.setAttribute("data-win-titlebar", "1");
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Listen for close confirmation request from main process
  useEffect(() => {
    if (!window.electron) return;
    const handler = window.electron.onConfirmClose((data) =>
      setCloseConfirm(data),
    );
    return () => window.electron.offConfirmClose(handler);
  }, []);

  // ── Register global API error handlers ──────────────────────────────────
  // Fire on any tmdbFetch call that returns 401/403 or network failure
  useEffect(() => {
    setApiErrorHandlers(
      () => setApiKeyStatus("invalid_token"), // 401 / 403
      () => setApiKeyStatus("unreachable"), // network failure
    );
  }, []);

  // ── Validate stored API key on startup ───────────────────────────────────
  useEffect(() => {
    if (!apiKey) {
      setApiKeyStatus("ok");
      return;
    }
    setApiKeyStatus("checking");
    const controller = new AbortController();
    fetch("https://api.themoviedb.org/3/configuration", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    })
      .then((res) => {
        if (res.status === 401 || res.status === 403)
          setApiKeyStatus("invalid_token");
        else setApiKeyStatus("ok");
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setApiKeyStatus("unreachable");
      });
    return () => controller.abort();
  }, [apiKey]);

  // Load persisted downloads on startup + immediately prune missing files
  useEffect(() => {
    if (!window.electron) return;
    let mounted = true;
    window.electron.getDownloads().then(async (list) => {
      if (!mounted || !Array.isArray(list)) return;

      const pruned = [...list];
      const toRemove = new Set();

      await Promise.all(
        pruned.map(async (d) => {
          if (d.status !== "completed" || !d.filePath) return;
          const exists = await window.electron.fileExists(d.filePath);
          if (!exists) {
            // File gone, remove from registry silently
            window.electron.deleteDownload({ id: d.id, filePath: null });
            toRemove.add(d.id);
            return;
          }
          // Prune subtitle paths that no longer exist
          if (
            d.subtitlePaths?.length > 0 &&
            window.electron.pruneSubtitlePaths
          ) {
            const res = await window.electron.pruneSubtitlePaths(d.id);
            if (res?.ok) d.subtitlePaths = res.subtitlePaths;
          }
        }),
      );

      if (mounted) setDownloads(pruned.filter((d) => !toRemove.has(d.id)));
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Listen for live progress events from main process
  useEffect(() => {
    if (!window.electron) return;
    const handler = window.electron.onDownloadProgress((update) => {
      // ── Desktop notification ──────────────────────
      if (
        update.status === "completed" &&
        storage.get(STORAGE_KEYS.NOTIFY_DOWNLOAD_COMPLETE) !== false &&
        window.electron.showNotification
      ) {
        window.electron.showNotification({
          title: "Download complete",
          body: update.name || "Your download has finished.",
          silent: false,
        });
      }

      setDownloads((prev) => {
        const idx = prev.findIndex((d) => d.id === update.id);
        if (idx === -1) {
          // Unknown id: either the entry was deleted (stale event after SIGKILL)
          // or a genuine race on first event.
          if (!update.name) return prev;
          return [update, ...prev];
        }
        const updated = [...prev];
        updated[idx] = { ...updated[idx], ...update };
        return updated;
      });
    });
    return () => window.electron.offDownloadProgress(handler);
  }, []);

  const handleDownloadStarted = useCallback((newEntry) => {
    setDownloads((prev) => {
      // Guard: if a progress event already added this id (race), just update it
      const idx = prev.findIndex((d) => d.id === newEntry.id);
      if (idx !== -1) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], ...newEntry };
        return updated;
      }
      return [newEntry, ...prev];
    });
  }, []);

  const handleDeleteDownload = useCallback((id) => {
    setDownloads((prev) => prev.filter((d) => d.id !== id));
  }, []);

  // Active download count for sidebar badge
  const activeDownloadCount = useMemo(
    () => downloads.filter((d) => d.status === "downloading" || d.status === "paused").length,
    [downloads],
  );

  const trendingRef = useRef(trending);
  trendingRef.current = trending;

  const fetchTrending = useCallback(() => {
    if (offline) return;
    
    // Only show loading spinner on cold boot if there is NO cached data AND no state data
    if (trendingRef.current.length === 0) {
      try {
        const c = JSON.parse(localStorage.getItem("mb_home_cache") || "null");
        if (!c?.trending?.length) {
          setLoadingHome(true);
        }
      } catch (_) {
        setLoadingHome(true);
      }
    }
    console.log('[MovieBox] Fetching fresh data from API...');
    
    Promise.all([
      movieboxApi.getTabOperating(0, 1).catch(() => null),
      movieboxApi.getTabOperating(2, 1).catch(() => null),
      movieboxApi.getTabOperating(5, 1).catch(() => null),
      movieboxApi.getTrending().catch(() => null),
    ])
      .then(([tab0Data, tab2Data, tab5Data, trendingData]) => {
        console.log('[MovieBox Debug] Raw operating tabs received');
        
        const isAnime = (item) => {
          const t = (item.title || item.name || '').toLowerCase();
          const g = (item.genre || '').toLowerCase();
          return t.includes('anime') || g.includes('anime') || t.includes('naruto') || t.includes('titan') || t.includes('jujutsu') || t.includes('demon slayer') || t.includes('hero academia') || t.includes('solo leveling') || t.includes('bleach') || t.includes('one piece') || t.includes('dragon ball');
        };

        const isShort = (item) => {
          const t = (item.title || item.name || '').toLowerCase();
          const g = (item.genre || '').toLowerCase();
          return item.type === 3 || item.type === 7 || item.subjectType === 7 || t.includes('short') || g.includes('short') || t.includes('billi') || t.includes('boss');
        };

        const isUpcoming = (item) => {
          if (!item) return true;
          if (item.hasResource === false) return true;
          const corner = String(item.corner || '').toLowerCase();
          if (corner.includes('soon') || corner.includes('upcoming') || corner.includes('cam')) return true;
          const t = (item.title || item.name || '').toLowerCase();
          if (t.includes('[cam]') || t.includes('coming soon')) return true;
          const rel = String(item.releaseDate || item.release_date || '').trim();
          if (rel.length >= 10) {
            const parsed = Date.parse(rel);
            if (!Number.isNaN(parsed) && parsed > Date.now()) return true;
          }
          return false;
        };

        const mapItem = (item, defaultMediaType = 'movie') => {
          if (!item) return null;
          const subjectType = item.subjectType || (item.type === '2' || item.type === 2 ? 2 : 1);
          const media_type = subjectType === 2 ? 'tv' : defaultMediaType;
          const mapped = {
            id: String(item.subjectId || item.id || ''),
            subjectId: String(item.subjectId || item.id || ''),
            title: item.title || item.name || '',
            name: item.title || item.name || '',
            poster_path: item.coverUrl || item.cover?.url || item.cover || '',
            backdrop_path: item.coverUrl || item.cover?.url || item.cover || '',
            overview: item.description || '',
            vote_average: item.rating ? parseFloat(item.rating) : 0,
            release_date: item.year || item.releaseDate || '',
            media_type,
            subjectType,
            adult: item.adult === true,
            restrictKid: item.restrictKid,
            restrictLevel: item.restrictLevel,
            postTitle: item.postTitle || item.post_title || '',
            staffList: item.staffList || [],
            actors: item.actors || item.starring || '',
            detailUrl: item.detailUrl || '',
            contentRating: item.contentRating || item.content_rating || '',
            corner: item.corner || '',
            genre: item.genre || item.genres || item.genreList || '',
            tags: Array.isArray(item.tags) ? item.tags.join(' ') : (item.tags || item.tag || ''),
          };
          if (!mapped.id || !mapped.title || isAdultItem(mapped)) return null;
          return mapped;
        };

        // 1. Hot Movies (from Tab 0 & Tab 2 Movie sections — strictly released, NO CAM, NO upcoming, NO shorts)
        const allMovies = [];
        const seenMovieIds = new Set();
        const movieSections = [
          ...(tab0Data?.data?.items || []),
          ...(tab2Data?.data?.items || []),
        ];
        movieSections.forEach(sec => {
          const secTitle = (sec.title || sec.name || '').toLowerCase();
          if (secTitle.includes('coming soon')) return;
          const subs = sec.subjects || sec.items || sec.verticalStyleSubjects || [];
          subs.forEach(item => {
            const st = item.subjectType || (item.type === '2' || item.type === 2 ? 2 : 1);
            if (st === 1 && !isShort(item) && !isUpcoming(item)) {
              const mapped = mapItem(item, 'movie');
              if (mapped && !seenMovieIds.has(mapped.subjectId)) {
                seenMovieIds.add(mapped.subjectId);
                allMovies.push(mapped);
              }
            }
          });
        });

        // 2. Hot Series (from Tab 0 & Tab 5 TV sections — strictly TV series, NO anime, NO shorts, NO CAM)
        const allTV = [];
        const seenTvIds = new Set();
        const tvSections = [
          ...(tab0Data?.data?.items || []),
          ...(tab5Data?.data?.items || []),
        ];
        tvSections.forEach(sec => {
          const secTitle = (sec.title || sec.name || '').toLowerCase();
          if (secTitle.includes('coming soon')) return;
          const subs = sec.subjects || sec.items || sec.verticalStyleSubjects || [];
          subs.forEach(item => {
            const st = item.subjectType || (item.type === '2' || item.type === 2 ? 2 : 1);
            if (st === 2 && !isAnime(item) && !isShort(item) && !isUpcoming(item)) {
              const mapped = mapItem(item, 'tv');
              if (mapped && !seenTvIds.has(mapped.subjectId)) {
                seenTvIds.add(mapped.subjectId);
                allTV.push(mapped);
              }
            }
          });
        });

        // 3. Trending Now (Tab 0 🔥Trending Now + trending API — strictly released items)
        const allTrendingNow = [];
        const seenTrendIds = new Set();
        const trendSec = (tab0Data?.data?.items || []).find(sec => (sec.title || sec.name || '').toLowerCase().includes('trending now'));
        const trendItems = trendSec?.subjects || trendSec?.items || trendSec?.verticalStyleSubjects || [];
        trendItems.forEach(item => {
          if (!isUpcoming(item)) {
            const mapped = mapItem(item, item.subjectType === 2 ? 'tv' : 'movie');
            if (mapped && !seenTrendIds.has(mapped.subjectId)) {
              seenTrendIds.add(mapped.subjectId);
              allTrendingNow.push(mapped);
            }
          }
        });
        const trendingItems = trendingData?.data?.items || trendingData?.data?.results || [];
        trendingItems.forEach(item => {
          if (!isUpcoming(item)) {
            const mapped = mapItem(item, item.subjectType === 2 ? 'tv' : 'movie');
            if (mapped && !seenTrendIds.has(mapped.subjectId)) {
              seenTrendIds.add(mapped.subjectId);
              allTrendingNow.push(mapped);
            }
          }
        });

        // 4. Tab Operating Sections (from Tab 0 for instant category rows)
        const allOperatingSections = [];
        (tab0Data?.data?.items || []).forEach(sec => {
          const title = sec.title || sec.name || '';
          if (!title || isAdultCategory(title) || title.toLowerCase().includes('coming soon')) return;
          const subs = sec.subjects || sec.items || sec.verticalStyleSubjects || [];
          const mappedSubs = subs
            .filter(i => !isUpcoming(i))
            .map(i => mapItem(i, i.subjectType === 2 ? 'tv' : 'movie'))
            .filter(Boolean);
          if (mappedSubs.length > 0) {
            const dl = String(sec.deepLink || '');
            const opId = sec.opId ? String(sec.opId) : '';
            const categoryType = (dl.match(/[?&]categoryType=([^&]+)/i) || [])[1] || '';
            const rankCategory = (dl.match(/[?&]category=([^&]+)/i) || [])[1] || '';
            const rankingListId = (dl.match(/[?&]rankingListId=([^&]+)/i) || [])[1] || '';
            allOperatingSections.push({
              id: opId ? `tab-0-${opId}` : `tab-0-${title}`,
              opId,
              deepLink: dl,
              categoryType,
              rankCategory,
              rankingListId,
              secType: sec.type || '',
              title,
              tabId: 0,
              items: mappedSubs,
              isAdult: false,
            });
          }
        });

        const uniqueMovies = allMovies.slice(0, 30);
        const uniqueTV = allTV.slice(0, 30);
        const uniqueTrendingNow = allTrendingNow.slice(0, 30);
        const uniqueOnAir = allTV.slice(0, 15);

        console.log('[MovieBox] Final loaded clean counts:', {
          movies: uniqueMovies.length,
          tv: uniqueTV.length,
          trendingNow: uniqueTrendingNow.length,
          operatingSections: allOperatingSections.length,
        });

        if (uniqueMovies.length > 0) setTrending(uniqueMovies);
        if (uniqueTV.length > 0) setTrendingTV(uniqueTV);
        if (uniqueTrendingNow.length > 0) setTrendingNow(uniqueTrendingNow);
        if (uniqueOnAir.length > 0) setOnTheAirTV(uniqueOnAir);
        if (allOperatingSections.length > 0) setTabOperatingSections(allOperatingSections);

        if (uniqueMovies.length > 0 || uniqueTV.length > 0) {
          try {
            localStorage.setItem("mb_home_cache", JSON.stringify({
              trending: uniqueMovies,
              trendingTV: uniqueTV,
              trendingNow: uniqueTrendingNow,
              onTheAirTV: uniqueOnAir,
              tabOperatingSections: allOperatingSections,
            }));
          } catch (_) {}
        }

      })
      .catch((err) => {
        console.error("[MovieBox] Trending fetch failed:", err);
      })
      .finally(() => setLoadingHome(false));
  }, [offline]);


  // ── Load tabOperating sections (lazy, after homepage loads) ──────────────
  // These 16 API calls are expensive — defer them 800ms so they don't block
  // the homepage from loading. Declared BEFORE the useEffect that calls it.
  const loadTabOperatingSections = useCallback(async () => {
    if (offline || tabOperatingLoadedRef.current) return;
    tabOperatingLoadedRef.current = true;

    console.log('[MovieBox] Loading tabOperating sections (lazy, categories page)...');

    const allSections = [];
    const seenTitles = new Set();

    const results = await Promise.allSettled(
      Array.from({ length: 16 }, (_, tabId) =>
        movieboxApi.getTabOperating(tabId, 1).catch(e => {
          console.error(`[MovieBox] Failed to load tabId ${tabId}:`, e);
          return null;
        })
      )
    );

    results.forEach((result, tabId) => {
      const data = result.status === 'fulfilled' ? result.value : null;
      if (!data || !data.data) return;

      const tabData = data.data;
      const trendingTitle = tabData.trendingTitle || '';
      const itemsList = tabData.items || [];

      for (const sec of itemsList) {
        if (!sec) continue;

        const secTitle = sec.title || '';
        const subjects = sec.subjects || [];

        if (subjects.length > 0) {
          const title = secTitle || trendingTitle || `Section ${tabId}`;

          if (!seenTitles.has(title)) {
            seenTitles.add(title);

            const isAdultSec = tabId === 9 || isAdultCategory(title, tabId);
            const items = subjects.map(item => ({
              id: item.subjectId || item.id,
              subjectId: item.subjectId || item.id,
              title: item.title || item.name,
              name: item.title || item.name,
              poster_path: item.coverUrl || item.cover?.url || item.cover,
              backdrop_path: item.coverUrl || item.cover?.url || item.cover,
              overview: item.description || '',
              vote_average: item.rating ? parseFloat(item.rating) : 0,
              release_date: item.year || item.releaseDate || '',
              media_type: item.subjectType === 2 ? 'tv' : 'movie',
              subjectType: item.subjectType,
              adult: item.adult === true,
              contentRating: item.contentRating || item.content_rating || '',
              corner: item.corner || '',
              genre: item.genre || item.genres || item.genreList || '',
              tags: Array.isArray(item.tags) ? item.tags.join(' ') : (item.tags || item.tag || ''),
            })).filter(item => {
              if (isAdultSec) return true;
              return !isAdultItem(item);
            }).filter((item, index, self) => {
              return index === self.findIndex(t =>
                t.subjectId === item.subjectId && t.title === item.title
              );
            });

            if (items.length > 0) {
              const dl = String(sec.deepLink || '');
              const opId = sec.opId ? String(sec.opId) : '';
              const categoryType = (dl.match(/[?&]categoryType=([^&]+)/i) || [])[1] || '';
              const rankCategory = (dl.match(/[?&]category=([^&]+)/i) || [])[1] || '';
              const rankingListId = (dl.match(/[?&]rankingListId=([^&]+)/i) || [])[1] || '';
              allSections.push({
                id: opId ? `tab-${tabId}-${opId}` : `tab-${tabId}-${title}`,
                opId,
                deepLink: dl,
                categoryType,
                rankCategory,
                rankingListId,
                secType: sec.type || '',
                title,
                tabId,
                items,
                isAdult: isAdultSec,
              });
            }
          }
        }
      }
    });

    console.log(`[MovieBox] Loaded ${allSections.length} sections from tabOperating:`, allSections.map(s => s.title).join(', '));
    setTabOperatingSections(allSections);
  }, [offline]);

  // Now that loadTabOperatingSections is declared, defer the 16-tab background fetch
  // until after the homepage has had time to finish loading so it doesn't congest MovieBox API.
  useEffect(() => {
    fetchTrending();
    const timer = setTimeout(() => {
      loadTabOperatingSections();
    }, 3500);
    return () => clearTimeout(timer);
  }, [fetchTrending, loadTabOperatingSections]);


  const retryHome = useCallback(() => {
    if (offline) return;
    fetchTrending();
  }, [offline, fetchTrending]);

  // Trigger the lazy tab-operating load as soon as the user opens Categories
  useEffect(() => {
    if (page === "categories") {
      loadTabOperatingSections().catch(err =>
        console.error('[MovieBox] Error loading tab sections:', err)
      );
    } else if (page === "home" && !offline && !loadingHome && trending.length === 0) {
      fetchTrending();
      if (tabOperatingSections.length === 0) {
        loadTabOperatingSections().catch(() => {});
      }
    }
  }, [page, offline, loadingHome, trending.length, tabOperatingSections.length, fetchTrending, loadTabOperatingSections]);

  // ── Sync librarySort when changed from Settings ───────────────────────────
  useEffect(() => {
    const handler = (e) => setLibrarySort(e.detail);
    window.addEventListener("cineflix:library-sort-changed", handler);
    return () =>
      window.removeEventListener("cineflix:library-sort-changed", handler);
  }, []);

  // ── Re-fetch trending immediately when metadata language changes ──────────
  useEffect(() => {
    const handler = () => fetchTrending();
    window.addEventListener("cineflix:tmdb-lang-changed", handler);
    return () =>
      window.removeEventListener("cineflix:tmdb-lang-changed", handler);
  }, [fetchTrending]);

  // ── Refresh player settings (accent + subtitle lang) after save ───────────
  useEffect(() => {
    const handler = () => setPlayerSettings(readPlayerSettings());
    window.addEventListener("cineflix:player-settings-changed", handler);
    return () =>
      window.removeEventListener("cineflix:player-settings-changed", handler);
  }, []);

  // ── Discord Rich Presence: sync settings + connect/disconnect ─────────────
  useEffect(() => {
    applyDiscordRpcEnabled(discordSettings.enabled);
    if (!discordSettings.enabled) clearDiscordActivity();
  }, [discordSettings.enabled]);

  useEffect(() => {
    const handler = () => setDiscordSettings(readDiscordRpcSettings());
    window.addEventListener("cineflix:discord-rpc-settings-changed", handler);
    return () =>
      window.removeEventListener(
        "cineflix:discord-rpc-settings-changed",
        handler,
      );
  }, []);

  // Reset episode info + elapsed-time anchor whenever the open title changes
  useEffect(() => {
    setWatchingEpisode(null);
    watchStartRef.current = Date.now();
  }, [selected?.id, selected?.media_type]);

  // Push the current activity to Discord whenever what's on screen changes
  useEffect(() => {
    if (!discordSettings.enabled) return;
    if ((page === "movie" || page === "tv") && selected) {
      const title = selected.title || selected.name || "";
      let subtitle = page === "movie" ? "Movie" : "Series";
      if (page === "tv" && watchingEpisode) {
        subtitle = `S${watchingEpisode.season} · E${watchingEpisode.episode}`;
      }
      sendWatchingActivity(
        {
          title,
          subtitle,
          posterUrl: imgUrl(selected.poster_path, "w500"),
          startedAt: watchStartRef.current,
        },
        discordSettings,
      );
    } else {
      sendIdleActivity(discordSettings);
    }
  }, [page, selected, watchingEpisode, discordSettings]);
  useEffect(() => {
    // Accent colour
    const accent = storage.get(STORAGE_KEYS.ACCENT_COLOR) || "pink";
    applyAccentColor(accent);
    // Theme
    const theme = storage.get(STORAGE_KEYS.THEME) || "dark";
    const customVars = storage.get(STORAGE_KEYS.CUSTOM_THEME_VARS) || null;
    applyTheme(theme, customVars);
    // Font size
    const font = storage.get(STORAGE_KEYS.FONT_SIZE) || "normal";
    const zoomMap = { sm: 0.85, normal: 1, lg: 1.15 };
    const factor = zoomMap[font] ?? 1;
    if (window.electron?.setZoomFactor) window.electron.setZoomFactor(factor);
    // Compact mode
    const compact = !!storage.get(STORAGE_KEYS.COMPACT_MODE);
    document.body.classList.toggle("compact-mode", compact);
    // Reduce animations
    const noAnim = !!storage.get(STORAGE_KEYS.REDUCE_ANIMATIONS);
    document.body.classList.toggle("no-anim", noAnim);
  }, []);
  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // ── Navigation ────────────────────────────────────────────────────────────
  // Refs so navigate/navigateBack never need page/selected as deps
  const pageRef = useRef(page);
  const selectedRef = useRef(selected);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const navigateBack = useCallback(() => {
    setNavStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setPage(last.page);
      setSelected(last.selected);
      if (typeof gc === "function") {
        requestIdleCallback(() => gc(), { timeout: 2000 });
      }
      return prev.slice(0, -1);
    });
  }, []);

  const navigate = useCallback((pg, data = null) => {
    if (pg === "movie" || pg === "tv" || pg === "live-tv" || pg === "sports") {
      window.dispatchEvent(new CustomEvent("cineflix-stop-music"));
      window.__mb_stop_music?.();
    }
    setNavStack((prev) => [
      ...prev,
      { page: pageRef.current, selected: selectedRef.current },
    ]);
    setSelected(data);
    setPage(pg);
    setShowSearch(false);
    // After navigating away, the previous page's component unmounts
    if (typeof gc === "function") {
      requestIdleCallback(() => gc(), { timeout: 2000 });
    }
  }, []);

  // ── Adult Content sync with navigation ────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      const allowed = Boolean(e.detail);
      if (!allowed && page === "adult") {
        navigate("home");
      }
    };
    window.addEventListener("cineflix:adult-content-changed", handler);
    return () =>
      window.removeEventListener("cineflix:adult-content-changed", handler);
  }, [page, navigate]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "f") {
        e.preventDefault();
        setShowSearch(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        if (pageRef.current === "downloads") {
          e.preventDefault();
          setDlSearchOpen(true);
        }
      }
      if (e.key === "Escape") {
        setShowSearch(false);
        setShowShortcuts(false);
      }
      if (e.key === "?" && !e.ctrlKey && !e.metaKey) {
        const tag = (e.target?.tagName || "").toUpperCase();
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          setShowShortcuts((v) => !v);
        }
      }
      // Ctrl+Z / Cmd+Z → navigate back
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        navigateBack();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "r") {
        e.preventDefault();
        window.location.reload();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigateBack]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 2500);
  }, []);

  const getMediaType = useCallback(
    (item) => item.media_type || (item.first_air_date ? "tv" : "movie"),
    [],
  );

  const handleSelectResult = useCallback(
    (item) => {
      navigate(item.media_type === "tv" ? "tv" : "movie", item);
    },
    [navigate],
  );

  const saveApiKey = useCallback((key) => {
    secureStorage.set("apikey", key);
    setApiKey(key);
  }, []);

  const changeApiKey = useCallback(() => {
    secureStorage.set("apikey", "");
    setApiKey(null);
    setApiKeyLoaded(true);
    setSkipped(false);
  }, []);

  // Ref so toggleSave never needs `saved` as a dep (avoids recreation on every save)
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);

  const toggleSave = useCallback(
    (item) => {
      const mt = getMediaType(item);
      const id = `${mt}_${item.id}`;
      const currentSaved = savedRef.current;
      const isRemoving = !!currentSaved[id];
      const next = { ...currentSaved };

      if (isRemoving) {
        delete next[id];
        showToast("Removed from watchlist");
        setSavedOrder((prev) => {
          const currentOrder = prev || Object.keys(currentSaved);
          const newOrder = currentOrder.filter((k) => k !== id);
          storage.set("savedOrder", newOrder);
          return newOrder;
        });
      } else {
        next[id] = {
          id: item.id,
          subjectId: item.subjectId || item.movieboxId || null,
          title: item.title || item.name,
          poster_path: item.poster_path,
          media_type: mt,
          vote_average: item.vote_average,
          year: (item.release_date || item.first_air_date || "").slice(0, 4),
        };
        showToast("Added to watchlist");
        setSavedOrder((prev) => {
          const currentOrder = prev || Object.keys(currentSaved);
          const newOrder = [...currentOrder, id];
          storage.set("savedOrder", newOrder);
          return newOrder;
        });
      }
      setSaved(next);
      storage.set("saved", next);
    },
    [showToast, getMediaType],
  );

  const isSaved = useCallback(
    (item) => {
      const id = `${getMediaType(item)}_${item.id}`;
      return !!saved[id];
    },
    [saved, getMediaType],
  );

  const addHistory = useCallback((item) => {
    // Respect the "disable watch history" setting
    const historyEnabled = storage.get(STORAGE_KEYS.HISTORY_ENABLED);
    if (historyEnabled === 0 || historyEnabled === false) return;
    // Adult content protection: do not add adult / 18+ items to history or continue watching
    if (
      item?.adult ||
      item?.isAdult ||
      item?.fromAdultSection ||
      item?.tabId === 9 ||
      isAdultItem(item)
    ) {
      return;
    }
    const entry = {
      id: item.id,
      subjectId: item.subjectId || item.movieboxId || null,
      title: item.title || item.name,
      poster_path: item.poster_path,
      media_type: getMediaType(item),
      watchedAt: Date.now(),
      // Store as numbers so the progress key always matches exactly
      season: item.season != null ? Number(item.season) : null,
      episode: item.episode != null ? Number(item.episode) : null,
      episodeName: item.episodeName || null,
    };
    // Functional update - never reads stale history from closure
    setHistory((prev) => {
      // For TV: dedupe per episode (same show+season+episode).
      // For movies: dedupe by id+media_type as before.
      const filtered = prev.filter((h) => {
        if (h.id !== entry.id || h.media_type !== entry.media_type) return true;
        if (entry.media_type === "tv") {
          return !(h.season === entry.season && h.episode === entry.episode);
        }
        return false;
      });
      const next = [entry, ...filtered].slice(0, 100);
      storage.set("history", next);
      return next;
    });
  }, []); // no deps needed

  const saveProgress = useCallback((key, pct) => {
    // Functional update - without this, TVPage's setInterval keeps spreading
    // the progress object from when the interval was created, overwriting
    // saves from other episodes (classic stale closure bug).
    setProgress((prev) => {
      if (prev[key] === pct) return prev; // no change - skip write
      const next = { ...prev, [key]: pct };
      storage.set("progress", next);
      return next;
    });
  }, []); // no deps needed

  const markWatched = useCallback((key) => {
    setWatched((prev) => {
      const next = { ...prev, [key]: true };
      storage.set("watched", next);
      return next;
    });
  }, []);

  const markUnwatched = useCallback((key) => {
    setWatched((prev) => {
      const next = { ...prev };
      delete next[key];
      storage.set("watched", next);
      return next;
    });
  }, []);

  const removeHistory = useCallback((item) => {
    setHistory((prev) => {
      const next = prev.filter((h) => {
        if (h.id !== item.id || h.media_type !== item.media_type) return true;
        if (item.media_type === "tv") {
          return !(h.season === item.season && h.episode === item.episode);
        }
        return false;
      });
      storage.set("history", next);
      return next;
    });
  }, []);

  // Memoized, avoids re-filtering on every download-progress event
  // Pre-compute progress keys for history items once; only re-runs when history changes.
  const historyWithKeys = useMemo(
    () =>
      history
        .filter((h) => {
          if (
            h.adult ||
            h.isAdult ||
            h.fromAdultSection ||
            h.tabId === 9 ||
            isAdultItem(h)
          ) {
            return false;
          }
          if (h.media_type === "tv" && (h.season == null || h.episode == null))
            return false;
          return true;
        })
        .map((h) => ({
          ...h,
          _pk:
            h.media_type === "movie"
              ? `movie_${h.id}`
              : `tv_${h.id}_s${h.season}e${h.episode}`,
        })),
    [history],
  );

  // Filter by progress/watched (adult items strictly excluded from continue watching)
  const inProgress = useMemo(
    () =>
      historyWithKeys.filter((h) => {
        if (
          h.adult ||
          h.isAdult ||
          h.fromAdultSection ||
          h.tabId === 9 ||
          isAdultItem(h)
        ) {
          return false;
        }
        if (watched[h._pk]) return false;
        const pct = progress[h._pk];
        return pct != null && pct > 2 && pct < 98;
      }),
    [historyWithKeys, progress, watched],
  );

  // Adult-isolated history for Library page
  const cleanHistory = useMemo(
    () =>
      history.filter(
        (h) =>
          !h.adult &&
          !h.isAdult &&
          !h.fromAdultSection &&
          h.tabId !== 9 &&
          !isAdultItem(h),
      ),
    [history],
  );

  // Memoized, avoids re-mapping on every download-progress event
  const savedList = useMemo(() => {
    const orderedKeys = savedOrder
      ? savedOrder.filter((k) => saved[k])
      : Object.keys(saved);
    const list = orderedKeys.map((k) => saved[k]).filter(Boolean);
    if (librarySort === "title")
      return [...list].sort((a, b) =>
        (a.title || "").localeCompare(b.title || ""),
      );
    if (librarySort === "rating")
      return [...list].sort(
        (a, b) => (b.vote_average || 0) - (a.vote_average || 0),
      );
    if (librarySort === "year")
      return [...list].sort((a, b) =>
        (b.year || "").localeCompare(a.year || ""),
      );
    return list;
  }, [saved, savedOrder, librarySort]);

  const handleReorderSaved = useCallback((newOrder) => {
    setSavedOrder(newOrder);
    storage.set("savedOrder", newOrder);
  }, []);

  // Stable handler
  const handleGoToDownloads = useCallback(
    (id) => {
      setHighlightDownload(id || null);
      navigate("downloads");
    },
    [navigate],
  );

  if (!apiKeyLoaded) return null; // wait for secure storage to resolve
  if (!apiKey && !skipped)
    return <SetupScreen onSave={saveApiKey} onSkip={() => setSkipped(true)} />;

  const hasCustomTitlebar = platform === "win32" || platform === "linux";

  return (
    <ErrorBoundary>
      {hasCustomTitlebar && <WindowTitlebar />}
      <div>
        <Sidebar
          page={page}
          onNavigate={navigate}
          onSearch={() => setShowSearch(true)}
          savedList={savedList}
          activeDownloads={activeDownloadCount}
          onReorderSaved={handleReorderSaved}
          onRemoveSaved={toggleSave}
          canGoBack={navStack.length > 0}
          onBack={navigateBack}
          onShowShortcuts={() => setShowShortcuts(true)}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        />

        <div className={`main${sidebarCollapsed ? "" : " main--expanded"}`}>
          {/* ── API key status banner ── */}
          {/* Suspense boundary: lazy page chunks are fetched on first visit */}
          {apiKeyStatus === "invalid_token" && (
            <div className="api-status-banner api-status-error">
              <span>
                ⚠ Your TMDB token is invalid, not set or has been revoked.
                Movies and shows won't load.
              </span>
              <button className="api-status-btn" onClick={changeApiKey}>
                Update Token
              </button>
            </div>
          )}
          {apiKeyStatus === "unreachable" && (
            <div className="api-status-banner api-status-warn">
              <span>
                ⚠ Cannot reach TMDB, check your internet connection. Content may
                not load.
              </span>
              <button
                className="api-status-btn"
                onClick={() =>
                  setApiKeyStatus("checking") || window.location.reload()
                }
              >
                Retry
              </button>
            </div>
          )}
          <Suspense
            fallback={
              <div
                style={{
                  color: "var(--text2)",
                  padding: 48,
                  textAlign: "center",
                  fontSize: 15,
                }}
              >
                Laden…
              </div>
            }
          >
            {page === "home" && (
              <HomePage
                trending={trending}
                trendingTV={trendingTV}
                trendingNow={trendingNow}
                onTheAirTV={onTheAirTV}
                movieboxCategories={movieboxCategories}
                tabOperatingSections={tabOperatingSections}
                loading={loadingHome}
                onSelect={handleSelectResult}
                progress={progress}
                inProgress={inProgress}
                offline={offline}
                onRetry={retryHome}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
                history={history}
                apiKey={apiKey}
                contentServer={contentServer}
                desktopServers={desktopServers}
                onSelectServer={handleSelectServer}
                server4Sections={server4Sections}
                server5Sections={server5Sections}
                spotlightPinned={spotlightFeed.pinned || []}
                spotlightNewReleases={spotlightFeed.newReleases || []}
                loadingCustomServer={loadingCustomServer}
                onSearch={() => setShowSearch(true)}
                onCategories={() => navigate("categories")}
              />
            )}
            {page === "categories" && (
              <CategoriesPage
                movieboxCategories={movieboxCategories}
                tabOperatingSections={tabOperatingSections}
                loading={loadingHome}
                onSelect={handleSelectResult}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
              />
            )}
            {page === "anime" && (
              <AnimePage
                onSelect={handleSelectResult}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
              />
            )}
            {page === "movie" && selected && (
              <MoviePage
                key={`movie-${selected.subjectId || selected.id}`}
                item={selected}
                apiKey={apiKey}
                playerSettings={playerSettings}
                onSave={() => toggleSave(selected)}
                isSaved={isSaved(selected)}
                onHistory={addHistory}
                progress={progress}
                saveProgress={saveProgress}
                onBack={() => (navStack.length > 0 ? navigateBack() : navigate("home"))}
                onSettings={(section) =>
                  navigate("settings", { section: section || null })
                }
                onDownloadStarted={handleDownloadStarted}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
                downloads={downloads}
                onGoToDownloads={handleGoToDownloads}
                onSelect={handleSelectResult}
              />
            )}
            {page === "tv" && selected && (
              <TVPage
                key={`tv-${selected.subjectId || selected.id}`}
                item={selected}
                apiKey={apiKey}
                playerSettings={playerSettings}
                onSave={() => toggleSave(selected)}
                isSaved={isSaved(selected)}
                onHistory={addHistory}
                progress={progress}
                saveProgress={saveProgress}
                onBack={() => (navStack.length > 0 ? navigateBack() : navigate("home"))}
                onSettings={(section) =>
                  navigate("settings", { section: section || null })
                }
                onDownloadStarted={handleDownloadStarted}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
                downloads={downloads}
                onGoToDownloads={handleGoToDownloads}
                onEpisodeChange={setWatchingEpisode}
              />
            )}
            {page === "history" && (
              <LibraryPage
                history={cleanHistory}
                inProgress={inProgress}
                saved={savedList}
                progress={progress}
                onSelect={handleSelectResult}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
                onRemoveHistory={removeHistory}
              />
            )}
            {page === "settings" && (
              <SettingsPage
                apiKey={apiKey}
                onChangeApiKey={changeApiKey}
                initialSection={selected?.section}
              />
            )}
            {page === "downloads" && (
              <DownloadsPage
                downloads={downloads}
                onDeleteDownload={handleDeleteDownload}
                onHistory={addHistory}
                onSaveProgress={saveProgress}
                progress={progress}
                watched={watched}
                onMarkWatched={markWatched}
                onMarkUnwatched={markUnwatched}
                highlightId={highlightDownload}
                onClearHighlight={() => setHighlightDownload(null)}
                onSelect={handleSelectResult}
                searchOpen={dlSearchOpen}
                onSearchClose={() => setDlSearchOpen(false)}
                onSettings={(section) =>
                  navigate("settings", { section: section || null })
                }
                onUpdateDownload={(id, updates) =>
                  setDownloads((prev) =>
                    prev.map((d) => (d.id === id ? { ...d, ...updates } : d)),
                  )
                }
              />
            )}
            {page === "sports" && (
              <SportsPage />
            )}
            {page === "live-tv" && (
              <LiveTvPage />
            )}
            {page === "music" && (
              <MusicPage />
            )}
          </Suspense>
        </div>

        {showSearch && (
          <SearchModal
            apiKey={apiKey}
            contentServer={contentServer}
            onSelect={handleSelectResult}
            onClose={() => setShowSearch(false)}
            offline={offline}
          />
        )}
        {toast && <div className="toast">{toast}</div>}

        {/* ── Episode check status pill / result card ── */}
        {episodeCheckStatus && (
          <div
            style={{
              position: "fixed",
              bottom: 24,
              left: "calc(var(--sidebar) + 24px)",
              zIndex: 500,
              background: "var(--surface2)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
              animation: "slideUp 0.3s ease",
              minWidth: 260,
              maxWidth: 400,
            }}
          >
            {episodeCheckStatus === "checking" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "12px 18px",
                  fontSize: 14,
                  color: "var(--text2)",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: 14,
                    height: 14,
                    border: "2px solid var(--text3)",
                    borderTopColor: "var(--red)",
                    borderRadius: "50%",
                    animation: "spin 0.7s linear infinite",
                    flexShrink: 0,
                  }}
                />
                Checking for new episodes…
              </div>
            )}

            {episodeCheckStatus === "none" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "12px 18px",
                  fontSize: 14,
                  color: "var(--text3)",
                }}
              >
                <span style={{ fontSize: 16 }}>✓</span>
                No new episodes found
              </div>
            )}

            {episodeCheckStatus?.entries && (
              <div style={{ padding: "14px 18px" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: "var(--text)",
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <span style={{ color: "var(--red)", fontSize: 15 }}>
                      🎬
                    </span>
                    New episode
                    {episodeCheckStatus.entries.length > 1 ? "s" : ""} available
                  </div>
                  <button
                    onClick={() => {
                      clearTimeout(episodeDismissTimerRef.current);
                      setEpisodeCheckStatus(null);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--text3)",
                      cursor: "pointer",
                      fontSize: 18,
                      lineHeight: 1,
                      padding: "0 2px",
                    }}
                    aria-label="Dismiss"
                  >
                    ×
                  </button>
                </div>
                <ul
                  style={{
                    margin: 0,
                    padding: 0,
                    listStyle: "none",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {episodeCheckStatus.entries.slice(0, 5).map((entry) => (
                    <li
                      key={entry.id}
                      className="episode-check-item"
                      onClick={() => {
                        clearTimeout(episodeDismissTimerRef.current);
                        navigate("tv", {
                          ...entry.seriesItem,
                          season: entry.season ?? 1,
                        });
                        setEpisodeCheckStatus(null);
                      }}
                      style={{
                        fontSize: 13,
                        color: "var(--text2)",
                        padding: "5px 0",
                        paddingBottom: 7,
                        borderBottom: "1px solid var(--border)",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        borderRadius: 4,
                        transition: "color 0.15s",
                      }}
                    >
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {entry.title}
                      </span>
                      {entry.season != null && (
                        <span
                          style={{
                            fontSize: 11,
                            color: "var(--text3)",
                            background: "var(--surface3)",
                            borderRadius: 4,
                            padding: "1px 6px",
                            flexShrink: 0,
                          }}
                        >
                          Season {entry.season}
                        </span>
                      )}
                    </li>
                  ))}
                  {episodeCheckStatus.entries.length > 5 && (
                    <li
                      style={{
                        fontSize: 12,
                        color: "var(--text3)",
                        paddingTop: 2,
                      }}
                    >
                      +{episodeCheckStatus.entries.length - 5} more
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
        {closeConfirm && (
          <CloseConfirmModal
            count={closeConfirm.count}
            onConfirm={() => {
              setCloseConfirm(null);
              window.electron.respondClose(true);
            }}
            onCancel={() => {
              setCloseConfirm(null);
              window.electron.respondClose(false);
            }}
          />
        )}
        {showShortcuts && (
          <KeyboardShortcutsModal onClose={() => setShowShortcuts(false)} />
        )}
        {showTelegramPopup && (
          <TelegramPopup onClose={() => setShowTelegramPopup(false)} />
        )}
      </div>
    </ErrorBoundary>
  );
}
