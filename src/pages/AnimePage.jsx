import { useState, useEffect, useRef, useCallback } from "react";
import MediaCard from "../components/MediaCard";
import NetoutHero from "../components/NetoutHero";
import { ChevronLeftIcon, ChevronRightIcon } from "../components/Icons";
import { movieboxApi } from "../utils/movieboxApi";
import { mapApiItem } from "../utils/categoryApi";
import { isAdultItem, isAdultCategory } from "../utils/isAdultCategory";
import {
  getCachedAnivioSections,
  fetchAnivioAnimeSections,
  searchAnivioAnime,
} from "../utils/anivioApi";
import "../styles/sports.css";

let _s1AnimeCache = null;
function getCachedS1AnimeSections() {
  if (_s1AnimeCache) return _s1AnimeCache;
  try {
    const raw = localStorage.getItem("mb_anime_s1_cache");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        _s1AnimeCache = parsed;
        return parsed;
      }
    }
  } catch {}
  return null;
}

async function fetchS1AnimeSections(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = getCachedS1AnimeSections();
    if (cached) return cached;
  }
  const res = await movieboxApi.getTabOperating(8, 1);
  const rawSecs = res?.data?.items || [];
  const sections = [];
  for (const sec of rawSecs) {
    const title = sec.title || sec.name || "";
    if (!title || isAdultCategory(title, 8)) continue;
    if (/hentai|ecchi|r-?18|18\+|adult/i.test(title)) continue;
    const subs = sec.subjects || sec.items || sec.verticalStyleSubjects || [];
    const items = subs
      .map((i) => mapApiItem(i, i.subjectType === 2 ? "tv" : "movie"))
      .filter(Boolean)
      .filter((i) => !isAdultItem(i));
    if (items.length > 0) {
      sections.push({ title, items });
    }
  }
  if (sections.length > 0) {
    _s1AnimeCache = sections;
    try {
      localStorage.setItem("mb_anime_s1_cache", JSON.stringify(sections));
    } catch {}
  }
  return sections;
}

function AnimeScrollRow({ title, items, onSelect, watched, onMarkWatched, onMarkUnwatched }) {
  const scrollRef = useRef(null);
  const scroll = (dir) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * scrollRef.current.offsetWidth * 0.75, behavior: "smooth" });
  };
  return (
    <div className="section">
      <div className="section-title">
        <span>{title}</span>
      </div>
      <div className="scroll-row-wrapper">
        <button className="scroll-row-btn scroll-row-btn--left" onClick={() => scroll(-1)} aria-label="Scroll left">
          <ChevronLeftIcon size={22} />
        </button>
        <div className="scroll-row" ref={scrollRef}>
          {items.map((item) => (
            <MediaCard
              key={`${item.media_type}_${item.id}`}
              item={item}
              onClick={() => onSelect(item)}
              progress={0}
              watched={watched}
              onMarkWatched={onMarkWatched}
              onMarkUnwatched={onMarkUnwatched}
            />
          ))}
        </div>
        <button className="scroll-row-btn scroll-row-btn--right" onClick={() => scroll(1)} aria-label="Scroll right">
          <ChevronRightIcon size={22} />
        </button>
      </div>
    </div>
  );
}

export default function AnimePage({ onSelect, watched, onMarkWatched, onMarkUnwatched }) {
  const [selectedServer, setSelectedServer] = useState(1); // 1 = MovieBox (Tab 8); Server 2 (Anivio) commented out for now
  const [sectionsByServer, setSectionsByServer] = useState(() => ({
    1: getCachedS1AnimeSections() || [],
    // 2: getCachedAnivioSections() || [],
  }));
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const loadServer = useCallback(async (srv, force = false) => {
    if (!force && sectionsByServer[srv]?.length > 0) return;
    setLoading(true);
    try {
      const secs = srv === 2 ? await fetchAnivioAnimeSections(force) : await fetchS1AnimeSections(force);
      if (secs.length > 0) {
        setSectionsByServer((prev) => ({ ...prev, [srv]: secs }));
      }
    } finally {
      setLoading(false);
    }
  }, [sectionsByServer]);

  useEffect(() => {
    loadServer(selectedServer, false);
  }, [selectedServer]);

  /* Prefetch Server 2 (Anivio) commented out for now
  useEffect(() => {
    if (selectedServer === 1 && !getCachedAnivioSections()) {
      const t = setTimeout(() => {
        fetchAnivioAnimeSections(false).then((secs) => {
          if (secs.length > 0) setSectionsByServer((prev) => ({ ...prev, 2: secs }));
        }).catch(() => {});
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [selectedServer]);
  */

  // Debounced dedicated Anime Search (S1 or S2)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        if (selectedServer === 2) {
          const items = await searchAnivioAnime(q);
          setSearchResults(items);
        } else {
          const res = await movieboxApi.search(q, 0, 1, 24);
          const raw = res?.data?.items || res?.data?.subjects || res?.data?.results || [];
          const mapped = raw
            .map((i) => mapApiItem(i, i.subjectType === 2 ? "tv" : "movie"))
            .filter(Boolean)
            .filter((i) => !isAdultItem(i));
          setSearchResults(mapped);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery, selectedServer]);

  const currentSections = sectionsByServer[selectedServer] || [];
  const heroSlides = (currentSections[0]?.items || []).slice(0, 8);
  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="fade-in">
      {/* ── Dedicated Anime Header: Clean, no red accent, no separation bar, compact search ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          padding: "16px 32px 6px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div className="sf-logo" style={{ fontSize: 20 }}>
            <span className="sf-logo-sport">ANIME</span>
            <span className="sf-logo-flix">FLIX</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {[
              { id: 1, label: "Server 1" },
              // { id: 2, label: "Server 2" },
            ].map((srv) => {
              const active = selectedServer === srv.id;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    setSelectedServer(srv.id);
                    try { localStorage.setItem("cineflix_anime_server", String(srv.id)); } catch {}
                  }}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 6,
                    border: active ? "1px solid var(--red)" : "1px solid var(--border, rgba(255,255,255,0.16))",
                    background: active ? "var(--red)" : "var(--surface2, rgba(255,255,255,0.06))",
                    boxShadow: "none",
                    color: active ? "#fff" : "var(--text, #fff)",
                    fontSize: 12,
                    fontWeight: active ? 800 : 600,
                    cursor: "pointer",
                    transition: "background 0.2s, box-shadow 0.2s",
                  }}
                >
                  {srv.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: 210,
              height: 34,
              padding: "0 12px",
              borderRadius: 10,
              background: "var(--surface2, rgba(255, 255, 255, 0.06))",
              border: "1px solid var(--border, rgba(255, 255, 255, 0.14))",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text3, rgba(255,255,255,0.5))" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              style={{
                flex: 1,
                minWidth: 0,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--text, #fff)",
                fontSize: 12.5,
              }}
              placeholder={selectedServer === 2 ? "Search S2 anime..." : "Search anime..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="sf-search-clear" onClick={() => setSearchQuery("")}>✕</button>
            )}
          </div>

          <button
            className="sf-refresh-btn"
            onClick={() => loadServer(selectedServer, true)}
            title="Refresh Anime"
          >
            <svg className={loading ? "sf-spin" : ""} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Search Results Grid ── */}
      {isSearching ? (
        <div className="section">
          <div className="section-title">
            {searching ? `Searching "${searchQuery}"...` : `Results for "${searchQuery}" (${searchResults.length})`}
          </div>
          {searching ? (
            <div className="loader"><div className="spinner" /></div>
          ) : searchResults.length === 0 ? (
            <div style={{ color: "var(--text3)", padding: "32px 0" }}>No anime found for "{searchQuery}".</div>
          ) : (
            <div className="cards-grid">
              {searchResults.map((item) => (
                <MediaCard
                  key={`${item.media_type}_${item.id}`}
                  item={item}
                  onClick={() => onSelect(item)}
                  progress={0}
                  watched={watched}
                  onMarkWatched={onMarkWatched}
                  onMarkUnwatched={onMarkUnwatched}
                />
              ))}
            </div>
          )}
        </div>
      ) : loading && currentSections.length === 0 ? (
        <div className="loader"><div className="spinner" /></div>
      ) : (
        <>
          {/* ── Featured Anime Hero (Netout-style 3s auto-rotating showcase) ── */}
          {heroSlides.length > 0 && (
            <NetoutHero
              items={heroSlides}
              labelPrefix={`Anime · Server ${selectedServer}`}
              onSelect={onSelect}
            />
          )}

          {/* ── Anime Sections ── */}
          {currentSections.map((sec) => (
            <AnimeScrollRow
              key={`s${selectedServer}_${sec.title}`}
              title={sec.title}
              items={sec.items}
              onSelect={onSelect}
              watched={watched}
              onMarkWatched={onMarkWatched}
              onMarkUnwatched={onMarkUnwatched}
            />
          ))}
        </>
      )}
    </div>
  );
}
