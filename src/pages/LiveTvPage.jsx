import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from "react";
import Hls from "hls.js";
import { showAdForSection } from "../utils/adManager";
import "../styles/sports.css";

const LIVETV_FAVORITES_KEY = "cineflix_livetv_favorites_v1";

function normalizeChannelName(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function readStoredFavorites() {
  try {
    const raw = localStorage.getItem(LIVETV_FAVORITES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((ch) => ch && ch.name && ch.streamUrl);
  } catch {
    return [];
  }
}

function writeStoredFavorites(list) {
  try {
    localStorage.setItem(LIVETV_FAVORITES_KEY, JSON.stringify(list));
  } catch {}
}

function isSameFavChannel(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && String(a.id) === String(b.id)) return true;
  const na = normalizeChannelName(a.name);
  const nb = normalizeChannelName(b.name);
  return Boolean(na && nb && na === nb);
}

function syncFavoritesWithChannels(savedList, liveChannels) {
  if (!Array.isArray(savedList) || savedList.length === 0) return { list: savedList || [], changed: false };
  if (!Array.isArray(liveChannels) || liveChannels.length === 0) return { list: savedList, changed: false };

  let changed = false;
  const updated = savedList.map((saved) => {
    const savedNorm = normalizeChannelName(saved.name);
    const match =
      liveChannels.find((c) => c.id && saved.id && String(c.id) === String(saved.id)) ||
      liveChannels.find((c) => normalizeChannelName(c.name) === savedNorm);
    if (!match) return saved;

    const savedStreams = Array.isArray(saved.streams) ? saved.streams : [saved.streamUrl];
    const matchStreams = Array.isArray(match.streams) ? match.streams : [match.streamUrl];
    const diff =
      match.streamUrl !== saved.streamUrl ||
      match.logoUrl !== saved.logoUrl ||
      match.category !== saved.category ||
      match.name !== saved.name ||
      match.server !== saved.server ||
      JSON.stringify(matchStreams) !== JSON.stringify(savedStreams);

    if (diff) {
      changed = true;
      return { ...match };
    }
    return saved;
  });

  return { list: updated, changed };
}

const TV_CATEGORIES = [
  { key: "All", label: "All", icon: "📺" },
  { key: "Bangla", label: "Bangla", icon: "🇧🇩" },
  { key: "Sports", label: "Sports", icon: "⚽" },
  { key: "News", label: "News", icon: "📰" },
  { key: "Indian", label: "Indian", icon: "🇮🇳" },
  { key: "Hindi", label: "Hindi", icon: "🎬" },
  { key: "English", label: "English", icon: "🌍" },
  { key: "Entertainment", label: "Entertainment", icon: "🎭" },
];

function formatClock(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function mergeDuplicateChannels(rawList) {
  const byName = new Map();
  for (const ch of rawList) {
    if (!ch || !ch.streamUrl) continue;
    const norm = String(ch.name || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!norm) continue;
    const existing = byName.get(norm);
    if (!existing) {
      byName.set(norm, {
        ...ch,
        streams: [ch.streamUrl],
      });
    } else {
      if (!existing.streams.includes(ch.streamUrl)) {
        existing.streams.push(ch.streamUrl);
      }
      if (!existing.logoUrl && ch.logoUrl) existing.logoUrl = ch.logoUrl;
      if ((!existing.category || existing.category === "General") && ch.category && ch.category !== "General") {
        existing.category = ch.category;
      }
    }
  }
  return Array.from(byName.values());
}

function parseM3uFallback(content, srv) {
  const lines = content.split("\n");
  const out = [];
  let logo = "";
  let group = "General";
  let name = "Channel";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      logo = line.match(/tvg-logo="([^"]*)"/i)?.[1]?.trim() || "";
      group = line.match(/group-title="([^"]*)"/i)?.[1]?.trim() || "General";
      const commaIdx = line.lastIndexOf(",");
      name = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : "Channel";
    } else if (!line.startsWith("#") && line.startsWith("http")) {
      out.push({
        id: `${srv}_${out.length}`,
        name: name || `Channel ${out.length + 1}`,
        logoUrl: logo || null,
        category: group || "General",
        streamUrl: line,
        server: srv.toUpperCase(),
      });
      logo = "";
      group = "General";
      name = "Channel";
    }
  }
  return out;
}

function matchesTvCategory(ch, category) {
  if (!category || category === "All") return true;
  const cat = String(ch.category || "").toLowerCase();
  const name = String(ch.name || "").toLowerCase();
  const combined = `${cat} ${name}`;
  switch (category.toLowerCase()) {
    case "bangla":
      return [
        "bangla", "bd", "bengali", "deshi", "dhaka", "btv", "somoy", "jamuna",
        "ekattor", "channel i", "ntv", "atn", "rtv", "boishakhi", "maasranga",
        "dbc", "independent", "ekushey", "gtv", "banglavision", "nexus", "mohona",
        "desh tv", "deepto", "nagorik", "bijoy", "ananda", "mytv", "sa tv",
        "asian tv", "channel 24", "channel 9", "t sports", "jalsha", "zee bangla",
      ].some((k) => combined.includes(k));
    case "sports":
      return [
        "sport", "cricket", "football", "soccer", "ten ", "sony ten", "star sports",
        "espn", "ptv", "willow", "bein", "dazn", "sky sports", "tnt", "t sports",
        "gazi", "euro", "fox sports", "nba", "ufc", "wwe", "fancode",
      ].some((k) => combined.includes(k));
    case "news":
      return [
        "news", "bbc", "cnn", "al jazeera", "somoy", "jamuna", "ekattor", "dbc",
        "independent", "71", "24", "republic", "ndtv", "aaj tak", "zee news",
        "wion", "abp", "times now", "cnbc", "bloomberg", "france 24", "dw ",
      ].some((k) => combined.includes(k));
    case "indian":
      return [
        "india", "indian", "hindi", "zee", "star", "colors", "sony", "sun",
        "jalsha", "aaj tak", "abp", "sab", "rishtey", "b4u", "9xm", "mtv",
        "&tv", "dangal", "shemaroo", "tamil", "telugu", "punjabi", "marathi", "kolkata",
      ].some((k) => combined.includes(k));
    case "hindi":
      return [
        "hindi", "bollywood", "zee", "star", "colors", "sony", "sab", "aaj tak",
        "abp", "9xm", "b4u", "utv", "&tv", "dangal", "shemaroo", "ndtv india", "india tv",
      ].some((k) => combined.includes(k));
    case "english":
      return [
        "english", "hollywood", "hbo", "cnn", "bbc", "discovery", "nat geo",
        "national geographic", "animal", "axn", "fox", "movies now", "star movies",
        "wb", "tlc", "history", "bloomberg", "cnbc",
      ].some((k) => combined.includes(k));
    case "entertainment":
      return [
        "entertain", "drama", "movie", "cinema", "music", "kids", "cartoon",
        "comedy", "lifestyle", "series", "colors", "zee", "star", "sony", "sab", "tlc",
      ].some((k) => combined.includes(k));
    default:
      return cat.includes(category.toLowerCase());
  }
}

export default function LiveTvPage() {
  const [selectedServer, setSelectedServer] = useState("s1"); // 's1' | 's2'
  const [channelsByServer, setChannelsByServer] = useState({ s1: [], s2: [] });
  const [loadedServers, setLoadedServers] = useState({ s1: false, s2: false });
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [favoriteChannels, setFavoriteChannels] = useState(() => readStoredFavorites());
  const [ctxMenu, setCtxMenu] = useState(null); // { x, y, channel }

  // Player state
  const [activeChannel, setActiveChannel] = useState(null);
  const [activeStreamIdx, setActiveStreamIdx] = useState(0);
  const [playerError, setPlayerError] = useState("");
  const [isBuffering, setIsBuffering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [qualityOptions, setQualityOptions] = useState([]);
  const [selectedQualityId, setSelectedQualityId] = useState("auto");
  const [audioOptions, setAudioOptions] = useState([]);
  const [selectedAudioId, setSelectedAudioId] = useState("auto");
  const [openMenu, setOpenMenu] = useState(null);

  const videoRef = useRef(null);
  const playerWrapRef = useRef(null);
  const hlsRef = useRef(null);
  const shakaRef = useRef(null);
  const hideTimerRef = useRef(null);
  const userPausedRef = useRef(false);
  const timeTextRef = useRef(null);
  const seekBarRef = useRef(null);
  const lastTimeSecRef = useRef(-1);
  const playGenRef = useRef(0);
  const showControlsRef = useRef(true);
  showControlsRef.current = showControls;
  const lastMoveTsRef = useRef(0);

  const resetHideTimer = useCallback(() => {
    const now = Date.now();
    if (!showControlsRef.current) setShowControls(true);
    if (now - lastMoveTsRef.current < 250 && hideTimerRef.current) return;
    lastMoveTsRef.current = now;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setShowControls(false);
      setOpenMenu(null);
    }, 3200);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Dismiss right-click context menu on outside click / Escape / scroll
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e) => {
      if (e.key === "Escape") setCtxMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, [ctxMenu]);

  // Auto-sync saved favorites whenever live playlists (s1/s2) fetch or refresh
  useEffect(() => {
    const allLive = [...(channelsByServer.s1 || []), ...(channelsByServer.s2 || [])];
    if (allLive.length === 0) return;
    setFavoriteChannels((prev) => {
      const { list, changed } = syncFavoritesWithChannels(prev, allLive);
      if (changed) {
        writeStoredFavorites(list);
        return list;
      }
      return prev;
    });
  }, [channelsByServer]);

  const isChannelFavorite = useCallback(
    (ch) => favoriteChannels.some((fav) => isSameFavChannel(fav, ch)),
    [favoriteChannels],
  );

  const toggleFavoriteChannel = useCallback((ch) => {
    if (!ch || !ch.name) return;
    setFavoriteChannels((prev) => {
      const exists = prev.some((fav) => isSameFavChannel(fav, ch));
      const next = exists
        ? prev.filter((fav) => !isSameFavChannel(fav, ch))
        : [{ ...ch }, ...prev];
      writeStoredFavorites(next);
      return next;
    });
  }, []);

  const removeFavoriteChannel = useCallback((ch) => {
    if (!ch) return;
    setFavoriteChannels((prev) => {
      const next = prev.filter((fav) => !isSameFavChannel(fav, ch));
      if (next.length !== prev.length) {
        writeStoredFavorites(next);
        return next;
      }
      return prev;
    });
  }, []);

  const fetchServerChannels = useCallback(async (srvKey, force = false) => {
    if (!force && loadedServers[srvKey] && channelsByServer[srvKey]?.length > 0) {
      return channelsByServer[srvKey];
    }
    setChannelsByServer((prev) => ({ ...prev, [srvKey]: [] }));
    setLoadedServers((prev) => ({ ...prev, [srvKey]: true }));
    return [];
  }, [channelsByServer, loadedServers]);

  const destroyPlayers = useCallback(async () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (shakaRef.current) {
      try { await shakaRef.current.destroy(); } catch {}
      shakaRef.current = null;
    }
    setQualityOptions([]);
    setAudioOptions([]);
    setSelectedQualityId("auto");
    setSelectedAudioId("auto");
  }, []);

  useEffect(() => {
    return () => { destroyPlayers(); };
  }, [destroyPlayers]);

  const playUrl = useCallback(async (rawUrl, opts = {}) => {
    const { streams = null, idx = 0, autoFallback = false } = opts;
    const tryNextStream = () => {
      if (autoFallback && Array.isArray(streams) && idx + 1 < streams.length) {
        const nextIdx = idx + 1;
        setActiveStreamIdx(nextIdx);
        playUrl(streams[nextIdx], { streams, idx: nextIdx, autoFallback: true });
        return true;
      }
      return false;
    };

    if (!rawUrl) {
      if (!tryNextStream()) setPlayerError("Stream URL unavailable for this channel.");
      return;
    }
    const gen = ++playGenRef.current;
    const video = videoRef.current;
    if (!video) return;
    setPlayerError("");
    setIsBuffering(true);
    await destroyPlayers();
    if (playGenRef.current !== gen) return;

    let finalUrl = rawUrl;
    let keyId = "";
    let key = "";
    if (rawUrl.includes("#")) {
      const [u, drm] = rawUrl.split("#");
      finalUrl = u;
      if (drm && drm.includes(":")) {
        [keyId, key] = drm.split(":");
      }
    }

    const isDash = finalUrl.toLowerCase().includes(".mpd") || (keyId && key);
    if (isDash && window.shaka) {
      try {
        window.shaka.polyfill.installAll();
        const player = new window.shaka.Player();
        await player.attach(video);
        if (playGenRef.current !== gen) {
          try { await player.destroy(); } catch {}
          return;
        }
        shakaRef.current = player;

        const shakaConfig = {
          streaming: {
            bufferingGoal: 14,
            rebufferingGoal: 2,
            bufferBehind: 20,
            lowLatencyMode: false,
            safeSeekOffset: 5,
            stallEnabled: true,
            stallThreshold: 1.5,
            stallSkip: 0.5,
            jumpLargeGaps: true,
            retryParameters: { maxAttempts: 6, baseDelay: 400, backoffFactor: 1.5, timeout: 10000 },
          },
          manifest: {
            dash: { autoCorrectDrift: true, ignoreSuggestedPresentationDelay: true, defaultPresentationDelay: 14 },
            retryParameters: { maxAttempts: 4, baseDelay: 400, backoffFactor: 1.5, timeout: 10000 },
          },
          abr: { enabled: true, defaultBandwidthEstimate: 600000, switchInterval: 3 },
        };
        if (keyId && key) {
          shakaConfig.drm = {
            clearKeys: { [keyId.replace(/-/g, "").toLowerCase()]: key.replace(/-/g, "").toLowerCase() },
          };
        }
        player.configure(shakaConfig);
        player.addEventListener("buffering", (ev) => {
          if (playGenRef.current === gen) setIsBuffering(Boolean(ev.buffering));
        });
        player.addEventListener("error", (ev) => {
          if (playGenRef.current !== gen || shakaRef.current !== player) return;
          if (ev?.detail?.severity === 1) return;
          setIsBuffering(false);
          if (!tryNextStream()) {
            setPlayerError(`Stream error: ${ev?.detail?.message || ev?.detail?.code || "Unavailable"}`);
          }
        });

        await player.load(finalUrl);
        if (playGenRef.current !== gen || shakaRef.current !== player) return;
        const variants = player.getVariantTracks() || [];
        const uniq = [];
        const seenH = new Set();
        variants.filter((v) => v.height).sort((a, b) => (b.height || 0) - (a.height || 0)).forEach((v) => {
          if (!seenH.has(v.height)) {
            seenH.add(v.height);
            uniq.push({ id: v.id, height: v.height, label: `${v.height}p` });
          }
        });
        setQualityOptions(uniq);
        const langs = player.getAudioLanguagesAndRoles() || [];
        setAudioOptions(langs.map((l, i) => ({
          id: `${l.language}_${l.role || ""}_${i}`,
          language: l.language,
          role: l.role,
          label: (l.language || "Audio").toUpperCase(),
        })));
        try { await video.play(); } catch { video.muted = true; setIsMuted(true); try { await video.play(); } catch {} }
        setIsBuffering(false);
        return;
      } catch (err) {
        if (playGenRef.current !== gen) return;
        setIsBuffering(false);
        if (!tryNextStream()) {
          setPlayerError(`Stream failed: ${err?.message || "Unavailable"}`);
        }
        return;
      }
    }

    if (Hls.isSupported() && !isDash) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: 0,
        abrEwmaDefaultEstimate: 400000,
        maxBufferLength: 15,
        maxMaxBufferLength: 30,
        backBufferLength: 15,
        startFragPrefetch: true,
      });
      hlsRef.current = hls;
      hls.loadSource(finalUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        if (playGenRef.current !== gen) return;
        const lvls = (data.levels || [])
          .map((l, idx) => ({ id: idx, height: l.height || 0, label: l.height ? `${l.height}p` : `Level ${idx + 1}` }))
          .sort((a, b) => b.height - a.height);
        setQualityOptions(lvls);
        setIsBuffering(false);
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, data) => {
        if (playGenRef.current !== gen) return;
        setAudioOptions((data.audioTracks || []).map((t, idx) => ({
          id: idx,
          label: t.name || t.lang?.toUpperCase() || `Audio ${idx + 1}`,
        })));
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (playGenRef.current !== gen || hlsRef.current !== hls) return;
        if (data.fatal) {
          setIsBuffering(false);
          if (!tryNextStream()) {
            setPlayerError("Channel stream failed to load. Try another source or server.");
          }
        }
      });
    } else {
      video.src = finalUrl;
      video.play().catch(() => {
        if (playGenRef.current === gen) tryNextStream();
      });
      setIsBuffering(false);
    }
  }, [destroyPlayers]);

  // Load selected server immediately + auto-play first channel + prefetch other server
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (!loadedServers[selectedServer]) setLoading(true);
      const list = await fetchServerChannels(selectedServer, false);
      if (alive) {
        setLoading(false);
        if (!activeChannel && list && list.length > 0) {
          const first = list[0];
          const streams = first.streams?.length ? first.streams : [first.streamUrl].filter(Boolean);
          setActiveChannel(first);
          setActiveStreamIdx(0);
          setTimeout(() => playUrl(streams[0], { streams, idx: 0, autoFallback: true }), 60);
        }
      }
      const other = selectedServer === "s1" ? "s2" : "s1";
      if (!loadedServers[other]) {
        fetchServerChannels(other, false);
      }
    };
    load();
    return () => { alive = false; };
  }, [selectedServer]);

  const currentChannels = showFavoritesOnly
    ? favoriteChannels
    : (channelsByServer[selectedServer] || []);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentChannels.filter((ch) => {
      if (!showFavoritesOnly && !matchesTvCategory(ch, selectedCategory)) return false;
      if (q && !ch.name.toLowerCase().includes(q) && !String(ch.category || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [currentChannels, selectedCategory, searchQuery, showFavoritesOnly]);

  const handleOpenChannel = useCallback((ch) => {
    showAdForSection("tv", () => {
      const streams = ch.streams?.length ? ch.streams : [ch.streamUrl].filter(Boolean);
      setActiveChannel(ch);
      setActiveStreamIdx(0);
      resetHideTimer();
      setTimeout(() => playUrl(streams[0], { streams, idx: 0, autoFallback: true }), 40);
    });
  }, [playUrl, resetHideTimer]);

  const handleSwitchServer = useCallback(async (srvKey) => {
    setShowFavoritesOnly(false);
    setSelectedServer(srvKey);
    const list = await fetchServerChannels(srvKey, false);
    if (!list || list.length === 0) {
      setPlayerError(`No channels configured in Server ${srvKey === "s1" ? "1" : "2"} yet.`);
      return;
    }
    const targetName = activeChannel?.name?.toLowerCase().trim() || "";
    const matched =
      list.find((c) => c.name.toLowerCase().trim() === targetName) ||
      list.find((c) => targetName && (c.name.toLowerCase().includes(targetName) || targetName.includes(c.name.toLowerCase()))) ||
      list[0];
    if (matched) {
      const streams = matched.streams?.length ? matched.streams : [matched.streamUrl].filter(Boolean);
      setActiveChannel(matched);
      setActiveStreamIdx(0);
      playUrl(streams[0], { streams, idx: 0, autoFallback: true });
    }
  }, [activeChannel, fetchServerChannels, playUrl]);

  const handleSelectQuality = (qId) => {
    setSelectedQualityId(qId);
    setOpenMenu(null);
    if (shakaRef.current) {
      if (qId === "auto") shakaRef.current.configure({ abr: { enabled: true } });
      else {
        shakaRef.current.configure({ abr: { enabled: false } });
        const tracks = shakaRef.current.getVariantTracks() || [];
        const chosen = qualityOptions.find((q) => q.id === qId);
        const track = tracks.find((t) => t.id === qId) || (chosen ? tracks.find((t) => t.height === chosen.height) : null);
        if (track) shakaRef.current.selectVariantTrack(track, true);
      }
    } else if (hlsRef.current) {
      const lvl = qId === "auto" ? -1 : Number(qId);
      hlsRef.current.currentLevel = lvl;
      hlsRef.current.nextLevel = lvl;
    }
  };

  const handleSelectAudio = (aOpt) => {
    setSelectedAudioId(aOpt.id);
    setOpenMenu(null);
    if (shakaRef.current) shakaRef.current.selectAudioLanguage(aOpt.language, aOpt.role || "");
    else if (hlsRef.current) hlsRef.current.audioTrack = Number(aOpt.id);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      userPausedRef.current = false;
      v.play().catch(() => {});
    } else {
      userPausedRef.current = true;
      v.pause();
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = !isMuted;
    v.muted = next;
    setIsMuted(next);
  };

  const toggleFullscreen = () => {
    const el = playerWrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  // ── Split Desktop Live TV Layout: Player Left + Categories Under Player + All Channels Right ──
  return (
    <div className="sf-page">
      {/* Top Header Row: CINELIVE Logo | Server 1 / Server 2 | Search | Count + Refresh */}
      <div className="sf-header" style={{ paddingBottom: 12 }}>
        <div className="sf-top-row">
          <div className="sf-logo">
            <span className="sf-logo-sport">CINE</span>
            <span className="sf-logo-flix">LIVE</span>
          </div>

          <div className="sf-servers-row">
            <button
              className={`sf-chip ${!showFavoritesOnly && selectedServer === "s1" ? "active" : ""}`}
              onClick={() => handleSwitchServer("s1")}
            >
              Server 1
            </button>
            <button
              className={`sf-chip ${!showFavoritesOnly && selectedServer === "s2" ? "active" : ""}`}
              onClick={() => handleSwitchServer("s2")}
            >
              Server 2
            </button>
            <button
              className={`sf-chip ${showFavoritesOnly ? "active" : ""}`}
              onClick={() => setShowFavoritesOnly((v) => !v)}
              title="Show Favorite Channels"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill={favoriteChannels.length > 0 ? "#e50914" : "none"}
                stroke={favoriteChannels.length > 0 ? "#e50914" : "currentColor"}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              <span>Favorites{favoriteChannels.length > 0 ? ` (${favoriteChannels.length})` : ""}</span>
            </button>
          </div>

          <div className="sf-search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              className="sf-search-input"
              placeholder="Search TV channels..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="sf-search-clear" onClick={() => setSearchQuery("")}>✕</button>
            )}
          </div>

          <span style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.7)", flexShrink: 0 }}>
            {filteredChannels.length} Channels
          </span>

          <button
            className="sf-refresh-btn"
            onClick={async () => {
              setLoading(true);
              await fetchServerChannels(selectedServer, true);
              setLoading(false);
            }}
            title="Refresh Channels"
          >
            <svg
              className={loading ? "sf-spin" : ""}
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Split Content: Left (Player + Server Pills + Categories) | Right (All Channels Grid) */}
      <div
        style={{
          display: "flex",
          flex: 1,
          minHeight: 0,
          gap: 18,
          padding: "14px 20px 20px",
          overflow: "hidden",
        }}
      >
        {/* LEFT SIDE: Player + Under-Player Server 1/2 + Categories */}
        <div
          style={{
            flex: 1.55,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 14,
            overflowY: "auto",
            paddingRight: 4,
          }}
        >
          <div
            ref={playerWrapRef}
            className="sf-cinema-wrap"
            style={{ maxHeight: "none" }}
            onMouseMove={resetHideTimer}
            onMouseLeave={() => setShowControls(false)}
          >
            <video
              ref={videoRef}
              className="sf-cinema-video"
              playsInline
              onClick={togglePlay}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onPlaying={() => {
                setIsBuffering(false);
                setIsPlaying(true);
              }}
              onPlay={() => {
                userPausedRef.current = false;
                setIsPlaying(true);
              }}
              onPause={(e) => {
                setIsPlaying(false);
                const v = e.currentTarget;
                if (!v.ended && !userPausedRef.current) {
                  setTimeout(() => {
                    if (v.paused && !v.ended && !userPausedRef.current) v.play().catch(() => {});
                  }, 400);
                }
              }}
              onTimeUpdate={(e) => {
                const raw = e.currentTarget.currentTime;
                const sec = Math.floor(raw);
                if (sec !== lastTimeSecRef.current) {
                  lastTimeSecRef.current = sec;
                  if (timeTextRef.current) timeTextRef.current.textContent = formatClock(sec);
                  if (seekBarRef.current) {
                    if (!(isFinite(duration) && duration > 0)) {
                      seekBarRef.current.max = String(Math.max(sec, 1));
                    }
                    seekBarRef.current.value = String(sec);
                  }
                }
              }}
              onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
            />

            {isBuffering && !playerError && (
              <div className="sf-buffering-overlay">
                <div className="sf-buf-ring">
                  <div className="sf-buf-spinner" />
                  <div className="sf-buf-logo">
                    <span className="sf-logo-sport">TV</span>
                  </div>
                </div>
                <div className="sf-logo" style={{ fontSize: 16 }}>
                  <span className="sf-logo-sport">CINE</span>
                  <span className="sf-logo-flix">LIVE</span>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "rgba(255,255,255,0.78)" }}>
                  Buffering...
                </span>
              </div>
            )}

            {!isBuffering && !playerError && activeChannel && (!isPlaying || showControls) && (
              <button
                className="sf-center-play-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                  resetHideTimer();
                }}
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                ) : (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 3 }}>
                    <polygon points="6,4 20,12 6,20" />
                  </svg>
                )}
              </button>
            )}

            {playerError && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(0,0,0,0.84)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  fontSize: 13,
                  fontWeight: 600,
                  zIndex: 20,
                }}
              >
                <span>{playerError}</span>
                {activeChannel && (
                  <button className="sf-chip active" onClick={() => playUrl(activeChannel.streamUrl)}>
                    Retry
                  </button>
                )}
              </div>
            )}

            <div className={`sf-controls-overlay ${showControls ? "" : "hidden"}`}>
              <div className="sf-ctrl-top">
                <div style={{ fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="sf-live-pill">LIVE</span>
                  <span>{activeChannel?.name || "Select a channel"}</span>
                </div>
              </div>

              <div className="sf-ctrl-bottom">
                <div className="sf-timeline-row">
                  <span ref={timeTextRef} style={{ fontSize: 11, fontWeight: 600, minWidth: 42 }}>0:00</span>
                  <input
                    ref={seekBarRef}
                    type="range"
                    className="sf-seekbar"
                    min={0}
                    max={isFinite(duration) && duration > 0 ? duration : 1}
                    defaultValue={0}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      if (videoRef.current) videoRef.current.currentTime = t;
                      if (timeTextRef.current) timeTextRef.current.textContent = formatClock(t);
                    }}
                  />
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#e50914" }}>● LIVE</span>
                </div>

                <div className="sf-ctrl-bar">
                  <div className="sf-ctrl-left">
                    <button className="sf-icon-btn" onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}>
                      {isPlaying ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="6,4 20,12 6,20" />
                        </svg>
                      )}
                    </button>

                    <button className="sf-icon-btn" onClick={toggleMute} title={isMuted || volume === 0 ? "Unmute" : "Mute"}>
                      {isMuted || volume === 0 ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
                          <line x1="23" y1="9" x2="17" y2="15" />
                          <line x1="17" y1="9" x2="23" y2="15" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                        </svg>
                      )}
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setVolume(val);
                        setIsMuted(val === 0);
                        if (videoRef.current) {
                          videoRef.current.volume = val;
                          videoRef.current.muted = val === 0;
                        }
                      }}
                      style={{ width: 74, accentColor: "#e50914", cursor: "pointer" }}
                    />
                  </div>

                  <div className="sf-ctrl-right">
                    <div className="sf-popup-wrap">
                      <button className="sf-icon-btn" onClick={() => setOpenMenu(openMenu === "audio" ? null : "audio")} title="Audio Track">
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                        </svg>
                      </button>
                      {openMenu === "audio" && (
                        <div className="sf-popup-menu">
                          {audioOptions.length === 0 ? (
                            <div className="sf-popup-item active">Default Audio</div>
                          ) : (
                            audioOptions.map((a) => (
                              <div key={a.id} className={`sf-popup-item ${selectedAudioId === a.id ? "active" : ""}`} onClick={() => handleSelectAudio(a)}>
                                <span>{a.label}</span>
                                {selectedAudioId === a.id && <span>✓</span>}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    <div className="sf-popup-wrap">
                      <button className="sf-icon-btn" onClick={() => setOpenMenu(openMenu === "quality" ? null : "quality")} title="Video Quality">
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="3" />
                          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                        <span className="sf-quality-tag">
                          {selectedQualityId === "auto" ? "Auto" : (qualityOptions.find((q) => q.id === selectedQualityId)?.label || "HD")}
                        </span>
                      </button>
                      {openMenu === "quality" && (
                        <div className="sf-popup-menu">
                          <div className={`sf-popup-item ${selectedQualityId === "auto" ? "active" : ""}`} onClick={() => handleSelectQuality("auto")}>
                            <span>Auto</span>
                            {selectedQualityId === "auto" && <span>✓</span>}
                          </div>
                          {qualityOptions.map((q) => (
                            <div key={q.id} className={`sf-popup-item ${selectedQualityId === q.id ? "active" : ""}`} onClick={() => handleSelectQuality(q.id)}>
                              <span>{q.label}</span>
                              {selectedQualityId === q.id && <span>✓</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button className="sf-icon-btn" onClick={toggleFullscreen} title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
                      {isFullscreen ? (
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                        </svg>
                      ) : (
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Under Player: Stream Sources (S1, S2, S3...) + Add to Favorite + Current Channel Info */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, flexShrink: 0 }}>
            <div className="sf-pills-row" style={{ alignItems: "center" }}>
              {(activeChannel?.streams?.length ? activeChannel.streams : activeChannel?.streamUrl ? [activeChannel.streamUrl] : []).map((stUrl, idx, arr) => (
                <button
                  key={`${activeChannel.id}_s_${idx}`}
                  className={`sf-chip ${activeStreamIdx === idx ? "active" : ""}`}
                  onClick={() => {
                    setActiveStreamIdx(idx);
                    playUrl(stUrl, { streams: arr, idx, autoFallback: false });
                  }}
                >
                  S{idx + 1}
                </button>
              ))}
              {activeChannel && (() => {
                const isFav = isChannelFavorite(activeChannel);
                return (
                  <button
                    className={`sf-chip ${isFav ? "active" : ""}`}
                    onClick={() => toggleFavoriteChannel(activeChannel)}
                    title={isFav ? "Remove from Favorites" : "Add to Favorites"}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill={isFav ? "#e50914" : "none"}
                      stroke={isFav ? "#e50914" : "currentColor"}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                    <span>{isFav ? "Favorited" : "Add to Favorite"}</span>
                  </button>
                );
              })()}
            </div>
            {activeChannel && (
              <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.88)", display: "flex", alignItems: "center", gap: 8 }}>
                <span className="sf-live-pill">LIVE</span>
                <span>{activeChannel.name}</span>
                <span style={{ fontSize: 11.5, opacity: 0.6 }}>· {activeChannel.category}</span>
              </div>
            )}
          </div>

          {/* Under Player: Categories Row */}
          <div className="sf-categories-row" style={{ flexShrink: 0 }}>
            {TV_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                className={`sf-cat-item ${selectedCategory === cat.key ? "active" : ""}`}
                onClick={() => setSelectedCategory(cat.key)}
              >
                <div className="sf-cat-circle">{cat.icon}</div>
                <span className="sf-cat-label">{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* RIGHT SIDE: All Channels Grid (Independent Scroll) */}
        <div
          style={{
            flex: 1,
            minWidth: 320,
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
            paddingRight: 6,
            scrollbarWidth: "thin",
            scrollbarColor: "rgba(255,255,255,0.18) transparent",
          }}
        >
          {loading && currentChannels.length === 0 ? (
            <div className="sf-empty">
              <div style={{ fontSize: 28 }}>📺</div>
              <div>Loading Live TV channels...</div>
            </div>
          ) : filteredChannels.length === 0 ? (
            <div className="sf-empty">
              <div style={{ fontSize: 28 }}>{showFavoritesOnly ? "❤️" : "📡"}</div>
              <div>
                {showFavoritesOnly
                  ? "No favorite channels yet. Play a channel and click 'Add to Favorite' below the player, or right-click any channel."
                  : `No channels found for ${selectedServer === "s1" ? "Server 1" : "Server 2"}.`}
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
                gap: 14,
                alignContent: "start",
              }}
            >
              {filteredChannels.map((ch) => (
                <TvChannelCard
                  key={ch.id}
                  ch={ch}
                  active={activeChannel?.id === ch.id}
                  isFav={isChannelFavorite(ch)}
                  onClick={() => handleOpenChannel(ch)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const menuW = 200;
                    const menuH = 92;
                    const x = Math.min(e.clientX, window.innerWidth - menuW - 12);
                    const y = Math.min(e.clientY, window.innerHeight - menuH - 12);
                    setCtxMenu({ x, y, channel: ch });
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {ctxMenu && (() => {
        const isFav = isChannelFavorite(ctxMenu.channel);
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: ctxMenu.y,
              left: ctxMenu.x,
              zIndex: 99999,
              minWidth: 196,
              background: "#16161b",
              border: "1px solid rgba(255,255,255,0.16)",
              borderRadius: 10,
              padding: 6,
              boxShadow: "0 14px 36px rgba(0,0,0,0.75)",
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "rgba(255,255,255,0.5)",
                padding: "4px 10px 6px",
                borderBottom: "1px solid rgba(255,255,255,0.08)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: 210,
              }}
            >
              {ctxMenu.channel.name}
            </div>
            <button
              type="button"
              onClick={() => {
                const target = ctxMenu.channel;
                setCtxMenu(null);
                handleOpenChannel(target);
              }}
              style={{
                background: "transparent",
                border: "none",
                color: "#fff",
                textAlign: "left",
                padding: "8px 10px",
                borderRadius: 6,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              Play Channel
            </button>
            <button
              type="button"
              onClick={() => {
                const target = ctxMenu.channel;
                setCtxMenu(null);
                if (isFav) removeFavoriteChannel(target);
                else toggleFavoriteChannel(target);
              }}
              style={{
                background: "transparent",
                border: "none",
                color: isFav ? "#ff5c66" : "#fff",
                textAlign: "left",
                padding: "8px 10px",
                borderRadius: 6,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(229,9,20,0.16)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              {isFav ? "Remove from Favorites" : "Add to Favorites"}
            </button>
          </div>
        );
      })()}
    </div>
  );
}

const TvChannelCard = memo(function TvChannelCard({ ch, active, isFav, onClick, onContextMenu }) {
  const [imgErr, setImgErr] = useState(false);
  useEffect(() => { setImgErr(false); }, [ch.logoUrl]);

  return (
    <div
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        cursor: "pointer",
        textAlign: "center",
        padding: "4px 2px",
      }}
    >
      {isFav && (
        <span
          title="Favorite Channel"
          style={{
            position: "absolute",
            top: 4,
            right: 10,
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "rgba(18,18,22,0.92)",
            border: "1px solid rgba(229,9,20,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2,
          }}
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="#e50914">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </svg>
        </span>
      )}
      {ch.logoUrl && !imgErr ? (
        <img
          src={ch.logoUrl}
          alt={ch.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          style={{
            width: 70,
            height: 70,
            borderRadius: "50%",
            objectFit: "contain",
            background: "#ffffff",
            padding: 6,
            boxSizing: "border-box",
            border: active ? "2px solid #e50914" : "2px solid transparent",
            boxShadow: active ? "0 0 12px rgba(229,9,20,0.45)" : "none",
          }}
          onError={() => setImgErr(true)}
        />
      ) : (
        <div
          style={{
            width: 70,
            height: 70,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 26,
            border: active ? "2px solid #e50914" : "1px solid rgba(255,255,255,0.12)",
          }}
        >
          📺
        </div>
      )}
      <div
        style={{
          fontSize: 11,
          fontWeight: active ? 700 : 600,
          color: active ? "#ff4d56" : "rgba(255,255,255,0.9)",
          lineHeight: 1.25,
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {ch.name}
      </div>
    </div>
  );
});
