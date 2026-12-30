import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from "react";
import MediaCard from "../components/MediaCard";
import NetoutHero from "../components/NetoutHero";
import { ChevronLeftIcon, ChevronRightIcon } from "../components/Icons";
import { useRatings, getRatingForItem } from "../utils/useRatings";
import { isRestricted } from "../utils/ageRating";
import { isAdultItem, isAdultCategory, isAdultContentAllowed } from "../utils/isAdultCategory";
import CategoryCollectionModal from "../components/CategoryCollectionModal";
import { getCategoryIcon, setGlobalTabSectionCache } from "../utils/categoryApi";
import { optimizeCdnImage } from "../utils/api";

const googleOttIcon = (domain) =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`;

const HOME_OTT_PLATFORMS = [
  { id: "ott-netflix", slug: "netflix", title: "Netflix", mlbdPath: "/ott/netflix", domain: "netflix.com", primaryLogo: "https://image.tmdb.org/t/p/original/rK1KljqmbvO9HQa1PBFLILWah72.png", accent: "#E50914" },
  { id: "ott-prime", slug: "prime", title: "Prime Video", mlbdPath: "/ott/prime", domain: "primevideo.com", primaryLogo: "https://image.tmdb.org/t/p/original/gMZdpavHmxFNnLpMHwVxfqeux2g.png", accent: "#00A8E1" },
  { id: "ott-jiohotstar", slug: "jiohotstar", title: "JioHotstar", mlbdPath: "/ott/jiohotstar", domain: "hotstar.com", primaryLogo: "https://image.tmdb.org/t/p/original/ledoS6EgdjTNq8F1e6wubUQer18.png", accent: "#1F80E0" },
  { id: "ott-sonyliv", slug: "sonyliv", title: "SonyLiv", mlbdPath: "/ott/sonyliv", domain: "sonyliv.com", primaryLogo: "https://image.tmdb.org/t/p/original/coM4QWbmIOa0xJ5cGR9BRmoV25B.png", accent: "#F59E0B" },
  { id: "ott-zee5", slug: "zee5", title: "Zee5", mlbdPath: "/ott/zee5", domain: "zee5.com", primaryLogo: "", accent: "#A855F7" },
  { id: "ott-chorki", slug: "chorki", title: "Chorki", mlbdPath: "/ott/chorki", domain: "chorki.com", primaryLogo: "https://movielinkbd.com/cdn/avatar_w4maay1795263722.png", accent: "#E11D48" },
  { id: "ott-bongo", slug: "bongo", title: "Bongo", mlbdPath: "/ott/bongo", domain: "bongobd.com", primaryLogo: "", accent: "#DC2626" },
  { id: "ott-hoichoi", slug: "hoichoi", title: "Hoichoi", mlbdPath: "/ott/hoichoi", domain: "hoichoi.tv", primaryLogo: "https://image.tmdb.org/t/p/original/8dgAD4EzQWMsyudVwWCFg19998L.png", accent: "#E50914" },
  { id: "ott-deepto", slug: "deepto", title: "Deepto Play", mlbdPath: "/ott/deepto", domain: "deeptoplay.com", primaryLogo: "", accent: "#2563EB" },
  { id: "ott-iscreen", slug: "iscreen", title: "iScreen", mlbdPath: "/ott/iscreen", domain: "iscreen.com.bd", primaryLogo: "", accent: "#10B981" },
  { id: "ott-mxplayer", slug: "mxplayer", title: "MX Player", mlbdPath: "/ott/mxplayer", domain: "mxplayer.in", primaryLogo: "", accent: "#3B82F6" },
  { id: "ott-crunchyroll", slug: "crunchyroll", title: "Crunchyroll", mlbdPath: "/ott/crunchyroll", domain: "crunchyroll.com", primaryLogo: "https://image.tmdb.org/t/p/original/uFL3c4Cq8M6WoLymlC5Y8bmGytV.png", accent: "#F97316" },
  { id: "ott-disney", slug: "disney", title: "Disney+", mlbdPath: "/ott/disney", domain: "disneyplus.com", primaryLogo: "https://image.tmdb.org/t/p/original/5eZ872CghnHFLB1j8grszbrx0dx.png", accent: "#2563EB" },
  { id: "ott-viki", slug: "viki", title: "Viki", mlbdPath: "/ott/viki", domain: "viki.com", primaryLogo: "https://image.tmdb.org/t/p/original/AoNsevRecTdVv4xQEf1oLRGO2yh.png", accent: "#0EA5E9" },
  { id: "ott-paramount", slug: "paramount", title: "Paramount+", mlbdPath: "/ott/paramount", domain: "paramountplus.com", primaryLogo: "https://image.tmdb.org/t/p/original/pkx3klJlwW5JdtaulvDx6hDNtch.png", accent: "#1D4ED8" },
  { id: "ott-hbomax", slug: "hbomax", title: "HBO Max", mlbdPath: "/ott/hbomax", domain: "max.com", primaryLogo: "https://image.tmdb.org/t/p/original/skypuy7SXuugIQeYg0IglmzoKaS.png", accent: "#6366F1" },
  { id: "ott-hulu", slug: "hulu", title: "Hulu", mlbdPath: "/ott/hulu", domain: "hulu.com", primaryLogo: "https://image.tmdb.org/t/p/original/44uAnmSqvA4yBOdbPWN8YgQHjWm.png", accent: "#22C55E" },
];

function HomeOttIcon({ platform }) {
  const [idx, setIdx] = useState(0);
  const sources = useMemo(() => {
    const arr = [];
    if (platform.primaryLogo) arr.push(platform.primaryLogo);
    if (platform.domain) arr.push(googleOttIcon(platform.domain));
    return arr;
  }, [platform.domain, platform.primaryLogo]);

  const src = sources[idx] || "";
  if (!src) {
    return (
      <div
        style={{
          width: 86,
          height: 86,
          borderRadius: 20,
          background: `linear-gradient(135deg, ${platform.accent || "#e50914"}, #141520)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 24,
          fontWeight: 900,
          color: "#fff",
        }}
      >
        {platform.title.slice(0, 3).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={platform.title}
      loading="lazy"
      onError={() => setIdx((n) => n + 1)}
      style={{
        width: 86,
        height: 86,
        borderRadius: 20,
        objectFit: "cover",
        display: "block",
        boxShadow: "0 8px 22px rgba(0, 0, 0, 0.48)",
      }}
    />
  );
}

function WatchByOttRail({ onSelectOtt }) {
  const railRef = useRef(null);
  const scrollRail = (dir) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * railRef.current.offsetWidth * 0.72, behavior: "smooth" });
  };
  return (
    <div className="section">
      <div className="section-title">
        <span>Watch by OTT</span>
      </div>
      <div className="scroll-row-wrapper">
        <button
          className="scroll-row-btn scroll-row-btn--left"
          onClick={() => scrollRail(-1)}
          aria-label="Scroll left"
        >
          <ChevronLeftIcon size={22} />
        </button>
        <div
          className="scroll-row"
          ref={railRef}
          style={{ gap: 22, paddingTop: 6, paddingBottom: 10 }}
        >
          {HOME_OTT_PLATFORMS.map((ott) => (
            <button
              key={ott.id}
              type="button"
              onClick={() => onSelectOtt(ott)}
              style={{
                background: "transparent",
                border: "none",
                padding: 0,
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 9,
                flexShrink: 0,
                width: 96,
                transition: "transform 0.18s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-4px) scale(1.04)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translateY(0) scale(1)";
              }}
            >
              <HomeOttIcon platform={ott} />
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: "rgba(255, 255, 255, 0.92)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 96,
                }}
              >
                {ott.title}
              </span>
            </button>
          ))}
        </div>
        <button
          className="scroll-row-btn scroll-row-btn--right"
          onClick={() => scrollRail(1)}
          aria-label="Scroll right"
        >
          <ChevronRightIcon size={22} />
        </button>
      </div>
    </div>
  );
}

// ── ScrollRow: horizontal scroll row of uniform cards ─────────────────────────
function ScrollRow({
  title,
  icon,
  items,
  section = null,
  onSelect,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  progress,
  enrichedRatingsMap,
  onOpenMore,
}) {
  const scrollRef = useRef(null);

  const scroll = (dir) => {
    if (!scrollRef.current) return;
    const w = scrollRef.current.offsetWidth * 0.75;
    scrollRef.current.scrollBy({ left: dir * w, behavior: "smooth" });
  };

  const displayIcon = icon || getCategoryIcon(title);

  return (
    <div className="section">
      <div className="section-title">
        {displayIcon && <span style={{ fontSize: "1.1em" }}>{displayIcon}</span>}
        <span>{title}</span>
        {onOpenMore && (
          <button
            className="home-category-more-btn"
            onClick={() => onOpenMore(title, items, section)}
            type="button"
          >
            <span>More</span>
            <span style={{ fontSize: 10, marginLeft: 2 }}>▶</span>
          </button>
        )}
      </div>
      <div className="scroll-row-wrapper">
        <button
          className="scroll-row-btn scroll-row-btn--left"
          onClick={() => scroll(-1)}
          aria-label="Scroll left"
        >
          <ChevronLeftIcon size={22} />
        </button>
        <div className="scroll-row" ref={scrollRef}>
          {items.map((item) => {
            const type = item.media_type === "tv" ? "tv" : "movie";
            const rk = `${type}_${item.id}`;
            const rd = enrichedRatingsMap?.[rk] || {};
            return (
              <MediaCard
                key={`${item.media_type}_${item.id}`}
                item={item}
                onClick={() => onSelect(item)}
                progress={0}
                watched={watched}
                onMarkWatched={onMarkWatched}
                onMarkUnwatched={onMarkUnwatched}
                ageRating={rd.cert}
                restricted={rd.restricted}
              />
            );
          })}
        </div>
        <button
          className="scroll-row-btn scroll-row-btn--right"
          onClick={() => scroll(1)}
          aria-label="Scroll right"
        >
          <ChevronRightIcon size={22} />
        </button>
      </div>
    </div>
  );
}

/**
 * Extract up to `count` unique, recently watched items from the user's
 * history (within the last 30 days).  Returns newest-first and dedupes
 * by TMDB id + media_type so we don't fire duplicate API calls.
 */
function getRecentHistoryItems(history, count = 5) {
  if (!history || history.length === 0) return [];
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = history
    .filter((h) => h.watchedAt && h.watchedAt > thirtyDaysAgo)
    .sort((a, b) => b.watchedAt - a.watchedAt);

  const seen = new Set();
  const unique = [];
  for (const item of recent) {
    const key = `${item.media_type || "movie"}_${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= count) break;
  }
  return unique;
}

// ── LatestEpisodeRow: horizontal scroll row of landscape episode cards ────────
function LatestEpisodeRow({ items, onSelect }) {
  const scrollRef = useRef(null);

  const scroll = (dir) => {
    if (!scrollRef.current) return;
    const w = scrollRef.current.offsetWidth * 0.75;
    scrollRef.current.scrollBy({ left: dir * w, behavior: "smooth" });
  };

  const handlePlayEpisode = (item) => {
    // Navigate to TV page with autoPlay enabled and specific episode
    onSelect({
      ...item,
      media_type: "tv",
      season: item.seasonNumber,
      episode: item.episodeNumber,
      autoPlay: true, // This will trigger immediate playback
    });
  };

  return (
    <div className="section">
      <div className="section-title">Latest Episodes</div>
      <div className="scroll-row-wrapper">
        <button
          className="scroll-row-btn scroll-row-btn--left"
          onClick={() => scroll(-1)}
          aria-label="Scroll left"
        >
          <ChevronLeftIcon size={22} />
        </button>
        <div className="scroll-row" ref={scrollRef}>
          {items.map((item) => {
            // Use MovieBox cover URL directly, fallback to TMDB format if needed
            const backdropUrl = item.backdrop_path 
              ? (item.backdrop_path.startsWith('http') 
                  ? item.backdrop_path 
                  : `https://image.tmdb.org/t/p/w780${item.backdrop_path}`)
              : item.coverUrl || null;
              
            return (
              <div
                key={`latest_${item.id || item.subjectId}`}
                className="latest-ep-card"
                onClick={() => handlePlayEpisode(item)}
              >
                <div className="latest-ep-poster">
                  {backdropUrl ? (
                    <img src={backdropUrl} alt={item.name || item.title} />
                  ) : (
                    <div className="no-poster">
                      <PlayIcon />
                    </div>
                  )}
                  <div className="latest-ep-play-overlay">
                    <div className="latest-ep-play-btn">
                      <PlayIcon />
                    </div>
                  </div>
                  <div className="latest-ep-badge">
                    S{item.seasonNumber} E{item.episodeNumber}
                  </div>
                </div>
                <div className="latest-ep-info">
                  <div className="latest-ep-title">{item.episodeName || item.name || item.title}</div>
                  <div className="latest-ep-series">{item.name || item.title}</div>
                  <div className="latest-ep-meta">
                    {item.airDate && (
                      <span>
                        {typeof item.airDate === 'string' && item.airDate.includes('-')
                          ? new Date(item.airDate).toLocaleDateString(undefined, { 
                              month: "short", 
                              day: "numeric", 
                              year: "numeric" 
                            })
                          : item.airDate}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <button
          className="scroll-row-btn scroll-row-btn--right"
          onClick={() => scroll(1)}
          aria-label="Scroll right"
        >
          <ChevronRightIcon size={22} />
        </button>
      </div>
    </div>
  );
}

export default function HomePage({
  trending,
  trendingTV,
  trendingNow = [],
  onTheAirTV,
  movieboxCategories,
  tabOperatingSections,
  loading,
  onSelect,
  progress,
  inProgress,
  offline,
  onRetry,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  history,
  apiKey,
  contentServer = "server1",
  desktopServers = [],
  onSelectServer,
  // server2Sections = [],
  // server3Sections = [],
  server4Sections = [],
  server5Sections = [],
  spotlightPinned = [],
  spotlightNewReleases = [],
  loadingCustomServer = false,
  onSearch,
  onCategories,
}) {
  // Exact Server 1 Home sections: Hot Movies + Hot Series first, then MovieBox tabOperating(0, 1) sections (no Upcoming)
  const server1Sections = useMemo(() => {
    const hotMovies = (trending || [])
      .filter((i) => i && !isAdultItem(i))
      .map((i) => ({ ...i, media_type: "movie" }));
    const hotSeries = (trendingTV || [])
      .filter((i) => i && !isAdultItem(i))
      .map((i) => ({ ...i, media_type: "tv" }));

    const raw = (tabOperatingSections || []).filter(
      (s) =>
        s &&
        s.tabId === 0 &&
        !s.isAdult &&
        !isAdultCategory(s.title || "", s.tabId) &&
        !/hentai|ecchi|r-?18|18\+|adult|coming|upcoming|\bsoon\b/i.test(s.title || "")
    );
    const seenTitle = new Set();
    const out = [];

    const isS4Enabled = desktopServers.length === 0 || desktopServers.some((s) => s.id === "server4" && s.enabled !== false);
    const isS5Enabled = desktopServers.length === 0 || desktopServers.some((s) => s.id === "server5" && s.enabled !== false);

    // Cross-server highlights on Server 1 Homepage BEFORE Hot Movies:
    // "Trending Now" from Server 5 (Play4u Direct) + "Recently Updated" from Server 4 (MovieLinkBD Direct)
    if (isS5Enabled) {
      const s5Trending = (server5Sections || []).find((s) => /trending/i.test(s?.title || "")) || server5Sections?.[0];
      if (s5Trending?.items?.length > 0) {
        const cleanS5 = s5Trending.items.filter((i) => i && !isAdultItem(i));
        if (cleanS5.length > 0) {
          seenTitle.add("trending now");
          out.push({ id: "s5_trending_now", title: "Trending Now", tabId: 0, items: cleanS5 });
        }
      }
    }
    if (isS4Enabled) {
      const s4Recent = (server4Sections || []).find((s) => /recently.?updated/i.test(s?.title || "")) || server4Sections?.[0];
      if (s4Recent?.items?.length > 0) {
        const cleanS4 = s4Recent.items.filter((i) => i && !isAdultItem(i));
        if (cleanS4.length > 0) {
          seenTitle.add("recently updated");
          out.push({ id: "s4_recently_updated", title: "Recently Updated", tabId: 0, items: cleanS4 });
        }
      }
    }
    if (isS5Enabled && !seenTitle.has("recently updated")) {
      const s5Recent = (server5Sections || []).find((s) => /recently.?updated/i.test(s?.title || ""));
      if (s5Recent?.items?.length > 0) {
        const cleanS5Rec = s5Recent.items.filter((i) => i && !isAdultItem(i));
        if (cleanS5Rec.length > 0) {
          seenTitle.add("recently updated");
          out.push({ id: "s5_recently_updated", title: "Recently Updated", tabId: 0, items: cleanS5Rec });
        }
      }
    }

    if (hotMovies.length > 0) {
      seenTitle.add("hot movies");
      out.push({ id: "hotMovies", title: "Hot Movies", tabId: 0, items: hotMovies });
    }

    if (hotSeries.length > 0) {
      seenTitle.add("hot series");
      out.push({ id: "hotSeries", title: "Hot Series", tabId: 0, items: hotSeries });
    }

    for (const sec of raw) {
      const key = String(sec.title || "").trim().toLowerCase();
      if (!key || seenTitle.has(key)) continue;
      seenTitle.add(key);
      const cleanItems = (sec.items || []).filter((i) => i && !isAdultItem(i));
      if (cleanItems.length > 0) {
        out.push({ ...sec, items: cleanItems });
      }
    }
    return out;
  }, [trending, trendingTV, tabOperatingSections, server4Sections, server5Sections, desktopServers]);

  const heroSlides = useMemo(() => {
    // Hero only from Hot Movies + Hot Series — first two sections
    const hotMovies = server1Sections.find((s) => s.id === "hotMovies" || /hot.?movie/i.test(s.title || ""));
    const hotSeries = server1Sections.find((s) => s.id === "hotSeries" || /hot.?serie/i.test(s.title || ""));
    const combined = [
      ...(hotMovies?.items || []),
      ...(hotSeries?.items || []),
    ].filter((i) => i && (i.backdrop_path || i.poster_path || i.coverUrl));
    // Interleave: movie, series, movie, series...
    const movies = combined.filter((i) => i.media_type === "movie");
    const series = combined.filter((i) => i.media_type === "tv");
    const interleaved = [];
    const len = Math.max(movies.length, series.length);
    for (let i = 0; i < len && interleaved.length < 8; i++) {
      if (movies[i]) interleaved.push(movies[i]);
      if (series[i] && interleaved.length < 8) interleaved.push(series[i]);
    }
    return interleaved.length > 0 ? interleaved : (server1Sections[0]?.items || []).slice(0, 8);
  }, [server1Sections]);

  // All items for batch ratings fetch
  const allItems = useMemo(
    () => [
      ...inProgress,
      ...trending.map((i) => ({ ...i, media_type: "movie" })),
      ...trendingTV.map((i) => ({ ...i, media_type: "tv" })),
    ],
    [inProgress, trending, trendingTV],
  );

  const { ratingsMap, ageLimitSetting } = useRatings(allItems);

  // Enrich ratingsMap with restricted flag for carousels
  const enrichedRatingsMap = useMemo(() => {
    const out = {};
    for (const [k, v] of Object.entries(ratingsMap)) {
      out[k] = { ...v, restricted: isRestricted(v.minAge, ageLimitSetting) };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ratingsMap, ageLimitSetting]);

  // Modal state for full category collection (matches mobile sliding sheet)
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catModalTitle, setCatModalTitle] = useState("");
  const [catModalItems, setCatModalItems] = useState([]);
  const [catModalSection, setCatModalSection] = useState(null);

  const handleOpenCategoryModal = useCallback((title, items, section = null) => {
    setCatModalTitle(title);
    setCatModalItems(items || []);
    setCatModalSection(section || null);
    setCatModalOpen(true);
  }, []);

  // Sync tabOperating and moviebox categories with global categoryApi cache
  useEffect(() => {
    const all = [...(tabOperatingSections || []), ...(movieboxCategories || [])];
    if (all.length > 0) {
      setGlobalTabSectionCache(all);
    }
  }, [tabOperatingSections, movieboxCategories]);

  const [adultAllowed, setAdultAllowed] = useState(() => isAdultContentAllowed());
  useEffect(() => {
    const onAdultChange = () => setAdultAllowed(isAdultContentAllowed());
    window.addEventListener("cineflix:adult-content-changed", onAdultChange);
    window.addEventListener("cineflix:adult-filter-changed", onAdultChange);
    return () => {
      window.removeEventListener("cineflix:adult-content-changed", onAdultChange);
      window.removeEventListener("cineflix:adult-filter-changed", onAdultChange);
    };
  }, []);

  const isCustomServer = contentServer === "server4" || contentServer === "server5";
  const rawCustomSections = contentServer === "server4" ? server4Sections : (contentServer === "server5" ? server5Sections : []);
  const customSections = useMemo(() => {
    if (adultAllowed) return rawCustomSections;
    return (rawCustomSections || [])
      .filter((sec) => {
        const t = String(sec?.title || "");
        return !isAdultCategory(t) && !/\b18\+|\badult\b|\berotic\b|\bnsfw\b|\bxxx\b/i.test(t);
      })
      .map((sec) => ({
        ...sec,
        items: (sec.items || []).filter((i) => i && !isAdultItem(i)),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [rawCustomSections, adultAllowed]);
  const activeHeroSlides = isCustomServer ? (customSections?.[0]?.items?.slice(0, 8) || []) : heroSlides;
  const isHomeLoading = isCustomServer ? (loadingCustomServer && customSections.length === 0) : loading;

  return (
    <div className="fade-in">
      {/* ── Top bar: Bold CINEFLIX left + Search centered + Server 1/2 & Categories right ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "14px 28px 10px",
      }}>
        {/* Bold CINEFLIX wordmark (white CINE + red FLIX) */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 38,
            fontSize: 28,
            fontWeight: 900,
            fontFamily: "var(--font-display), sans-serif",
            letterSpacing: "1.5px",
            lineHeight: 1,
            userSelect: "none",
            flexShrink: 0,
          }}
        >
          <span style={{ color: "var(--text, #ffffff)" }}>CINE</span>
          <span style={{ color: "#e50914" }}>FLIX</span>
        </div>

        {/* Search bar — centered */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flex: "1 1 260px",
            maxWidth: 420,
            height: 38,
            borderRadius: 24,
            background: "var(--surface2, rgba(255,255,255,0.08))",
            border: "1px solid var(--border, rgba(255,255,255,0.10))",
            padding: "0 16px",
            gap: 10,
            cursor: "text",
            margin: "0 auto",
            backdropFilter: "blur(10px)",
          }}
          onClick={onSearch}
        >
          <span style={{ color: "var(--text3, rgba(255,255,255,0.45))", lineHeight: 0, flexShrink: 0 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
          </span>
          <span style={{ flex: 1, fontSize: 13, color: "var(--text3, rgba(255,255,255,0.42))", userSelect: "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            Search movies, series, anime...
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: "rgba(255,255,255,0.45)",
              background: "rgba(255,255,255,0.07)",
              padding: "2px 7px",
              borderRadius: 6,
              letterSpacing: 0.4,
              flexShrink: 0,
              userSelect: "none",
            }}
          >
            Ctrl K
          </span>
        </div>

        {/* Right group: Server 1, Server 2, Categories */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {onSelectServer && (desktopServers && desktopServers.length > 0
            ? desktopServers
            : [
                { id: "server1", label: "Server 1", enabled: true },
                // { id: "server2", label: "Server 2", enabled: false },
                // { id: "server3", label: "Server 3", enabled: false },
                { id: "server4", label: "Server 4", enabled: true },
                { id: "server5", label: "Server 5", enabled: true },
              ]
          ).filter((srv) => srv.enabled !== false).map((srv) => {
            const active = contentServer === srv.id;
            return (
              <button
                key={srv.id}
                type="button"
                onClick={() => onSelectServer(srv.id)}
                style={{
                  height: 38,
                  padding: "0 15px",
                  borderRadius: 24,
                  border: active ? "none" : "1px solid var(--border, rgba(255,255,255,0.14))",
                  background: active ? "var(--red)" : "var(--surface2, rgba(255,255,255,0.07))",
                  boxShadow: "none",
                  color: active ? "#fff" : "var(--text, #fff)",
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 500,
                  cursor: "pointer",
                  letterSpacing: "0.2px",
                  transition: "background 0.2s, box-shadow 0.2s",
                }}
              >
                {srv.label}
              </button>
            );
          })}

          {onCategories && (
            <button
              type="button"
              onClick={onCategories}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                height: 38,
                padding: "0 16px",
                borderRadius: 24,
                border: "1px solid var(--border, rgba(255,255,255,0.14))",
                background: "var(--surface2, rgba(255,255,255,0.07))",
                color: "var(--text, #fff)",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <rect x="2" y="2" width="9" height="9" rx="2"/><rect x="13" y="2" width="9" height="9" rx="2"/><rect x="2" y="13" width="9" height="9" rx="2"/><rect x="13" y="13" width="9" height="9" rx="2"/>
              </svg>
              <span>Categories</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Offline ── */}
      {offline && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "60vh",
            gap: 16,
            color: "var(--text2)",
          }}
        >
          <div style={{ fontSize: 48 }}>📡</div>
          <div style={{ fontSize: 20, fontWeight: 600, color: "var(--text)" }}>
            No internet connection
          </div>
          <div style={{ fontSize: 14, color: "var(--text3)" }}>
            Trending and search require an internet connection. Your downloads
            and library still work offline.
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 8 }}
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {!offline && isHomeLoading && (
        <div className="loader">
          <div className="spinner" />
        </div>
      )}

      {/* ── Hero (Netout-style 3s auto-rotating showcase) ── */}
      {!isHomeLoading && activeHeroSlides.length > 0 && (
        <NetoutHero
          items={activeHeroSlides}
          labelPrefix={contentServer === "server5" ? "Server 5" : (contentServer === "server4" ? "Server 4" : "Trending")}
          apiKey={apiKey}
          onSelect={onSelect}
        />
      )}

      {/* ── Pinned & New Releases (Backend Spotlight commented out for now) ──
      {!offline && spotlightPinned.length > 0 && (
        <ScrollRow
          key="spotlight_pinned"
          title="Pinned"
          items={spotlightPinned}
          onSelect={onSelect}
          watched={watched}
          onMarkWatched={onMarkWatched}
          onMarkUnwatched={onMarkUnwatched}
          progress={progress}
          enrichedRatingsMap={enrichedRatingsMap}
          onOpenMore={handleOpenCategoryModal}
        />
      )}

      {!offline && spotlightNewReleases.length > 0 && (
        <ScrollRow
          key="spotlight_new_releases"
          title="New Releases"
          items={spotlightNewReleases}
          onSelect={onSelect}
          watched={watched}
          onMarkWatched={onMarkWatched}
          onMarkUnwatched={onMarkUnwatched}
          progress={progress}
          enrichedRatingsMap={enrichedRatingsMap}
          onOpenMore={handleOpenCategoryModal}
        />
      )}
      */}

      {/* ── Continue Watching (if user has in-progress items) ── */}
      {(() => {
        const prefix = contentServer === "server4" ? "directmlbd:" : (contentServer === "server5" ? "play4u:" : "");
        const resumeItems = isCustomServer
          ? (inProgress || []).filter(
              (h) =>
                String(h.id || "").startsWith(prefix) ||
                String(h.subjectId || "").startsWith(prefix),
            )
          : inProgress;
        return resumeItems && resumeItems.length > 0 ? (
          <ScrollRow
            key={`continue_${contentServer}`}
            title="Continue Watching"
            items={resumeItems}
            onSelect={onSelect}
            watched={watched}
            onMarkWatched={onMarkWatched}
            onMarkUnwatched={onMarkUnwatched}
            progress={progress}
            enrichedRatingsMap={enrichedRatingsMap}
          />
        ) : null;
      })()}

      {/* ── Watch by OTT (Directly on Homepage, clean large Google icons without extra borders) ── */}
      {!offline && !isHomeLoading && (
        <WatchByOttRail
          onSelectOtt={(ott) =>
            handleOpenCategoryModal(ott.title, [], {
              id: ott.id,
              title: ott.title,
              mlbdPath: ott.mlbdPath,
              isOtt: true,
            })
          }
        />
      )}

      {/* ── Server 2 (MovieLinkBD) & Server 3 (MyFlixBD) Sections ── */}
      {isCustomServer && !isHomeLoading && customSections.map((sec) => (
        <ScrollRow
          key={`${contentServer}_${sec.title}`}
          title={sec.title}
          items={sec.items}
          section={{ ...sec, id: `${contentServer}_${sec.title}`, isStatic: true }}
          onSelect={onSelect}
          watched={watched}
          onMarkWatched={onMarkWatched}
          onMarkUnwatched={onMarkUnwatched}
          progress={progress}
          enrichedRatingsMap={enrichedRatingsMap}
          onOpenMore={handleOpenCategoryModal}
        />
      ))}

      {/* ── Server 1 (MovieBox) Exact tabOperating(0, 1) Sections (matches mobile app) ── */}
      {!isCustomServer && !isHomeLoading && server1Sections.map((sec) => (
        <ScrollRow
          key={sec.id || sec.title}
          title={sec.title}
          items={sec.items}
          section={sec}
          onSelect={onSelect}
          watched={watched}
          onMarkWatched={onMarkWatched}
          onMarkUnwatched={onMarkUnwatched}
          progress={progress}
          enrichedRatingsMap={enrichedRatingsMap}
          onOpenMore={handleOpenCategoryModal}
        />
      ))}

      {/* ── Full Category Collection Modal (matches mobile app sliding sheet) ── */}
      <CategoryCollectionModal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        categoryTitle={catModalTitle}
        categorySection={catModalSection}
        initialItems={catModalItems}
        onSelect={onSelect}
        watched={watched}
        onMarkWatched={onMarkWatched}
        onMarkUnwatched={onMarkUnwatched}
        progress={progress}
        enrichedRatingsMap={enrichedRatingsMap}
      />
    </div>
  );
}
