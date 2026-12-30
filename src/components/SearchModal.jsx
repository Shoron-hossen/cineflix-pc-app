import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { movieboxApi } from "../utils/movieboxApi";
import { searchCustomServer } from "../utils/myflixApi";
import { SearchIcon, CloseIcon } from "./Icons";
import { storage } from "../utils/storage";
import { isAdultItem, isAdultCategory } from "../utils/isAdultCategory";

const HISTORY_KEY = "searchHistory";
const MAX_HISTORY = 10;

const SERVERS = [
  { id: "server1", label: "Server 1" },
  { id: "server4", label: "Server 4" },
  { id: "server5", label: "Server 5" },
];

const CURATED_SUGGESTION_GROUPS = [
  {
    label: "Top Movies & Series",
    items: [
      "Inception",
      "Interstellar",
      "Avatar",
      "John Wick",
      "Stranger Things",
      "Breaking Bad",
      "Game of Thrones",
      "Money Heist",
      "Squid Game",
      "Wednesday",
      "The Boys",
      "Peaky Blinders",
    ],
  },
  {
    label: "Marvel & DC",
    items: [
      "Avengers",
      "Spider-Man",
      "Iron Man",
      "Deadpool",
      "Doctor Strange",
      "Loki",
      "Thor",
      "The Dark Knight",
      "The Batman",
      "Superman",
      "Justice League",
      "Joker",
    ],
  },
  {
    label: "Top Anime",
    items: [
      "One Piece",
      "Naruto",
      "Attack on Titan",
      "Demon Slayer",
      "Jujutsu Kaisen",
      "Solo Leveling",
      "Death Note",
      "Dragon Ball",
      "Chainsaw Man",
      "Bleach",
      "Spy x Family",
      "Vinland Saga",
    ],
  },
];

// Fast per-server cache: `${server}:${query}` -> { results, suggestions }
const searchCache = new Map();
let hotRanksCache = null;
let querySequence = 0;

function loadHistory() {
  return storage.get(HISTORY_KEY) || [];
}

function saveHistory(history) {
  storage.set(HISTORY_KEY, history);
}

function cleanTitleForMatch(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\bs0?\d+\b|\bep?\s*\d+[-–]\d+\b|\bcompleted\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractDubBadge(item, title) {
  const corner = (item.corner || "").trim();
  const dubs = Array.isArray(item.dubs) ? item.dubs.join(" ") : (item.dubs || "");
  const titleLower = title.toLowerCase();
  const cornerLower = corner.toLowerCase();
  const dubsLower = dubs.toLowerCase();

  if (cornerLower.includes("hindi") || titleLower.includes("[hindi]") || titleLower.includes("(hindi)") || dubsLower.includes("hindi")) return "Hindi Dub";
  if (cornerLower.includes("english") || titleLower.includes("[english]") || titleLower.includes("(english)") || dubsLower.includes("english")) return "English Dub";
  if (cornerLower.includes("bengali") || cornerLower.includes("bangla") || titleLower.includes("[bengali]") || titleLower.includes("[bangla]")) return "Bengali Dub";
  if (cornerLower.includes("tamil") || titleLower.includes("[tamil]") || dubsLower.includes("tamil")) return "Tamil Dub";
  if (cornerLower.includes("telugu") || titleLower.includes("[telugu]") || dubsLower.includes("telugu")) return "Telugu Dub";
  if (cornerLower.includes("malayalam") || titleLower.includes("[malayalam]")) return "Malayalam Dub";
  if (cornerLower.includes("kannada") || titleLower.includes("[kannada]")) return "Kannada Dub";
  if (corner) return corner;
  return null;
}

function parseMovieBoxItem(item) {
  if (!item) return null;
  if (isAdultItem(item) || isAdultCategory(item.title || item.name)) return null;

  const stNum = item.subjectType != null ? Number(item.subjectType) : 1;
  if (!Number.isNaN(stNum) && stNum > 2 && stNum !== 0) return null;

  const title = item.title || item.name || "";
  if (!title) return null;

  const titleLower = title.toLowerCase();
  const rawRating = item.imdbRatingValue || item.score || item.rating || 0;
  const voteAverage = parseFloat(rawRating) || 0;
  const rawDate = item.releaseDate || item.year || "";
  const yearStr = rawDate ? rawDate.toString().slice(0, 4) : "";
  const isCam = !!(item.isCam || titleLower.includes("[cam]") || titleLower.includes("(cam)") || titleLower.includes("camrip") || titleLower.includes("hdcam"));
  const dubBadge = extractDubBadge(item, title);
  const isTv = stNum === 2;

  let seriesInfo = null;
  if (isTv) {
    const seNum = item.seNum || item.season;
    const totalEp = item.resourceDetectors?.[0]?.totalEpisode;
    if (seNum && totalEp) seriesInfo = `${seNum} Season${seNum > 1 ? "s" : ""} · ${totalEp} Ep${totalEp > 1 ? "s" : ""}`;
    else if (seNum) seriesInfo = `${seNum} Season${seNum > 1 ? "s" : ""}`;
    else if (totalEp) seriesInfo = `${totalEp} Ep${totalEp > 1 ? "s" : ""}`;
  } else if (item.duration) {
    seriesInfo = item.duration;
  }

  const poster = item.coverUrl || item.cover?.url || item.cover || "";

  return {
    id: item.subjectId || item.id,
    subjectId: item.subjectId || item.id,
    title,
    name: title,
    poster_path: poster,
    backdrop_path: poster,
    media_type: isTv ? "tv" : "movie",
    subjectType: stNum,
    overview: item.description || "",
    release_date: rawDate,
    year: yearStr,
    vote_average: voteAverage,
    dubBadge,
    isCam,
    seriesInfo,
    hasResource: item.hasResource !== false,
  };
}

function normalizeCustomItem(item) {
  if (!item) return null;
  const title = item.title || item.name || "";
  if (!title || isAdultItem(item) || isAdultCategory(title)) return null;
  const rawRating = item.vote_average || item.imdbRatingValue || item.score || item.rating || 0;
  const rawDate = item.release_date || item.releaseDate || item.year || "";
  const yearStr = rawDate ? rawDate.toString().slice(0, 4) : "";
  return {
    ...item,
    title,
    name: title,
    poster_path: item.poster_path || item.coverUrl || item.poster || "",
    media_type: item.media_type || (Number(item.subjectType) === 2 ? "tv" : "movie"),
    year: yearStr,
    vote_average: parseFloat(rawRating) || 0,
    dubBadge: item.dubBadge || extractDubBadge(item, title),
    hasResource: true,
  };
}

function deduplicateAndRank(items, query) {
  const qClean = cleanTitleForMatch(query);
  const qWords = qClean.split(" ").filter(Boolean);

  // Deduplicate by ID and by cleanTitle + media_type so same movie/series never appears twice
  const seenIds = new Set();
  const seenTitles = new Set();
  const unique = [];

  for (const it of items) {
    if (!it || !it.id) continue;
    const idKey = String(it.id);
    const titleKey = `${cleanTitleForMatch(it.title || it.name)}_${it.media_type}`;
    if (seenIds.has(idKey) || (titleKey !== "_" && seenTitles.has(titleKey))) continue;
    seenIds.add(idKey);
    if (titleKey !== "_") seenTitles.add(titleKey);
    unique.push(it);
  }

  return unique
    .map((item) => {
      const tClean = cleanTitleForMatch(item.title || item.name);
      const tWords = tClean.split(" ").filter(Boolean);
      let score = 0;

      if (tClean === qClean) score += 1200;
      else if (tClean.startsWith(qClean)) score += 800;
      else if (qClean.length >= 2 && tClean.includes(qClean)) score += 480;

      let matched = 0;
      for (const qw of qWords) {
        if (tWords.some((tw) => tw === qw)) {
          score += 200;
          matched++;
        } else if (tWords.some((tw) => tw.startsWith(qw) || (qw.length >= 3 && tw.includes(qw)))) {
          score += 130;
          matched++;
        }
      }
      if (qWords.length > 1 && matched === qWords.length) score += 220;

      // Boost popular / higher rated / newer titles
      score += (item.vote_average || 0) * 18;
      const yr = parseInt(item.year || "0", 10);
      if (yr >= 2025) score += 40;
      else if (yr >= 2022) score += 24;
      if (item.poster_path) score += 20;
      if (item.hasResource) score += 15;
      if (item.isCam) score -= 60;

      return { item, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((s) => s.item);
}

export default function SearchModal({ contentServer = "server1", onSelect, onClose, offline }) {
  const [activeServer, setActiveServer] = useState(() =>
    SERVERS.some((s) => s.id === contentServer) ? contentServer : "server1"
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [hotTopics, setHotTopics] = useState(() => hotRanksCache || []);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState(loadHistory);
  const [typeFilter, setTypeFilter] = useState("all"); // all | movie | tv
  const inputRef = useRef();

  // Focus input & load trending search chips when opened
  useEffect(() => {
    const tid = setTimeout(() => inputRef.current?.focus(), 35);
    const clearCache = () => searchCache.clear();
    window.addEventListener("cineflix:adult-filter-changed", clearCache);
    window.addEventListener("cineflix:adult-content-changed", clearCache);

    if (!hotRanksCache && !offline) {
      movieboxApi
        .getSearchRank()
        .then((res) => {
          const hotGroups = res?.data?.hot || [];
          const titles = [];
          const seen = new Set();
          for (const g of hotGroups) {
            for (const it of g?.items || []) {
              const t = (it?.title || it?.name || it?.word || "").trim();
              if (t && t.length >= 3 && !seen.has(t.toLowerCase()) && !isAdultCategory(t)) {
                seen.add(t.toLowerCase());
                titles.push(t);
              }
              if (titles.length >= 10) break;
            }
            if (titles.length >= 10) break;
          }
          if (titles.length > 0) {
            hotRanksCache = titles;
            setHotTopics(titles);
          }
        })
        .catch(() => {});
    }

    return () => {
      clearTimeout(tid);
      window.removeEventListener("cineflix:adult-filter-changed", clearCache);
      window.removeEventListener("cineflix:adult-content-changed", clearCache);
    };
  }, [offline]);

  // Fast single-server search + live MovieBox full-title suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const cacheKey = `${activeServer}:${trimmed.toLowerCase()}`;
    if (searchCache.has(cacheKey)) {
      const cached = searchCache.get(cacheKey);
      setResults(cached.results);
      setSuggestions(cached.suggestions);
      setLoading(false);
      return;
    }

    let mounted = true;
    const currentSeq = ++querySequence;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        // Fetch MovieBox full-title suggestions in parallel (lightweight & fast)
        const suggestPromise = movieboxApi.getSearchSuggestions(trimmed).catch(() => null);

        if (activeServer === "server1") {
          const [searchRes, suggestRes] = await Promise.all([
            movieboxApi.search(trimmed, 0, 1, 20),
            suggestPromise,
          ]);
          if (!mounted || currentSeq !== querySequence) return;

          const rawSugs = suggestRes?.data?.items || suggestRes || [];
          const sugSet = new Set();
          const cleanSugs = [];
          for (const s of rawSugs) {
            const txt = String(typeof s === "string" ? s : s?.word || s?.keyword || s?.title || s?.name || "").trim();
            const low = txt.toLowerCase();
            if (txt.length >= 3 && low !== trimmed.toLowerCase() && !sugSet.has(low) && !isAdultCategory(txt)) {
              sugSet.add(low);
              cleanSugs.push(txt);
            }
          }
          const finalSugs = cleanSugs.slice(0, 5);
          setSuggestions(finalSugs);

          const extractS1 = (d) => {
            const raw = d?.data?.subjects || d?.data?.results || d?.data?.items || (Array.isArray(d?.data) ? d.data : []);
            return raw.map(parseMovieBoxItem).filter(Boolean);
          };

          let items = extractS1(searchRes);

          // Exact same fallback as mobile SearchViewModel: if partial/typo query returned nothing on Server 1, search top clean suggestion!
          if (items.length === 0 && finalSugs.length > 0) {
            const preferred = finalSugs.find((s) => !/\[cam\]/i.test(s)) || finalSugs[0];
            const cleanFallback = preferred.replace(/\s*\[[^\]]*\]/g, "").trim() || preferred;
            const fallbackRes = await movieboxApi.search(cleanFallback, 0, 1, 20).catch(() => null);
            if (!mounted || currentSeq !== querySequence) return;
            if (fallbackRes) items = extractS1(fallbackRes);
          }

          const ranked = deduplicateAndRank(items, trimmed).slice(0, 24);
          searchCache.set(cacheKey, { results: ranked, suggestions: finalSugs });
          setResults(ranked);
        } else {
          // Server 4 or Server 5 — search ONLY that selected server (fast!)
          const [customRaw, suggestRes] = await Promise.all([
            searchCustomServer(activeServer, trimmed),
            suggestPromise,
          ]);
          if (!mounted || currentSeq !== querySequence) return;

          const rawSugs = suggestRes?.data?.items || suggestRes || [];
          const sugSet = new Set();
          const cleanSugs = [];
          for (const s of rawSugs) {
            const txt = String(typeof s === "string" ? s : s?.word || s?.keyword || s?.title || s?.name || "").trim();
            const low = txt.toLowerCase();
            if (txt.length >= 3 && low !== trimmed.toLowerCase() && !sugSet.has(low) && !isAdultCategory(txt)) {
              sugSet.add(low);
              cleanSugs.push(txt);
            }
          }
          const finalSugs = cleanSugs.slice(0, 5);
          setSuggestions(finalSugs);

          const parsed = (customRaw || []).map(normalizeCustomItem).filter(Boolean);
          const ranked = deduplicateAndRank(parsed, trimmed).slice(0, 30);
          searchCache.set(cacheKey, { results: ranked, suggestions: finalSugs });
          setResults(ranked);
        }
      } catch (e) {
        console.error("[Search] Error:", e);
        if (mounted && currentSeq === querySequence) setResults([]);
      } finally {
        if (mounted && currentSeq === querySequence) setLoading(false);
      }
    }, 180);

    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [query, activeServer]);

  const addToHistory = useCallback((term) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setHistory((prev) => {
      const next = [trimmed, ...prev.filter((h) => h.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_HISTORY);
      saveHistory(next);
      return next;
    });
  }, []);

  const removeFromHistory = useCallback((e, term) => {
    e.stopPropagation();
    setHistory((prev) => {
      const next = prev.filter((h) => h !== term);
      saveHistory(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const handleSelect = (r) => {
    if (query.trim()) addToHistory(query);
    onSelect(r);
    onClose();
  };

  const applyTerm = useCallback((term) => {
    setQuery(term);
    inputRef.current?.focus();
  }, []);

  const handleKey = (e) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Enter" && query.trim()) addToHistory(query);
  };

  const filteredResults = useMemo(() => {
    if (typeFilter === "all") return results;
    return results.filter((r) => r.media_type === typeFilter);
  }, [results, typeFilter]);

  return (
    <div
      className="sm-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sm-dialog">
        {/* Top Search Input Bar */}
        <div className="sm-input-bar">
          <span className="sm-search-ico">
            <SearchIcon />
          </span>
          <input
            ref={inputRef}
            className="sm-input"
            placeholder={`Search movies & series on ${SERVERS.find((s) => s.id === activeServer)?.label || "Server 1"}...`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKey}
          />
          {query && (
            <button
              type="button"
              className="sm-clear-btn"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            className="sm-esc-btn"
            onClick={onClose}
            title="Close (Esc)"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Single Clean Toolbar: Server Switcher (left) + Type Filter (right) */}
        <div className="sm-toolbar">
          <div className="sm-pill-group">
            {SERVERS.map((srv) => (
              <button
                key={srv.id}
                type="button"
                className={`sm-pill${activeServer === srv.id ? " active" : ""}`}
                onClick={() => setActiveServer(srv.id)}
              >
                {srv.label}
              </button>
            ))}
          </div>

          <div className="sm-pill-group">
            {[
              { id: "all", label: "All" },
              { id: "movie", label: "Movies" },
              { id: "tv", label: "Series" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`sm-pill subtle${typeFilter === t.id ? " active" : ""}`}
                onClick={() => setTypeFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Full-Title Suggestions Strip (clean, single-line, no partial junk) */}
        {query.trim() && suggestions.length > 0 && (
          <div className="sm-suggestions-row">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="sm-sug-chip"
                onClick={() => applyTerm(s)}
              >
                <SearchIcon />
                <span>{s}</span>
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="sm-body">
          {offline && (
            <div className="sm-offline-banner">
              No internet connection — search is unavailable offline.
            </div>
          )}

          {!offline && loading && (
            <div className="sm-loader-wrap">
              <div className="spinner" />
            </div>
          )}

          {!loading && query.trim() && filteredResults.length === 0 && (
            <div className="sm-empty">
              <div className="sm-empty-title">No results for "{query}"</div>
              <div className="sm-empty-sub">
                Try switching to another server above or tapping a suggestion.
              </div>
            </div>
          )}

          {!loading && filteredResults.length > 0 && (
            <div className="sm-results-list">
              {filteredResults.map((r) => (
                <div
                  key={r.id}
                  className="sm-result-row"
                  onClick={() => handleSelect(r)}
                >
                  <img
                    className="sm-poster"
                    src={
                      r.poster_path ||
                      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='50' height='74'%3E%3Crect fill='%231e1b33' width='50' height='74'/%3E%3C/svg%3E"
                    }
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="sm-result-info">
                    <div className="sm-result-title">{r.title || r.name}</div>
                    <div className="sm-result-meta">
                      {r.year && <span>{r.year}</span>}
                      {r.vote_average > 0 && (
                        <span className="sm-star">★ {r.vote_average.toFixed(1)}</span>
                      )}
                      {r.seriesInfo && <span>{r.seriesInfo}</span>}
                      {r.dubBadge && <span className="sm-badge dub">{r.dubBadge}</span>}
                      {r.isCam && <span className="sm-badge cam">CAM</span>}
                    </div>
                  </div>
                  <span className={`sm-type-tag ${r.media_type === "tv" ? "tv" : "movie"}`}>
                    {r.media_type === "tv" ? "Series" : "Movie"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!query.trim() && (
            <div className="sm-discover-empty">
              {history.length > 0 && (
                <div className="sm-section">
                  <div className="sm-section-head">
                    <span className="sm-sub-label">Recent Searches</span>
                    <button type="button" className="sm-text-btn" onClick={clearHistory}>
                      Clear all
                    </button>
                  </div>
                  <div className="sm-chip-wrap">
                    {history.map((term) => (
                      <div key={term} className="sm-chip" onClick={() => applyTerm(term)}>
                        <span>{term}</span>
                        <button
                          type="button"
                          className="sm-chip-x"
                          onClick={(e) => removeFromHistory(e, term)}
                          title="Remove"
                        >
                          <CloseIcon />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hotTopics.length > 0 && (
                <div className="sm-section">
                  <div className="sm-section-head">
                    <span className="sm-sub-label">Trending Searches</span>
                  </div>
                  <div className="sm-chip-wrap">
                    {hotTopics.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className="sm-chip"
                        onClick={() => applyTerm(term)}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {CURATED_SUGGESTION_GROUPS.map((group) => (
                <div key={group.label} className="sm-section">
                  <div className="sm-section-head">
                    <span className="sm-sub-label">{group.label}</span>
                  </div>
                  <div className="sm-chip-wrap">
                    {group.items.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className="sm-chip"
                        onClick={() => applyTerm(term)}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div className="sm-footer-hint">
                Press <kbd>ESC</kbd> to close
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .sm-overlay {
          position: fixed;
          inset: 0;
          background: rgba(6, 5, 14, 0.76);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          display: flex;
          align-items: flex-start;
          justify-content: center;
          padding-top: 64px;
          z-index: 9500;
          animation: fadeIn 0.14s ease;
        }
        .sm-dialog {
          width: 720px;
          max-width: 94vw;
          max-height: calc(100vh - 104px);
          display: flex;
          flex-direction: column;
          background: rgba(19, 15, 36, 0.97);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 16px;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
          overflow: hidden;
        }
        .sm-input-bar {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 14px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .sm-search-ico {
          display: flex;
          color: rgba(255, 255, 255, 0.52);
          flex-shrink: 0;
        }
        .sm-search-ico svg {
          width: 19px;
          height: 19px;
        }
        .sm-input {
          flex: 1;
          background: transparent;
          border: none;
          outline: none;
          font-size: 16px;
          font-weight: 500;
          color: #fff;
          min-width: 0;
        }
        .sm-input::placeholder {
          color: rgba(255, 255, 255, 0.38);
        }
        .sm-clear-btn {
          background: rgba(255, 255, 255, 0.08);
          border: none;
          color: rgba(255, 255, 255, 0.78);
          font-size: 11.5px;
          font-weight: 600;
          padding: 5px 11px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.12s;
        }
        .sm-clear-btn:hover { background: rgba(255, 255, 255, 0.16); color: #fff; }
        .sm-esc-btn {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          border: none;
          background: rgba(255, 255, 255, 0.07);
          color: rgba(255, 255, 255, 0.75);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.12s, color 0.12s;
        }
        .sm-esc-btn:hover { background: rgba(229, 9, 20, 0.25); color: #fff; }

        .sm-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 9px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          background: rgba(255, 255, 255, 0.015);
        }
        .sm-pill-group {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sm-pill {
          padding: 5px 13px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.06);
          color: rgba(255, 255, 255, 0.72);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.12s, color 0.12s;
        }
        .sm-pill:hover { background: rgba(255, 255, 255, 0.13); color: #fff; }
        .sm-pill.active { background: var(--red, #e50914); color: #fff; }
        .sm-pill.subtle.active { background: rgba(255, 255, 255, 0.18); color: #fff; }

        .sm-suggestions-row {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 8px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          overflow-x: auto;
          scrollbar-width: none;
        }
        .sm-suggestions-row::-webkit-scrollbar { display: none; }
        .sm-sug-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 12px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.06);
          color: rgba(255, 255, 255, 0.86);
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.12s, color 0.12s;
        }
        .sm-sug-chip svg { width: 12px; height: 12px; opacity: 0.6; }
        .sm-sug-chip:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }

        .sm-body {
          flex: 1;
          overflow-y: auto;
          padding: 10px 12px 14px;
        }
        .sm-loader-wrap {
          display: flex;
          justify-content: center;
          padding: 44px 20px;
        }
        .sm-empty {
          text-align: center;
          padding: 44px 20px;
        }
        .sm-empty-title { font-size: 15px; font-weight: 700; color: #fff; }
        .sm-empty-sub { font-size: 13px; color: rgba(255, 255, 255, 0.48); margin-top: 6px; }

        .sm-results-list {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .sm-result-row {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 8px 12px;
          border-radius: 10px;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .sm-result-row:hover { background: rgba(255, 255, 255, 0.07); }
        .sm-poster {
          width: 48px;
          height: 70px;
          object-fit: cover;
          border-radius: 7px;
          flex-shrink: 0;
          background: rgba(255, 255, 255, 0.06);
        }
        .sm-result-info { flex: 1; min-width: 0; }
        .sm-result-title {
          font-size: 14px;
          font-weight: 700;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sm-result-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 4px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.55);
          flex-wrap: wrap;
        }
        .sm-star {
          color: #fbbf24;
          font-weight: 700;
          background: rgba(251, 191, 36, 0.14);
          padding: 1px 6px;
          border-radius: 5px;
        }
        .sm-badge {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 5px;
        }
        .sm-badge.dub { background: rgba(16, 185, 129, 0.16); color: #34d399; }
        .sm-badge.cam { background: rgba(239, 68, 68, 0.16); color: #f87171; }
        .sm-type-tag {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.6px;
          text-transform: uppercase;
          padding: 3px 9px;
          border-radius: 6px;
          flex-shrink: 0;
        }
        .sm-type-tag.movie { background: rgba(99, 102, 241, 0.2); color: #a5b4fc; }
        .sm-type-tag.tv { background: rgba(14, 165, 233, 0.2); color: #7dd3fc; }

        .sm-discover-empty { padding: 8px 10px 4px; }
        .sm-section { margin-bottom: 18px; }
        .sm-section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .sm-sub-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.7px;
          color: rgba(255, 255, 255, 0.45);
        }
        .sm-text-btn {
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 12px;
          cursor: pointer;
        }
        .sm-text-btn:hover { color: #fff; }
        .sm-chip-wrap { display: flex; flex-wrap: wrap; gap: 8px; }
        .sm-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.06);
          color: rgba(255, 255, 255, 0.86);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.12s, color 0.12s;
        }
        .sm-chip:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }
        .sm-chip-x {
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.45);
          display: flex;
          padding: 0;
          cursor: pointer;
        }
        .sm-chip-x svg { width: 12px; height: 12px; }
        .sm-chip-x:hover { color: #fff; }
        .sm-footer-hint {
          text-align: center;
          padding: 12px 0 4px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.42);
        }
        .sm-footer-hint kbd {
          background: rgba(255, 255, 255, 0.1);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 11px;
        }
        .sm-offline-banner {
          padding: 12px 16px;
          border-radius: 10px;
          background: rgba(245, 158, 11, 0.12);
          color: #fbbf24;
          font-size: 13px;
          margin-bottom: 10px;
        }
      `}</style>
    </div>
  );
}
