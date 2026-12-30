import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import Hls from "hls.js";
import { showAdForSection } from "../utils/adManager";
import "../styles/sports.css";

const DEFAULT_SERVERS = [
  { id: "server1", label: "S1", name: "Primary", enabled: true, order: 1 },
  { id: "server3", label: "S2", name: "Cricfy", enabled: true, order: 2 },
  { id: "server4", label: "S3", name: "SportzX", enabled: true, order: 3 },
  { id: "server5", label: "S4", name: "Krira TV", enabled: true, order: 4 },
];

const SPORT_CATEGORIES = [
  { key: "All", label: "All", icon: "🏆" },
  { key: "Football", label: "Football", icon: "⚽" },
  { key: "Cricket", label: "Cricket", icon: "🏏" },
  { key: "NBA", label: "NBA", icon: "🏀" },
  { key: "Tennis", label: "Tennis", icon: "🎾" },
  { key: "Motorsport", label: "Motorsport", icon: "🏎️" },
  { key: "Other", label: "Other", icon: "🏅" },
];

const STATUS_FILTERS = ["All", "Live Now", "Upcoming", "Match End"];

const ENDED_TEXT_RE = /^(FT|AET|PEN|FULL\s*TIME|ENDED|FINISHED|STUMPS|POST)$/i;
const ENDED_PHRASE_RE = /\b(won|drawn|tied|abandoned|no result|cancelled|canceled|match ended|match over)\b/i;
const LIVE_ELAPSED_RE = /^(\d{1,3}['+\d]*|HT|1H|2H|ET|BT|INT|LIVE|IN\s*PROGRESS)$/i;

const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseMatchStartMs(dateStr, timeStr) {
  const dRaw = String(dateStr || "").trim();
  const tRaw = String(timeStr || "").trim();
  if (!dRaw) return 0;

  const now = new Date();
  let year = now.getFullYear();
  let month = -1;
  let day = -1;

  const iso = dRaw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]) - 1;
    day = Number(iso[3]);
  } else {
    const dm = dRaw.match(/(\d{1,2})\s+([a-zA-Z]{3,})(?:\s+(\d{4}))?/);
    if (dm) {
      day = Number(dm[1]);
      month = MONTH_MAP[dm[2].slice(0, 3).toLowerCase()] ?? -1;
      if (dm[3]) year = Number(dm[3]);
    }
  }
  if (month < 0 || day < 1) return 0;

  // Handle Dec <-> Jan year boundary
  if (!/\d{4}/.test(dRaw)) {
    if (now.getMonth() === 11 && month === 0) year += 1;
    else if (now.getMonth() === 0 && month === 11) year -= 1;
  }

  let hour = 23;
  let min = 59;
  const tm = tRaw.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (tm) {
    hour = Number(tm[1]);
    min = Number(tm[2]);
    const ampm = (tm[3] || "").toUpperCase();
    if (ampm === "PM" && hour < 12) hour += 12;
    else if (ampm === "AM" && hour === 12) hour = 0;
  } else if (/live/i.test(tRaw)) {
    return 0;
  }

  // API times are in BST (Bangladesh Standard Time = UTC+6) when labeled BST
  if (/\bBST\b/i.test(tRaw)) {
    return Date.UTC(year, month, day, hour - 6, min, 0, 0);
  }
  return new Date(year, month, day, hour, min, 0, 0).getTime();
}

function isMatchEnded(m) {
  if (!m) return false;
  const st = String(m.status || "").trim().toLowerCase();
  if (st === "ended" || st === "completed" || st === "finished" || st === "post" || st === "ft" || st === "match end") {
    return true;
  }
  const el = String(m.elapsed || "").trim();
  const sTxt = String(m.statusText || "").trim();
  const tm = String(m.time || "").trim();
  if (ENDED_TEXT_RE.test(el) || ENDED_TEXT_RE.test(sTxt) || ENDED_TEXT_RE.test(tm)) return true;
  if (ENDED_PHRASE_RE.test(el) || ENDED_PHRASE_RE.test(sTxt) || ENDED_PHRASE_RE.test(tm)) return true;

  // If the match is not currently live and its scheduled start time was > 3.5 hours ago, treat as ended
  if (!m.isLive && !LIVE_ELAPSED_RE.test(el)) {
    const startMs = m.startTimeMs || parseMatchStartMs(m.date, m.time);
    if (startMs > 0 && Date.now() - startMs > 3.5 * 3600 * 1000) {
      return true;
    }
  }
  return false;
}

function formatShortDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/^\d{4}-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mName = months[Number(m[1]) - 1] || "";
    return mName ? `${Number(m[2])} ${mName}` : s;
  }
  return s.replace(/\s*\d{4}$/, "").trim();
}

function formatClock(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

const SCORE_NOISE_WORDS = new Set([
  "u17", "u19", "u20", "u21", "u23", "fc", "cf", "sc", "ac", "wfc",
  "club", "city", "united", "town", "de", "and", "al", "el", "the", "women", "youth",
]);

function cleanStr(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function getCoreWords(str) {
  return cleanStr(str).split(" ").filter((w) => w.length > 2 && !SCORE_NOISE_WORDS.has(w));
}

function wordsMatch(teamA, teamB) {
  if (!teamA || !teamB) return false;
  const wordsA = getCoreWords(teamA);
  const wordsB = getCoreWords(teamB);
  if (wordsA.length === 0 || wordsB.length === 0) {
    const rawA = cleanStr(teamA);
    const rawB = cleanStr(teamB);
    return rawA.length > 2 && rawB.length > 2 && (rawA.includes(rawB) || rawB.includes(rawA));
  }
  return wordsA.some((wa) =>
    wordsB.some((wb) => wa === wb || (wa.length > 3 && (wb.includes(wa) || wa.includes(wb))))
  );
}

function findScoreForMatch(m, scores) {
  if (!scores || scores.length === 0) return null;
  const t1 = m.teamAName;
  const t2 = m.teamBName;
  const title = m.title;
  const cTitle = cleanStr(title);

  for (const sc of scores) {
    const h = sc.home;
    const a = sc.away;
    if (!h || !a) continue;
    const cH = cleanStr(h);
    const cA = cleanStr(a);

    const hMatch = cTitle.includes(cH) || wordsMatch(t1, h) || wordsMatch(title, h);
    const aMatch = cTitle.includes(cA) || wordsMatch(t2, a) || wordsMatch(title, a);
    if (hMatch && aMatch) return sc;

    const invH = cTitle.includes(cA) || wordsMatch(t1, a);
    const invA = cTitle.includes(cH) || wordsMatch(t2, h);
    if (invH && invA) {
      return { ...sc, homeScore: sc.awayScore, awayScore: sc.homeScore };
    }
  }

  // Fallback for Cricket cards whose title/teams are just the league name (e.g. "ILT T20")
  if (String(m.sport || "").toLowerCase().includes("cricket")) {
    const cLeague = cleanStr(m.league);
    const cBoth = `${cLeague} ${cTitle}`;
    for (const sc of scores) {
      if (!sc.isCricket || !sc.league) continue;
      const cSeries = cleanStr(sc.league).replace(/\b20\d{2}\b/g, "").trim();
      if (cSeries.length > 4 && (cBoth.includes(cSeries) || cSeries.includes(cLeague))) {
        return sc;
      }
    }
  }
  return null;
}

async function fetchLiveScores() {
  return [];
}

function enrichMatchesWithScores(list, scores) {
  if (!scores || scores.length === 0) return list;
  const enriched = list.map((match) => {
    const sc = findScoreForMatch(match, scores);
    if (!sc) return match;
    const el = String(sc.elapsed || "").trim();
    const sTxt = String(sc.statusText || "").trim();
    const isEndedScore =
      ENDED_TEXT_RE.test(el) ||
      ENDED_PHRASE_RE.test(el) ||
      ENDED_TEXT_RE.test(sTxt) ||
      ENDED_PHRASE_RE.test(sTxt);
    const isLiveScore = !isEndedScore && LIVE_ELAPSED_RE.test(el);
    const isGenericTeams =
      cleanStr(match.teamAName) === cleanStr(match.teamBName) ||
      cleanStr(match.teamAName) === cleanStr(match.league);
    return {
      ...match,
      teamAName: isGenericTeams && sc.home ? sc.home : match.teamAName,
      teamBName: isGenericTeams && sc.away ? sc.away : match.teamBName,
      homeScore: sc.homeScore !== "" ? sc.homeScore : match.homeScore,
      awayScore: sc.awayScore !== "" ? sc.awayScore : match.awayScore,
      elapsed: el || match.elapsed,
      statusText: sc.statusText || match.statusText || "",
      events: sc.events?.length ? sc.events : match.events,
      cricbuzzMatchId: sc.cricbuzzMatchId || match.cricbuzzMatchId || "",
      status: isEndedScore ? "ended" : (isLiveScore ? "live" : match.status),
      isLive: isEndedScore ? false : (isLiveScore ? true : match.isLive),
    };
  });

  const existingTitles = enriched.map((m) => cleanStr(m.title));
  const endedExtras = [];
  scores.forEach((sc, idx) => {
    const el = String(sc.elapsed || "").trim();
    const isEndedScore = /^(FT|AET|PEN)$/i.test(el) || / won|drawn|tied/i.test(el);
    if (!isEndedScore) return;
    const cH = cleanStr(sc.home);
    const cA = cleanStr(sc.away);
    if (existingTitles.some((t) => t.includes(cH) && t.includes(cA))) return;
    const isCric = sc.homeScore.includes("/") || sc.awayScore.includes("/") || / won/i.test(el);
    endedExtras.push({
      id: `ended_${idx}_${sc.home}`,
      title: `${sc.home} vs ${sc.away}`,
      league: sc.league || (isCric ? "Cricket" : "Football"),
      leagueLogo: sc.leagueLogo,
      sport: isCric ? "Cricket" : "Football",
      poster: null,
      time: el,
      date: "Recent",
      status: "ended",
      isLive: false,
      teamAName: sc.home,
      teamALogo: sc.homeLogo,
      teamBName: sc.away,
      teamBLogo: sc.awayLogo,
      homeScore: sc.homeScore,
      awayScore: sc.awayScore,
      elapsed: el,
      isPinned: false,
      links: "",
      originalId: "",
      cricbuzzMatchId: sc.cricbuzzMatchId || "",
      events: sc.events || [],
      streams: [],
    });
  });

  return [...enriched, ...endedExtras.slice(0, 20)];
}

function normalizeMatch(raw, serverId) {
  const statusStr = String(raw.status || "").toLowerCase();
  const timeVal = String(raw.time || raw.startTime || "");
  const dateVal = String(raw.date || "");
  const startTimeMs = parseMatchStartMs(dateVal, timeVal);
  const initialLive = Boolean(raw.isLive || raw.live || statusStr === "live" || LIVE_ELAPSED_RE.test(String(raw.elapsed || "").trim()));
  const endedInitial = isMatchEnded({
    status: statusStr,
    elapsed: raw.elapsed,
    statusText: raw.statusText,
    time: timeVal,
    date: dateVal,
    startTimeMs,
    isLive: initialLive,
  });
  const isLive = !endedInitial && initialLive;
  const tA = raw.teams?.teamA || {};
  const tB = raw.teams?.teamB || {};
  const rawTitle = String(raw.title || "").trim();
  const vsParts = rawTitle.split(/\s+(?:vs?\.?)\s+/i);

  const teamAName = String(
    tA.name || raw.teamAName || raw.homeTeam || raw.home || raw.team1 || (vsParts.length >= 2 ? vsParts[0].trim() : rawTitle || "Team A")
  );
  const teamBName = String(
    tB.name || raw.teamBName || raw.awayTeam || raw.away || raw.team2 || (vsParts.length >= 2 ? vsParts[1].trim() : "Opponent")
  );

  const streams = Array.isArray(raw.streams)
    ? raw.streams.map((st, idx) => ({
        id: String(st.id || `${raw.id || "m"}_st_${idx}`),
        name: String(st.name || st.title || st.channelName || `Stream ${idx + 1}`),
        url: String(st.url || st.streamUrl || "").trim(),
        type: String(st.type || (String(st.url || "").includes(".mpd") ? "DASH" : "HLS")).toUpperCase(),
        keyId: String(st.keyId || st.kid || "").trim(),
        key: String(st.key || "").trim(),
        blob: String(st.blob || "").trim(),
      }))
    : [];

  return {
    id: String(raw.id || raw._id || `${serverId}_${Math.random()}`),
    title: rawTitle || `${teamAName} vs ${teamBName}`,
    league: String(raw.league || raw.tournament || raw.sport || "Live Sports"),
    leagueLogo: raw.leagueLogo || raw.poster || null,
    sport: String(raw.sport || raw.category || "Sports"),
    poster: raw.poster || null,
    time: timeVal,
    date: dateVal,
    startTimeMs,
    status: endedInitial ? "ended" : (statusStr || (isLive ? "live" : "upcoming")),
    isLive,
    teamAName,
    teamALogo: tA.logo || raw.teamALogo || raw.homeLogo || null,
    teamBName,
    teamBLogo: tB.logo || raw.teamBLogo || raw.awayLogo || null,
    homeScore: raw.homeScore ?? null,
    awayScore: raw.awayScore ?? null,
    elapsed: raw.elapsed || null,
    isPinned: Boolean(raw.isPinned || raw.pinned),
    links: String(raw.links || ""),
    originalId: String(raw.originalId || ""),
    cricbuzzMatchId: String(raw.cricbuzzMatchId || ""),
    events: Array.isArray(raw.events) ? raw.events : [],
    streams,
  };
}

function getEndpointForServer() {
  return "";
}

export default function SportsPage() {
  const [servers, setServers] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("cineflix_sports_servers_v1") || "null");
      if (Array.isArray(cached?.servers) && cached.servers.length > 0) return cached.servers;
    } catch {}
    return DEFAULT_SERVERS;
  });
  const [selectedServer, setSelectedServer] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("cineflix_sports_servers_v1") || "null");
      if (cached?.defaultServer) return cached.defaultServer;
    } catch {}
    return "server1";
  });
  const [matchesByServer, setMatchesByServer] = useState(() => {
    const map = {};
    try {
      const cached = JSON.parse(localStorage.getItem("cineflix_sports_matches_v2") || "null");
      // Only hydrate from localStorage if fresher than 2 minutes so yesterday's live matches never freeze on screen
      if (cached && cached._ts && Date.now() - cached._ts < 120000 && cached.data) {
        Object.assign(map, cached.data);
      }
    } catch {}
    try {
      const rawCache = JSON.parse(localStorage.getItem("cineflix_sports_raw_v1") || "null");
      if (rawCache?.srvId && rawCache?.ts && Date.now() - rawCache.ts < 120000 && Array.isArray(rawCache.raw) && !map[rawCache.srvId]?.length) {
        map[rawCache.srvId] = rawCache.raw
          .map((item) => normalizeMatch(item, rawCache.srvId))
          .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || Number(b.isLive) - Number(a.isLive));
      }
    } catch {}
    return map;
  });
  const [loading, setLoading] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("cineflix_sports_matches_v2") || "null");
      const rawCache = JSON.parse(localStorage.getItem("cineflix_sports_raw_v1") || "null");
      const hasFreshV2 = cached && cached._ts && Date.now() - cached._ts < 120000 && cached.data && Object.keys(cached.data).length > 0;
      const hasFreshRaw = rawCache && rawCache.ts && Date.now() - rawCache.ts < 120000 && rawCache.raw?.length > 0;
      return !hasFreshV2 && !hasFreshRaw;
    } catch {
      return true;
    }
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");

  // Dedicated Player Page State
  const [activeMatch, setActiveMatch] = useState(null);
  const [activeStreams, setActiveStreams] = useState([]);
  const [activeStreamIdx, setActiveStreamIdx] = useState(0);
  const [playerError, setPlayerError] = useState("");
  const [resolvingStream, setResolvingStream] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);

  // Player controls state
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Tracks (Quality & Audio)
  const [qualityOptions, setQualityOptions] = useState([]);
  const [selectedQualityId, setSelectedQualityId] = useState("auto");
  const [audioOptions, setAudioOptions] = useState([]);
  const [selectedAudioId, setSelectedAudioId] = useState("auto");
  const [openMenu, setOpenMenu] = useState(null); // 'quality' | 'audio' | null

  const scoresCacheRef = useRef([]);
  const userPausedRef = useRef(false);
  const playGenRef = useRef(0);
  const activeMatchRef = useRef(null);
  activeMatchRef.current = activeMatch;
  const timeTextRef = useRef(null);
  const seekBarRef = useRef(null);
  const lastTimeSecRef = useRef(-1);

  const videoRef = useRef(null);
  const playerWrapRef = useRef(null);
  const hlsRef = useRef(null);
  const shakaRef = useRef(null);
  const hideTimerRef = useRef(null);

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

  const userSelectedServerRef = useRef(false);
  const serversRef = useRef(servers);
  serversRef.current = servers;
  const matchesByServerRef = useRef(matchesByServer);
  matchesByServerRef.current = matchesByServer;
  const serverFetchedAtRef = useRef({});
  const fetchSeqRef = useRef(0);

  // Live server config sync disabled (external sports API removed)
  const syncServerConfig = useCallback(async () => null, []);

  useEffect(() => {
    syncServerConfig();
    const iv = setInterval(() => {
      if (!activeMatchRef.current) syncServerConfig();
    }, 15000);
    const onFocus = () => {
      if (!activeMatchRef.current) syncServerConfig();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(iv);
      window.removeEventListener("focus", onFocus);
    };
  }, [syncServerConfig]);

  const loadMatches = useCallback(async (srvId, force = false) => {
    const seq = ++fetchSeqRef.current;
    const existing = matchesByServerRef.current[srvId];
    const lastFetchedAt = serverFetchedAtRef.current[srvId] || 0;
    const isFresh = Date.now() - lastFetchedAt < 45000;
    if (!force && existing?.length > 0 && isFresh) {
      if (scoresCacheRef.current.length > 0) {
        setMatchesByServer((prev) => {
          const cur = prev[srvId];
          if (!cur || cur.length === 0) return prev;
          return { ...prev, [srvId]: enrichMatchesWithScores(cur, scoresCacheRef.current) };
        });
      }
      setLoading(false);
      return;
    }
    if (!existing?.length) setLoading(true);
    serverFetchedAtRef.current[srvId] = Date.now();
    setMatchesByServer((prev) => ({ ...prev, [srvId]: prev[srvId] || [] }));
    if (seq === fetchSeqRef.current) setLoading(false);

    // 2. Fetch live scores in background without blocking UI
    if (force || scoresCacheRef.current.length === 0) {
      fetchLiveScores().then((fresh) => {
        if (!fresh || fresh.length === 0) return;
        scoresCacheRef.current = fresh;
        setMatchesByServer((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(next)) {
            if (Array.isArray(next[key]) && next[key].length > 0) {
              next[key] = enrichMatchesWithScores(next[key], fresh);
            }
          }
          return next;
        });
        setActiveMatch((prev) => {
          if (!prev) return prev;
          const [updated] = enrichMatchesWithScores([prev], fresh);
          return updated || prev;
        });
      }).catch(() => {});
    }
  }, []);

  // Background server preload disabled (external sports API removed)
  useEffect(() => {}, [servers, selectedServer]);

  useEffect(() => {
    loadMatches(selectedServer, false);
  }, [selectedServer]);

  // Auto-sync live scores every 20 seconds (Sports Homepage only — paused while player is open)
  useEffect(() => {
    const iv = setInterval(async () => {
      if (activeMatchRef.current) return;
      const fresh = await fetchLiveScores();
      if (!fresh || fresh.length === 0) return;
      scoresCacheRef.current = fresh;
      setMatchesByServer((prev) => {
        const cur = prev[selectedServer];
        if (!Array.isArray(cur) || cur.length === 0) return prev;
        return { ...prev, [selectedServer]: enrichMatchesWithScores(cur, fresh) };
      });
    }, 20000);
    return () => clearInterval(iv);
  }, [selectedServer]);

  const currentMatches = matchesByServer[selectedServer] || [];

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentMatches.filter((m) => {
      if (q) {
        const hay = `${m.title} ${m.league} ${m.sport} ${m.teamAName} ${m.teamBName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedSport !== "All") {
        const sp = `${m.sport} ${m.league}`.toLowerCase();
        if (selectedSport === "Other") {
          if (["football", "soccer", "cricket", "nba", "basketball", "tennis", "motorsport", "f1"].some((k) => sp.includes(k))) {
            return false;
          }
        } else if (selectedSport === "Football") {
          if (!sp.includes("football") && !sp.includes("soccer")) return false;
        } else if (selectedSport === "NBA") {
          if (!sp.includes("nba") && !sp.includes("basketball")) return false;
        } else if (!sp.includes(selectedSport.toLowerCase())) {
          return false;
        }
      }
      const ended = isMatchEnded(m);
      if (selectedStatus === "All") {
        // Sports Home ("All") only shows active Live & Upcoming matches; ended matches live in "Match End"
        if (ended) return false;
      } else if (selectedStatus === "Live Now") {
        if (!m.isLive || ended) return false;
      } else if (selectedStatus === "Upcoming") {
        if (m.isLive || ended) return false;
      } else if (selectedStatus === "Match End") {
        if (!ended) return false;
      }
      return true;
    });
  }, [currentMatches, searchQuery, selectedSport, selectedStatus]);

  const destroyPlayers = useCallback(async () => {
    if (hlsRef.current) {
      try { hlsRef.current.destroy(); } catch {}
      hlsRef.current = null;
    }
    if (shakaRef.current) {
      const oldShaka = shakaRef.current;
      shakaRef.current = null;
      try { await oldShaka.destroy(); } catch {}
    }
    const v = videoRef.current;
    if (v) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
    setQualityOptions([]);
    setAudioOptions([]);
    setSelectedQualityId("auto");
    setSelectedAudioId("auto");
  }, []);

  useEffect(() => {
    return () => { destroyPlayers(); };
  }, [destroyPlayers]);

  const playStreamObj = useCallback(async (streamObj) => {
    if (!streamObj) return;
    const gen = ++playGenRef.current;
    setPlayerError("");
    let finalUrl = streamObj.url;
    let keyId = streamObj.keyId;
    let key = streamObj.key;

    if (!finalUrl && streamObj.blob) {
      setPlayerError("Stream URL unavailable for this channel.");
      return;
    }
    if (playGenRef.current !== gen) return;

    if (!finalUrl) {
      setPlayerError("Stream URL unavailable for this channel.");
      return;
    }

    const customHeaders = {};
    if (finalUrl.includes("|")) {
      const parts = finalUrl.split("|");
      finalUrl = parts[0].replace(/\?$/, "").trim();
      const hdrStr = parts.slice(1).join("|");
      hdrStr.split("&").forEach((kv) => {
        const eqIdx = kv.indexOf("=");
        if (eqIdx > 0) {
          const k = decodeURIComponent(kv.slice(0, eqIdx).trim());
          const v = decodeURIComponent(kv.slice(eqIdx + 1).trim());
          if (k && v) customHeaders[k] = v;
        }
      });
    }
    try {
      const parsedHost = new URL(finalUrl).hostname;
      if (window.electron?.setSportsStreamHeaders) {
        await window.electron.setSportsStreamHeaders({
          host: Object.keys(customHeaders).length > 0 ? parsedHost : "",
          headers: customHeaders,
        });
      }
    } catch {}

    const video = videoRef.current;
    if (!video) return;
    await destroyPlayers();
    if (playGenRef.current !== gen) return;

    const lowerUrl = finalUrl.toLowerCase();
    const isHlsUrl = lowerUrl.includes(".m3u8");
    const isDash = !isHlsUrl && (lowerUrl.includes(".mpd") || streamObj.type === "DASH" || (keyId && key));
    if (isDash && window.shaka) {
      try {
        setIsBuffering(true);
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
            retryParameters: {
              maxAttempts: 6,
              baseDelay: 400,
              backoffFactor: 1.5,
              timeout: 10000,
            },
          },
          manifest: {
            dash: {
              autoCorrectDrift: true,
              ignoreSuggestedPresentationDelay: true,
              defaultPresentationDelay: 14,
            },
            retryParameters: {
              maxAttempts: 4,
              baseDelay: 400,
              backoffFactor: 1.5,
              timeout: 10000,
            },
          },
          abr: {
            enabled: true,
            defaultBandwidthEstimate: 600000,
            switchInterval: 3,
          },
        };

        if (keyId && key) {
          shakaConfig.drm = {
            clearKeys: {
              [keyId.replace(/-/g, "").toLowerCase()]: key.replace(/-/g, "").toLowerCase(),
            },
          };
        }

        player.configure(shakaConfig);

        player.addEventListener("buffering", (ev) => {
          setIsBuffering(Boolean(ev.buffering));
        });

        let dashRetries = 0;
        let lastRetryTs = 0;
        player.addEventListener("error", (ev) => {
          if (shakaRef.current !== player) return;
          const detail = ev?.detail;
          // severity 1 = warning, ignore
          if (detail?.severity === 1) return;
          const status = Array.isArray(detail?.data) ? Number(detail.data[1]) : 0;

          // Error 1001 = HTTP network error fetching a segment/manifest
          // Always retry it (up to 4 times), never show it as a fatal error overlay
          if (detail?.code === 1001) {
            const now = Date.now();
            if (now - lastRetryTs > 1500 && dashRetries < 4) {
              lastRetryTs = now;
              dashRetries++;
              try { player.retryStreaming(); } catch {}
            } else if (dashRetries >= 4) {
              // Only show error after 4 consecutive 1001 failures
              setIsBuffering(false);
              setPlayerError("Stream unavailable. Try another channel.");
            }
            return;
          }

          // Fatal auth / DRM / not-found errors — show immediately
          const isFatalAuthOrDrm =
            (detail?.code && detail.code >= 6000 && detail.code < 7000) ||
            status === 401 || status === 403 || status === 404 || status === 410 ||
            detail?.code === 6007 || detail?.code === 6008;
          if (!isFatalAuthOrDrm && ++dashRetries <= 2) {
            try {
              player.retryStreaming();
              return;
            } catch {}
          }
          setIsBuffering(false);
          setPlayerError(`DASH error: ${detail?.message || detail?.code || "Stream unavailable"}`);
        });

        await player.load(finalUrl);
        if (playGenRef.current !== gen || shakaRef.current !== player) return;
        const variants = player.getVariantTracks() || [];
        const uniqueQualities = [];
        const seenH = new Set();
        variants
          .filter((v) => v.height)
          .sort((a, b) => (b.height || 0) - (a.height || 0))
          .forEach((v) => {
            if (!seenH.has(v.height)) {
              seenH.add(v.height);
              uniqueQualities.push({ id: v.id, height: v.height, label: `${v.height}p` });
            }
          });
        setQualityOptions(uniqueQualities);

        const langs = player.getAudioLanguagesAndRoles() || [];
        setAudioOptions(
          langs.map((l, i) => ({
            id: `${l.language}_${l.role || ""}_${i}`,
            language: l.language,
            role: l.role,
            label: (l.language || "Audio").toUpperCase(),
          }))
        );

        try {
          await video.play();
        } catch {
          video.muted = true;
          setIsMuted(true);
          try { await video.play(); } catch {}
        }
        setIsBuffering(false);
        return;
      } catch (err) {
        if (playGenRef.current !== gen) return;
        setIsBuffering(false);
        // Don't show error if it's a stale-player abort (normal on channel switch)
        const msg = err?.message || "";
        if (msg.includes("LOAD_INTERRUPTED") || msg.includes("destroy") || msg.includes("detach")) return;
        setPlayerError(`DASH playback error: ${err?.message || "Stream unavailable"}`);
        return;
      }
    }

    if (Hls.isSupported() && !isDash) {
      setIsBuffering(true);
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
        const lvls = (data.levels || [])
          .map((l, idx) => ({ id: idx, height: l.height || 0, label: l.height ? `${l.height}p` : `Level ${idx + 1}` }))
          .sort((a, b) => b.height - a.height);
        setQualityOptions(lvls);
        setIsBuffering(false);
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, data) => {
        const tracks = (data.audioTracks || []).map((t, idx) => ({
          id: idx,
          label: t.name || t.lang?.toUpperCase() || `Audio ${idx + 1}`,
        }));
        setAudioOptions(tracks);
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setIsBuffering(false);
          setPlayerError("Stream failed to load. Try another channel.");
        }
      });
    } else {
      video.src = finalUrl;
      video.play().catch(() => {});
    }
  }, [destroyPlayers]);

  const handleOpenMatch = useCallback((match, streamIdx = 0) => {
    showAdForSection("sports", async () => {
      setActiveMatch(match);
      setPlayerError("");
      resetHideTimer();
      let stList = match.streams || [];
      setActiveStreams(stList);
      const safeIdx = Math.min(streamIdx, Math.max(0, stList.length - 1));
      setActiveStreamIdx(safeIdx);
      if (stList[safeIdx]) {
        setTimeout(() => playStreamObj(stList[safeIdx]), 80);
      } else {
        setPlayerError("No streams available for this match yet.");
      }
    });
  }, [playStreamObj, resetHideTimer]);

  const handleSelectQuality = (qId) => {
    setSelectedQualityId(qId);
    setOpenMenu(null);
    if (shakaRef.current) {
      if (qId === "auto") {
        shakaRef.current.configure({ abr: { enabled: true } });
      } else {
        shakaRef.current.configure({ abr: { enabled: false } });
        const tracks = shakaRef.current.getVariantTracks() || [];
        const chosen = qualityOptions.find((q) => q.id === qId);
        const track =
          tracks.find((t) => t.id === qId) ||
          (chosen ? tracks.find((t) => t.height === chosen.height) : null);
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
    if (shakaRef.current) {
      shakaRef.current.selectAudioLanguage(aOpt.language, aOpt.role || "");
    } else if (hlsRef.current) {
      hlsRef.current.audioTrack = Number(aOpt.id);
    }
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

  // ── Render Dedicated Full-Page Player View ────────────────────────────────
  if (activeMatch) {
    const otherMatches = currentMatches
      .filter((m) => m.id !== activeMatch.id && !isMatchEnded(m))
      .sort((a, b) => Number(b.isLive) - Number(a.isLive))
      .slice(0, 12);

    return (
      <div className="sf-player-page">
        <div className="sf-player-nav">
          <button
            className="sf-back-btn"
            onClick={() => {
              destroyPlayers();
              setActiveMatch(null);
            }}
          >
            ← Back to Sports
          </button>
          <div style={{ fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
            {activeMatch.isLive && <span className="sf-live-pill">LIVE</span>}
            <span>{activeMatch.title}</span>
          </div>
          <div className="sf-logo" style={{ fontSize: 18 }}>
            <span className="sf-logo-sport">SPORT</span>
            <span className="sf-logo-flix">FLIX</span>
          </div>
        </div>

        {/* Cinema Video Player (Shaka DASH/MPD + Hls.js) */}
        <div
          ref={playerWrapRef}
          className="sf-cinema-wrap"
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
              setPlayerError("");
            }}
            onPlay={() => {
              userPausedRef.current = false;
              setIsPlaying(true);
            }}
            onPause={(e) => {
              setIsPlaying(false);
              const v = e.currentTarget;
              if (!v.ended && !userPausedRef.current && !playerError) {
                setTimeout(() => {
                  if (v.paused && !v.ended && !userPausedRef.current) {
                    v.play().catch(() => {});
                  }
                }, 400);
              }
            }}
            onTimeUpdate={(e) => {
              const t = Math.floor(e.currentTarget.currentTime);
              if (t !== lastTimeSecRef.current) {
                lastTimeSecRef.current = t;
                if (timeTextRef.current) timeTextRef.current.textContent = formatClock(t);
                if (seekBarRef.current) {
                  if (!(isFinite(duration) && duration > 0)) {
                    seekBarRef.current.max = String(Math.max(t, 1));
                  }
                  seekBarRef.current.value = String(t);
                }
              }
            }}
            onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
          />

          {/* Centered Buffering / Loading Logo */}
          {(isBuffering || resolvingStream) && !playerError && (
            <div className="sf-buffering-overlay">
              <div className="sf-buf-ring">
                <div className="sf-buf-spinner" />
                <div className="sf-buf-logo">
                  <span className="sf-logo-sport">SF</span>
                </div>
              </div>
              <div className="sf-logo" style={{ fontSize: 16 }}>
                <span className="sf-logo-sport">SPORT</span>
                <span className="sf-logo-flix">FLIX</span>
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "rgba(255,255,255,0.78)" }}>
                {resolvingStream ? "Resolving stream..." : "Buffering..."}
              </span>
            </div>
          )}

          {/* Centered Middle Play / Pause Button */}
          {!isBuffering && !resolvingStream && !playerError && (!isPlaying || showControls) && (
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
              {activeStreams[activeStreamIdx] && (
                <button className="sf-chip active" onClick={() => playStreamObj(activeStreams[activeStreamIdx])}>
                  Retry
                </button>
              )}
            </div>
          )}

          <div className={`sf-controls-overlay ${showControls ? "" : "hidden"}`}>
            <div className="sf-ctrl-top">
              <div style={{ fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                {activeMatch.isLive && <span className="sf-live-pill">LIVE</span>}
                <span>{activeMatch.title}</span>
              </div>
            </div>

            <div className="sf-ctrl-bottom">
              {/* Timeline / Seekbar */}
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
                <span style={{ fontSize: 11, fontWeight: 700, color: activeMatch.isLive ? "#e50914" : "#fff" }}>
                  {activeMatch.isLive ? "● LIVE" : formatClock(duration)}
                </span>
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
                  {/* Audio Track Selector */}
                  <div className="sf-popup-wrap">
                    <button
                      className="sf-icon-btn"
                      onClick={() => setOpenMenu(openMenu === "audio" ? null : "audio")}
                      title="Audio Track"
                    >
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
                            <div
                              key={a.id}
                              className={`sf-popup-item ${selectedAudioId === a.id ? "active" : ""}`}
                              onClick={() => handleSelectAudio(a)}
                            >
                              <span>{a.label}</span>
                              {selectedAudioId === a.id && <span>✓</span>}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quality Selector */}
                  <div className="sf-popup-wrap">
                    <button
                      className="sf-icon-btn"
                      onClick={() => setOpenMenu(openMenu === "quality" ? null : "quality")}
                      title="Video Quality"
                    >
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
                        <div
                          className={`sf-popup-item ${selectedQualityId === "auto" ? "active" : ""}`}
                          onClick={() => handleSelectQuality("auto")}
                        >
                          <span>Auto</span>
                          {selectedQualityId === "auto" && <span>✓</span>}
                        </div>
                        {qualityOptions.map((q) => (
                          <div
                            key={q.id}
                            className={`sf-popup-item ${selectedQualityId === q.id ? "active" : ""}`}
                            onClick={() => handleSelectQuality(q.id)}
                          >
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

        {/* Stream Channels Row */}
        {activeStreams.length > 0 && (
          <div className="sf-pills-row">
            {activeStreams.map((st, idx) => (
              <button
                key={st.id}
                className={`sf-stream-pill ${idx === activeStreamIdx ? "active" : ""}`}
                onClick={() => {
                  setActiveStreamIdx(idx);
                  playStreamObj(st);
                }}
              >
                <span>{st.name}</span>
                <span className={`sf-type-tag ${st.type === "DASH" ? "dash" : "hls"}`}>
                  {st.type === "DASH" ? "DASH" : "HLS"}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Mobile-style Match Details & Stats Card */}
        <div className="sf-stats-card">
          <div className="sf-card-accent" />
          <div className="sf-card-inner">
            <div className="sf-card-league" style={{ justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {activeMatch.leagueLogo && <img src={activeMatch.leagueLogo} alt={activeMatch.league} />}
                <span>{activeMatch.league} · {activeMatch.sport}</span>
              </div>
              {activeMatch.isLive && <span className="sf-live-pill">LIVE</span>}
            </div>

            <div className="sf-teams-row">
              <div className="sf-team-col">
                {activeMatch.teamALogo ? (
                  <img className="sf-team-logo" src={activeMatch.teamALogo} alt={activeMatch.teamAName} decoding="async" />
                ) : (
                  <div className="sf-team-abbr">{activeMatch.teamAName.slice(0, 3).toUpperCase()}</div>
                )}
                <div className="sf-team-name">{activeMatch.teamAName}</div>
              </div>

              <div className="sf-center-col">
                <div className="sf-vs-text">VS</div>
                <div className="sf-time-sub">
                  {activeMatch.time || formatShortDate(activeMatch.date)}
                </div>
              </div>

              <div className="sf-team-col">
                {activeMatch.teamBLogo ? (
                  <img className="sf-team-logo" src={activeMatch.teamBLogo} alt={activeMatch.teamBName} decoding="async" />
                ) : (
                  <div className="sf-team-abbr">{activeMatch.teamBName.slice(0, 3).toUpperCase()}</div>
                )}
                <div className="sf-team-name">{activeMatch.teamBName}</div>
              </div>
            </div>
          </div>
        </div>

        {/* More Live Matches Underneath */}
        {otherMatches.length > 0 && (
          <>
            <div className="sf-section-heading">More Live Matches ({otherMatches.length})</div>
            <div className="sf-grid">
              {otherMatches.map((match) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  activeMatchId={activeMatch.id}
                  activeStreamIdx={activeStreamIdx}
                  onOpenMatch={handleOpenMatch}
                />
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  // ── Main Sports Grid View ─────────────────────────────────────────────────
  return (
    <div className="sf-page">
      <div className="sf-header">
        {/* Row 1: SPORTFLIX Logo | Server Chips | Search Box | Refresh Button */}
        <div className="sf-top-row">
          <div className="sf-logo">
            <span className="sf-logo-sport">SPORT</span>
            <span className="sf-logo-flix">FLIX</span>
          </div>

          <div className="sf-servers-row">
            {servers.map((srv) => (
              <button
                key={srv.id}
                className={`sf-chip ${selectedServer === srv.id ? "active" : ""}`}
                onClick={() => {
                  userSelectedServerRef.current = true;
                  setSelectedServer(srv.id);
                }}
              >
                {srv.label}
              </button>
            ))}
          </div>

          <div className="sf-search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              className="sf-search-input"
              placeholder="Search matches, teams, leagues..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="sf-search-clear" onClick={() => setSearchQuery("")}>✕</button>
            )}
          </div>

          <button
            className="sf-refresh-btn"
            onClick={async () => {
              const cfg = await syncServerConfig();
              const targetSrv = cfg?.enabled?.some((s) => s.id === selectedServer) ? selectedServer : (cfg?.def || selectedServer);
              loadMatches(targetSrv, true);
            }}
            title="Refresh Matches"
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

        {/* Row 2: Circular Sport Categories */}
        <div className="sf-categories-row">
          {SPORT_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              className={`sf-cat-item ${selectedSport === cat.key ? "active" : ""}`}
              onClick={() => setSelectedSport(cat.key)}
            >
              <div className="sf-cat-circle">{cat.icon}</div>
              <span className="sf-cat-label">{cat.label}</span>
            </button>
          ))}
        </div>

        {/* Row 3: Status Filter Chips */}
        <div className="sf-status-row">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              className={`sf-chip ${selectedStatus === st ? "active" : ""}`}
              onClick={() => setSelectedStatus(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Matches Grid */}
      <div className="sf-body">
        {loading && currentMatches.length === 0 ? (
          <div className="sf-empty">
            <div style={{ fontSize: 28 }}>⚽</div>
            <div>Loading live sports matches...</div>
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="sf-empty">
            <div style={{ fontSize: 28 }}>🏆</div>
            <div>No matches found for this filter.</div>
          </div>
        ) : (
          <div className="sf-grid">
            {filteredMatches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                isActiveMatch={activeMatch?.id === match.id}
                activeStreamIdx={activeMatch?.id === match.id ? activeStreamIdx : -1}
                onOpenMatch={handleOpenMatch}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MatchCardBase({ match, isActiveMatch, activeStreamIdx, onOpenMatch }) {
  const isCricket = match.sport.toLowerCase().includes("cricket");
  const hasScore = match.homeScore !== null && match.awayScore !== null && match.homeScore !== "" && match.awayScore !== "";
  const isEnded = isMatchEnded(match);

  return (
    <div
      className={`sf-card ${match.isPinned ? "pinned" : ""}`}
      onClick={() => onOpenMatch(match, 0)}
    >
      <div className="sf-card-accent" />
      <div className="sf-card-inner">
        <div className="sf-card-league">
          {match.leagueLogo && <img src={match.leagueLogo} alt={match.league} />}
          <span>
            {match.league}
            {match.sport && match.league.toLowerCase() !== match.sport.toLowerCase() ? ` · ${match.sport}` : ""}
          </span>
        </div>

        <div className="sf-teams-row">
          <div className="sf-team-col">
            {match.teamALogo ? (
              <img className="sf-team-logo" src={match.teamALogo} alt={match.teamAName} decoding="async" />
            ) : (
              <div className="sf-team-abbr">{match.teamAName.slice(0, 3).toUpperCase()}</div>
            )}
            <div className="sf-team-name">{match.teamAName}</div>
            {isCricket && match.homeScore && <div className="sf-team-score-sub">{match.homeScore}</div>}
          </div>

          <div className="sf-center-col">
            {match.isLive ? (
              <>
                {!isCricket && hasScore ? (
                  <div className="sf-score-box">{match.homeScore} - {match.awayScore}</div>
                ) : (
                  <div className="sf-vs-text">VS</div>
                )}
                <div className="sf-live-pill">LIVE</div>
                {(match.elapsed || match.time) && (
                  <div className="sf-time-sub">
                    {/^\d+$/.test(String(match.elapsed || "").trim())
                      ? `${match.elapsed}'`
                      : (match.elapsed || match.time)}
                  </div>
                )}
              </>
            ) : isEnded ? (
              <>
                {!isCricket && hasScore ? (
                  <div className="sf-score-box">{match.homeScore} - {match.awayScore}</div>
                ) : (
                  <div className="sf-vs-text">FT</div>
                )}
                <div className="sf-ended-pill">ENDED</div>
              </>
            ) : (
              <>
                {match.date && <div className="sf-time-sub">{formatShortDate(match.date)}</div>}
                {!isCricket && hasScore ? (
                  <div className="sf-score-box">{match.homeScore} - {match.awayScore}</div>
                ) : (
                  <div className="sf-vs-text">VS</div>
                )}
                {(match.elapsed || match.time) && (
                  <div className="sf-time-sub">
                    {/^\d+$/.test(String(match.elapsed || "").trim())
                      ? `${match.elapsed}'`
                      : (match.elapsed || match.time)}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="sf-team-col">
            {match.teamBLogo ? (
              <img className="sf-team-logo" src={match.teamBLogo} alt={match.teamBName} decoding="async" />
            ) : (
              <div className="sf-team-abbr">{match.teamBName.slice(0, 3).toUpperCase()}</div>
            )}
            <div className="sf-team-name">{match.teamBName}</div>
            {isCricket && match.awayScore && <div className="sf-team-score-sub">{match.awayScore}</div>}
          </div>
        </div>

        {match.streams.length > 0 && (
          <div className="sf-pills-row">
            {match.streams.map((st, idx) => (
              <button
                key={st.id}
                className={`sf-stream-pill ${isActiveMatch && activeStreamIdx === idx ? "active" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenMatch(match, idx);
                }}
              >
                <span>{st.name}</span>
                <span className={`sf-type-tag ${st.type === "DASH" ? "dash" : "hls"}`}>
                  {st.type === "DASH" ? "DASH" : "HLS"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const MatchCard = memo(MatchCardBase);
