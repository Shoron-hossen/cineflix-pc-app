import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import MediaCard from "../components/MediaCard";
import { BackIcon } from "../components/Icons";
import { useRatings } from "../utils/useRatings";
import { isRestricted } from "../utils/ageRating";
import {
  isAdultCategory,
  isAdultItem,
  isAdultContentAllowed,
} from "../utils/isAdultCategory";
import { movieboxApi } from "../utils/movieboxApi";
import { browseDirectMlbdCategory } from "../utils/myflixApi";
import UnderPlayerAd from "../components/UnderPlayerAd";
import {
  ADSTERRA_SMARTLINK,
  ADSTERRA_ADULT_SMARTLINK,
  ADSTERRA_ADULT_SMARTLINK_V2,
} from "../utils/adManager";

// High-resolution Google favicon helper (256px crisp PNG) with fallback
const googleIcon = (domain) =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`;

// Watch by OTT platforms matching Mobile Server 6
const OTT_PLATFORMS = [
  { id: "ott-netflix", slug: "netflix", title: "Netflix", mlbdPath: "/ott/netflix", isOtt: true, domain: "netflix.com", fallbackLogo: "https://image.tmdb.org/t/p/original/rK1KljqmbvO9HQa1PBFLILWah72.png", accent: "#E50914", desc: "Netflix Originals & Top Picks" },
  { id: "ott-prime", slug: "prime", title: "Prime Video", mlbdPath: "/ott/prime", isOtt: true, domain: "primevideo.com", fallbackLogo: "https://image.tmdb.org/t/p/original/gMZdpavHmxFNnLpMHwVxfqeux2g.png", accent: "#00A8E1", desc: "Amazon Prime Exclusives" },
  { id: "ott-jiohotstar", slug: "jiohotstar", title: "JioHotstar", mlbdPath: "/ott/jiohotstar", isOtt: true, domain: "hotstar.com", fallbackLogo: "https://image.tmdb.org/t/p/original/ledoS6EgdjTNq8F1e6wubUQer18.png", accent: "#1F80E0", desc: "Hotstar Specials & Movies" },
  { id: "ott-sonyliv", slug: "sonyliv", title: "SonyLiv", mlbdPath: "/ott/sonyliv", isOtt: true, domain: "sonyliv.com", fallbackLogo: "https://image.tmdb.org/t/p/original/coM4QWbmIOa0xJ5cGR9BRmoV25B.png", accent: "#F59E0B", desc: "SonyLiv Originals & Series" },
  { id: "ott-zee5", slug: "zee5", title: "Zee5", mlbdPath: "/ott/zee5", isOtt: true, domain: "zee5.com", fallbackLogo: "", accent: "#A855F7", desc: "Zee5 Movies & Web Series" },
  { id: "ott-chorki", slug: "chorki", title: "Chorki", mlbdPath: "/ott/chorki", isOtt: true, domain: "chorki.com", fallbackLogo: "", accent: "#E11D48", desc: "Bangla Originals & Films" },
  { id: "ott-bongo", slug: "bongo", title: "Bongo", mlbdPath: "/ott/bongo", isOtt: true, domain: "bongobd.com", fallbackLogo: "", accent: "#DC2626", desc: "Bangladeshi Cinema & Natok" },
  { id: "ott-hoichoi", slug: "hoichoi", title: "Hoichoi", mlbdPath: "/ott/hoichoi", isOtt: true, domain: "hoichoi.tv", fallbackLogo: "https://image.tmdb.org/t/p/original/8dgAD4EzQWMsyudVwWCFg19998L.png", accent: "#E50914", desc: "Bengali Thrillers & Series" },
  { id: "ott-deepto", slug: "deepto", title: "Deepto Play", mlbdPath: "/ott/deepto", isOtt: true, domain: "deeptoplay.com", fallbackLogo: "", accent: "#2563EB", desc: "Deepto Originals & Dubs" },
  { id: "ott-iscreen", slug: "iscreen", title: "iScreen", mlbdPath: "/ott/iscreen", isOtt: true, domain: "iscreen.com.bd", fallbackLogo: "", accent: "#10B981", desc: "Bangla Movies & Dramas" },
  { id: "ott-mxplayer", slug: "mxplayer", title: "MX Player", mlbdPath: "/ott/mxplayer", isOtt: true, domain: "mxplayer.in", fallbackLogo: "", accent: "#3B82F6", desc: "MX Originals & Hindi Shows" },
  { id: "ott-crunchyroll", slug: "crunchyroll", title: "Crunchyroll", mlbdPath: "/ott/crunchyroll", isOtt: true, domain: "crunchyroll.com", fallbackLogo: "https://image.tmdb.org/t/p/original/uFL3c4Cq8M6WoLymlC5Y8bmGytV.png", accent: "#F97316", desc: "Top Anime Simulcasts" },
  { id: "ott-disney", slug: "disney", title: "Disney+", mlbdPath: "/ott/disney", isOtt: true, domain: "disneyplus.com", fallbackLogo: "https://image.tmdb.org/t/p/original/5eZ872CghnHFLB1j8grszbrx0dx.png", accent: "#2563EB", desc: "Disney, Pixar, Marvel & Star Wars" },
  { id: "ott-viki", slug: "viki", title: "Viki", mlbdPath: "/ott/viki", isOtt: true, domain: "viki.com", fallbackLogo: "https://image.tmdb.org/t/p/original/AoNsevRecTdVv4xQEf1oLRGO2yh.png", accent: "#0EA5E9", desc: "Korean & Asian Dramas" },
  { id: "ott-paramount", slug: "paramount", title: "Paramount+", mlbdPath: "/ott/paramount", isOtt: true, domain: "paramountplus.com", fallbackLogo: "https://image.tmdb.org/t/p/original/pkx3klJlwW5JdtaulvDx6hDNtch.png", accent: "#1D4ED8", desc: "Paramount Originals & Blockbusters" },
  { id: "ott-hbomax", slug: "hbomax", title: "HBO Max", mlbdPath: "/ott/hbomax", isOtt: true, domain: "max.com", fallbackLogo: "https://image.tmdb.org/t/p/original/skypuy7SXuugIQeYg0IglmzoKaS.png", accent: "#6366F1", desc: "HBO Series & Warner Bros" },
  { id: "ott-hulu", slug: "hulu", title: "Hulu", mlbdPath: "/ott/hulu", isOtt: true, domain: "hulu.com", fallbackLogo: "https://image.tmdb.org/t/p/original/44uAnmSqvA4yBOdbPWN8YgQHjWm.png", accent: "#22C55E", desc: "Hulu Originals & TV Hits" },
];

// Server 6 (Mobile Parity) + Curated Categories with rich gradient colors & crisp vector icons
const BASE_GENERAL_CATEGORIES = [
  { id: "s6-bangla", title: "Bangla", mlbdPath: "/language/bangla", iconType: "film", startColor: "#7B5B26", endColor: "#2C200D", desc: "Bangla movies, natoks & originals" },
  { id: "s6-bangla-dub", title: "Bangla Dub", mlbdPath: "/language/bangla-dubbed", iconType: "mic", startColor: "#8E243B", endColor: "#330B14", desc: "Top global hits dubbed in Bangla" },
  { id: "s6-english", title: "English", mlbdPath: "/language/english", iconType: "globe", startColor: "#1F5D6B", endColor: "#0B252C", desc: "Latest English movies & series" },
  { id: "s6-hollywood", title: "Hollywood", mlbdPath: "/language/english", iconType: "star", startColor: "#284B8C", endColor: "#0F1D3A", desc: "Hollywood blockbusters & global hits" },
  { id: "s6-bollywood", title: "Bollywood", mlbdPath: "/bollywood", iconType: "spark", startColor: "#9C421C", endColor: "#3B1708", desc: "Top Indian cinema & blockbusters" },
  { id: "s6-indonesian", title: "Indonesian", mlbdPath: "/language/indonesian", iconType: "compass", startColor: "#1E7145", endColor: "#0A2B19", desc: "Indonesian cinema, horror & action" },
  { id: "s6-kdrama", title: "K-Drama", mlbdPath: "/language/korean", iconType: "heart", startColor: "#5D348C", endColor: "#241238", desc: "Top Korean drama & K-series" },
  { id: "s6-horror", title: "Horror", mlbdPath: "/genre/horror", iconType: "ghost", startColor: "#6B1E24", endColor: "#26090B", desc: "Chilling horror & supernatural" },
  { id: "s6-thriller", title: "Thriller", mlbdPath: "/genre/thriller", iconType: "eye", startColor: "#36455E", endColor: "#141A26", desc: "Suspense, crime & psychological" },
  { id: "s6-action", title: "Action", mlbdPath: "/genre/action", iconType: "bolt", startColor: "#1C5F6E", endColor: "#0B2930", desc: "High-octane action & adventure" },
  { id: "s6-hindi", title: "Hindi", mlbdPath: "/language/hindi", iconType: "clapper", startColor: "#8C4A19", endColor: "#361B08", desc: "Hindi films & web series" },
  { id: "s6-hindi-dub", title: "Hindi Dub", mlbdPath: "/language/hindi-dubbed", iconType: "headset", startColor: "#2E6B4E", endColor: "#112B1E", desc: "South & Hollywood in Hindi dub" },
  { id: "mb-south-indian", title: "South Indian", iconType: "flame", startColor: "#9A3412", endColor: "#3B1206", desc: "Tamil & Telugu dubbed blockbusters" },
  { id: "mb-indian-drama", title: "Indian Drama", iconType: "tv", startColor: "#6D28D9", endColor: "#27104D", desc: "Top Indian drama & web series" },
  { id: "mb-anime", title: "Animes", iconType: "bolt", startColor: "#B45309", endColor: "#3D1C04", desc: "Top anime series & movies" },
  { id: "mb-western-tv", title: "Western TV", iconType: "tv", startColor: "#1D4ED8", endColor: "#0C1E57", desc: "Binge-worthy Western television" },
  { id: "mb-hot-movies", title: "Hot Movies", iconType: "film", startColor: "#B91C1C", endColor: "#420909", desc: "Most popular movies" },
  { id: "mb-hot-series", title: "Hot Series", iconType: "clapper", startColor: "#0F766E", endColor: "#072D2A", desc: "Most popular TV series" },
];

function CategoryVectorIcon({ type = "film", size = 38 }) {
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "#ffffff", strokeWidth: 1.85, strokeLinecap: "round", strokeLinejoin: "round" };
  switch (type) {
    case "mic":
      return <svg {...props}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0" /><line x1="12" y1="19" x2="12" y2="22" /><line x1="8" y1="22" x2="16" y2="22" /></svg>;
    case "globe":
      return <svg {...props}><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>;
    case "star":
      return <svg {...props}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>;
    case "spark":
      return <svg {...props}><path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3z" /></svg>;
    case "compass":
      return <svg {...props}><circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></svg>;
    case "heart":
      return <svg {...props}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>;
    case "ghost":
      return <svg {...props}><path d="M9 10h.01" /><path d="M15 10h.01" /><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z" /></svg>;
    case "eye":
      return <svg {...props}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>;
    case "bolt":
      return <svg {...props}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>;
    case "headset":
      return <svg {...props}><path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" /></svg>;
    case "flame":
      return <svg {...props}><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" /></svg>;
    case "tv":
      return <svg {...props}><rect x="2" y="7" width="20" height="15" rx="2" ry="2" /><polyline points="17 2 12 7 7 2" /></svg>;
    case "clapper":
      return <svg {...props}><path d="M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8H4z" /><path d="M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" /><line x1="8" y1="5" x2="10" y2="11" /><line x1="14" y1="5" x2="16" y2="11" /></svg>;
    default:
      return <svg {...props}><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="17" x2="22" y2="17" /><line x1="17" y1="7" x2="22" y2="7" /></svg>;
  }
}

function OttGoogleLogo({ platform, size = 76 }) {
  const [srcIdx, setSrcIdx] = useState(0);
  const sources = useMemo(() => {
    const list = [];
    if (platform.domain) list.push(googleIcon(platform.domain));
    if (platform.fallbackLogo) list.push(platform.fallbackLogo);
    return list;
  }, [platform.domain, platform.fallbackLogo]);

  const currentSrc = sources[srcIdx] || "";
  if (!currentSrc) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 18,
          background: `linear-gradient(135deg, ${platform.accent || "#e50914"}, rgba(18,18,26,0.95))`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: Math.round(size * 0.34),
          fontWeight: 900,
          color: "#fff",
          letterSpacing: "0.5px",
        }}
      >
        {(platform.title || "OTT").slice(0, 3).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={currentSrc}
      alt={platform.title}
      loading="lazy"
      onError={() => setSrcIdx((i) => i + 1)}
      style={{
        width: size,
        height: size,
        borderRadius: 16,
        objectFit: "contain",
        background: "rgba(255,255,255,0.06)",
        padding: 8,
        boxShadow: "0 6px 18px rgba(0,0,0,0.45)",
      }}
    />
  );
}

const BASE_ADULT_CATEGORIES = [];

function cleanTitle(raw) {
  if (!raw) return "";
  return raw.replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
}

function mapApiItem(item) {
  if (!item) return null;
  const id = String(item.subjectId || item.id || "");
  if (!id) return null;

  const poster =
    item.poster_path ||
    item.coverUrl ||
    item.cover?.url ||
    (typeof item.cover === "string" ? item.cover : "") ||
    item.thumbnail ||
    item.pic ||
    "";
  const backdrop = item.backdrop_path || poster;

  return {
    id,
    subjectId: id,
    title: item.title || item.name || "Untitled",
    name: item.title || item.name || "Untitled",
    poster_path: poster,
    backdrop_path: backdrop,
    overview: item.description || item.overview || "",
    vote_average: item.imdbRatingValue
      ? parseFloat(item.imdbRatingValue)
      : item.rating
      ? parseFloat(item.rating)
      : 0,
    release_date: item.releaseDate || item.year || "",
    media_type: item.subjectType === 2 ? "tv" : "movie",
    subjectType: item.subjectType || 1,
    genre: item.genre || "",
    adult: item.adult === true,
    hasResource: item.hasResource !== false,
    restrictKid: item.restrictKid,
    restrictLevel: item.restrictLevel,
    contentRating: item.contentRating || "",
    corner: item.corner || "",
    tags: item.tags || "",
  };
}

/**
 * Adult search helper:
 * MovieBox backend strictly enforces perPage <= 20 on subject-api/search.
 * We fetch two consecutive pages in parallel to deliver 40 items per batch.
 */
async function fetchAdultSearch(keyword, page = 1) {
  const p1 = (page - 1) * 2 + 1;
  const p2 = p1 + 1;
  try {
    const [res1, res2] = await Promise.all([
      movieboxApi.search(keyword, 0, p1, 20),
      movieboxApi.search(keyword, 0, p2, 20),
    ]);
    const items1 = res1?.data?.items || [];
    const items2 = res2?.data?.items || [];
    const combined = [...items1, ...items2];
    const totalCount = res1?.data?.pager?.totalCount || res2?.data?.pager?.totalCount;
    return {
      items: combined.length > 0 ? combined : items1,
      hasMore: items2.length > 0 || (res2?.data?.pager?.hasMore ?? false),
      totalCount,
    };
  } catch (err) {
    console.error("[Categories] fetchAdultSearch error:", err);
    const fallbackRes = await movieboxApi.search(keyword, 0, page, 20);
    return {
      items: fallbackRes?.data?.items || [],
      hasMore: fallbackRes?.data?.pager?.hasMore ?? true,
      totalCount: fallbackRes?.data?.pager?.totalCount,
    };
  }
}

function isCleanCategoryItem(item) {
  if (!item) return false;
  if (item.hasResource === false) return false;
  const poster = item.poster_path || item.coverUrl || "";
  if (typeof poster !== "string" || !poster.startsWith("http")) return false;
  if (item.subjectType === 3 || item.subjectType === 6 || item.subjectType === 7 || item.subjectType === 9) return false;
  const corner = String(item.corner || "").toLowerCase();
  if (corner.includes("soon") || corner.includes("upcoming") || corner.includes("cam")) return false;
  const t = String(item.title || item.name || "").toLowerCase();
  if (
    !t ||
    t.includes("[cam]") ||
    t.includes("coming soon") ||
    /\b(ncert|rs aggarwal|class[-\s]?(6|7|8|9|10|11|12)|one shot|guldasta)\b/i.test(t)
  ) {
    return false;
  }
  const rel = String(item.release_date || "").trim();
  if (rel.length >= 10) {
    const parsed = Date.parse(rel);
    if (!Number.isNaN(parsed) && parsed > Date.now()) return false;
  }
  return true;
}

async function fetchSubjectListBatch(params, page = 1) {
  const p1 = (page - 1) * 2 + 1;
  const p2 = p1 + 1;
  const [r1, r2] = await Promise.all([
    movieboxApi.getSubjectList({ ...params, page: p1, perPage: 20 }).catch(() => null),
    movieboxApi.getSubjectList({ ...params, page: p2, perPage: 20 }).catch(() => null),
  ]);
  const i1 = r1?.data?.items || [];
  const i2 = r2?.data?.items || [];
  const combined = [...i1, ...i2];
  const hasMore =
    Boolean(r2?.data?.pager?.hasMore) ||
    i2.length >= 15 ||
    (i2.length === 0 && Boolean(r1?.data?.pager?.hasMore));
  return {
    items: combined,
    hasMore,
    totalCount: r1?.data?.pager?.totalCount || r2?.data?.pager?.totalCount,
  };
}

// Persistent real first-card poster cache + instant page-1 in-memory cache
const CAT_THUMBS_STORAGE_KEY = "cineflix_cat_real_thumbs_v1";
const CAT_THUMBS_TTL_MS = 6 * 60 * 60 * 1000;
const _categoryPage1Cache = new Map();

function readCachedCategoryThumbs() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAT_THUMBS_STORAGE_KEY) || "null");
    if (raw && raw.ts && Date.now() - raw.ts < CAT_THUMBS_TTL_MS && raw.thumbs) {
      return raw.thumbs;
    }
  } catch {}
  return {};
}

function writeCachedCategoryThumbs(thumbs) {
  try {
    localStorage.setItem(CAT_THUMBS_STORAGE_KEY, JSON.stringify({ ts: Date.now(), thumbs }));
  } catch {}
}

/**
 * Highly targeted content fetcher:
 * Ensures exact, authentic movies/series from MovieBox API for each category
 * WITHOUT wrong movies or random fuzzy text searches.
 */
async function fetchCategoryApiContent(category, page = 1) {
  const title = (category.title || "").toLowerCase();

  // 1. Bollywood: Indian Hindi movies sorted by Score (no foreign Hindi-dubbed mix)
  if (title.includes("bollywood")) {
    return fetchSubjectListBatch({ subjectType: 1, country: "India", classify: "Hindi dub", sort: "Score" }, page);
  }

  // 2. Hollywood: United States Original Audio movies sorted by Score
  if (title.includes("hollywood")) {
    return fetchSubjectListBatch({ subjectType: 1, country: "United States", classify: "Original Audio", sort: "Score" }, page);
  }

  // 3. South Indian: Indian Tamil & Telugu movies sorted by Score
  if (title.includes("south indian")) {
    const [tamilBatch, teluguBatch] = await Promise.all([
      fetchSubjectListBatch({ subjectType: 1, country: "India", classify: "Tamil dub", sort: "Score" }, page),
      fetchSubjectListBatch({ subjectType: 1, country: "India", classify: "Telugu dub", sort: "Score" }, page),
    ]);
    return {
      items: [...(tamilBatch.items || []), ...(teluguBatch.items || [])],
      hasMore: Boolean(tamilBatch.hasMore || teluguBatch.hasMore),
      totalCount: tamilBatch.totalCount || teluguBatch.totalCount,
    };
  }

  // 4. Indian Drama: Indian TV Series sorted by Score
  if (title.includes("indian drama")) {
    return fetchSubjectListBatch({ subjectType: 2, country: "India", sort: "Score" }, page);
  }

  // 5. Korean Drama: Korean TV Series sorted by Score
  if (title.includes("korean drama") || title.includes("k-drama")) {
    return fetchSubjectListBatch({ subjectType: 2, country: "Korea", sort: "Score" }, page);
  }

  // 6. Animes: Use MovieBox dedicated Anime tab (tabId=8) on page 1 + Japanese Animation TV Score on page 2+
  if (title.includes("anime") && !title.includes("hentai")) {
    if (page === 1) {
      const [tab8Res, scoreBatch] = await Promise.all([
        movieboxApi.getTabOperating(8, 1).catch(() => null),
        fetchSubjectListBatch({ subjectType: 2, genre: "Animation", country: "Japan", sort: "Score" }, 1).catch(() => ({ items: [] })),
      ]);
      const tab8Items = [];
      const rawSecs = tab8Res?.data?.items || [];
      for (const sec of rawSecs) {
        const secTitle = sec?.title || sec?.name || "";
        if (!secTitle || isAdultCategory(secTitle, 8) || /hentai|ecchi|r-?18|18\+|adult/i.test(secTitle)) continue;
        const subs = sec.subjects || sec.items || sec.verticalStyleSubjects || [];
        for (const s of subs) tab8Items.push(s);
      }
      const combined = [...tab8Items, ...(scoreBatch?.items || [])];
      return {
        items: combined,
        hasMore: true,
        totalCount: scoreBatch?.totalCount || combined.length,
      };
    }
    return fetchSubjectListBatch({ subjectType: 2, genre: "Animation", country: "Japan", sort: "Score" }, page);
  }

  // 7. Western TV: United States TV Series sorted by Score
  if (title.includes("western tv")) {
    return fetchSubjectListBatch({ subjectType: 2, country: "United States", sort: "Score" }, page);
  }

  // 8. New Bengali Movies: Bangladesh + Bengali dub movies sorted by Score/Latest
  if (title.includes("bengali")) {
    const [bdBatch, dubBatch] = await Promise.all([
      fetchSubjectListBatch({ subjectType: 1, country: "Bangladesh", sort: "Score" }, page),
      fetchSubjectListBatch({ subjectType: 1, classify: "Bengali dub", sort: "Latest" }, page),
    ]);
    return {
      items: [...(bdBatch.items || []), ...(dubBatch.items || [])],
      hasMore: Boolean(bdBatch.hasMore || dubBatch.hasMore),
      totalCount: bdBatch.totalCount || dubBatch.totalCount,
    };
  }

  // 9. Hot Movies
  if (title.includes("hot movie")) {
    return fetchSubjectListBatch({ subjectType: 1, sort: "Hottest" }, page);
  }

  // 10. Hot Series
  if (title.includes("hot series")) {
    return fetchSubjectListBatch({ subjectType: 2, sort: "Hottest" }, page);
  }

  // ─── 18+ & ADULT CATEGORIES ───
  // Porn Top Videos: fetches genuine adult explicit video studios
  if (title.includes("porn")) {
    const term = page % 2 === 1 ? "brazzers" : "pornstar";
    return fetchAdultSearch(term, page);
  }

  // Vivamax Movies: fetches pure Vivamax catalog
  if (title.includes("vivamax")) {
    const terms = ["Vivamax", "Vivamax Exclusive", "Vivamax Original", "Vivamax Movies"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Indian 18+ / Ullu / 18+ Dramas: fetches Charmsukh, Palang Tod, Bhabhi series
  if (title.includes("indian 18") || title.includes("ullu") || title.includes("18+ drama")) {
    const terms = ["Charmsukh", "Palang Tod", "Kavita Bhabhi", "Riti Riwaj", "Chull", "Ullu"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Japanese 18+
  if (title.includes("japanese 18")) {
    const terms = ["Japanese 18+", "There Is a Japanese Woman in My Room", "Watery Woman", "Japanese Erotic", "AV Idol"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Korea 18+
  if (title.includes("korean 18") || title.includes("korea 18")) {
    const terms = ["Korean Adult", "Sister-in-law", "Purpose of Reunion", "World of Adultery", "Taste of Love", "Erotic Tutoring"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Chinese 18+
  if (title.includes("chinese 18")) {
    const terms = ["Chinese Kamasutra", "Chinese Torture Chamber", "Chinese Erotic"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Hentai Anime
  if (title.includes("hentai")) {
    const terms = ["Hentai", "Ecchi Anime", "Adult Anime 18+"];
    const term = terms[(page - 1) % terms.length];
    return fetchAdultSearch(term, page);
  }

  // Late Night Shorts
  if (title.includes("late night") || title.includes("late-night")) {
    return fetchAdultSearch("Late Night", page);
  }

  // Tronx Collection
  if (title.includes("tronx") || title.includes("tbonx")) {
    return fetchAdultSearch("Tronx", page);
  }

  // Cinepop Collection
  if (title.includes("cinepop")) {
    return fetchAdultSearch("Cinepop", page);
  }

  // Universal Adult Content Fallback: Any other adult category or subcategory
  if (category.isAdult || category.tabId === 9 || isAdultCategory(category.title, category.tabId)) {
    const fallbackTerm = cleanTitle(category.title).replace(/18\+/gi, "").trim() || "Adult";
    return fetchAdultSearch(fallbackTerm, page);
  }

  // Generic fallback
  const res = await movieboxApi.getSubjectList({ sort: "Hottest", page, perPage: 20 });
  return {
    items: res?.data?.items || [],
    hasMore: res?.data?.pager?.hasMore ?? true,
    totalCount: res?.data?.pager?.totalCount,
  };
}

export default function CategoriesPage({
  movieboxCategories,
  tabOperatingSections,
  loading,
  onSelect,
  watched,
  onMarkWatched,
  onMarkUnwatched,
}) {
  const [selectedCat, setSelectedCat] = useState(null);
  const [loadedVideos, setLoadedVideos] = useState([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [adultAllowed, setAdultAllowed] = useState(() => isAdultContentAllowed());
  const [filterQuery, setFilterQuery] = useState("");

  const activeCategoryRef = useRef(null);
  const loadMoreObserverRef = useRef(null);
  const sentinelRef = useRef(null);

  // Sync adult content setting
  useEffect(() => {
    const handler = () => {
      const allowed = isAdultContentAllowed();
      setAdultAllowed(allowed);
      if (!allowed && selectedCat?.isAdult) {
        setSelectedCat(null);
        setLoadedVideos([]);
      }
    };
    window.addEventListener("cineflix:adult-content-changed", handler);
    window.addEventListener("cineflix:adult-filter-changed", handler);
    return () => {
      window.removeEventListener("cineflix:adult-content-changed", handler);
      window.removeEventListener("cineflix:adult-filter-changed", handler);
    };
  }, [selectedCat]);

  // Build unified categories list: Mobile Server 6 categories + curated collections
  const categoriesList = useMemo(() => {
    const base = BASE_GENERAL_CATEGORIES;

    const map = new Map();
    base.forEach((c) => {
      map.set(cleanTitle(c.title).toLowerCase(), { ...c, items: [] });
    });

    // Populate clean initial preview items only if an API section directly matches one of the curated non-mlbd categories
    const extraSections = [
      ...(Array.isArray(tabOperatingSections) ? tabOperatingSections : []),
      ...(Array.isArray(movieboxCategories) ? movieboxCategories : []),
    ];

    if (extraSections.length > 0) {
      extraSections.forEach((sec) => {
        if (!sec || !sec.title) return;
        const isAdultSec = Boolean(
          sec.isAdult ||
          sec.tabId === 9 ||
          isAdultCategory(sec.title, sec.tabId) ||
          BASE_ADULT_CATEGORIES.some(
            (b) => b.id === sec.id || b.title?.toLowerCase() === sec.title?.toLowerCase()
          )
        );
        if (isAdultSec) return;

        const cleaned = cleanTitle(sec.title);
        const lowerKey = cleaned.toLowerCase();
        const mappedItems = (sec.items || [])
          .map((it) => (it && it.poster_path ? it : mapApiItem(it)))
          .filter((it) => it && !isAdultItem(it) && isCleanCategoryItem(it));

        if (mappedItems.length === 0) return;

        for (const [baseKey, catObj] of map.entries()) {
          if (lowerKey === baseKey && !catObj.mlbdPath) {
            if (!catObj.items || catObj.items.length === 0) {
              catObj.items = mappedItems;
            }
            return;
          }
        }
      });
    }

    return Array.from(map.values());
  }, [adultAllowed, tabOperatingSections, movieboxCategories]);

  // Filtered categories & OTT platforms for search bar in default view
  const displayOttPlatforms = useMemo(() => {
    if (!filterQuery.trim()) return OTT_PLATFORMS;
    const q = filterQuery.toLowerCase();
    return OTT_PLATFORMS.filter(
      (o) => o.title.toLowerCase().includes(q) || (o.desc && o.desc.toLowerCase().includes(q))
    );
  }, [filterQuery]);

  const displayCategories = useMemo(() => {
    if (!filterQuery.trim()) return categoriesList;
    const q = filterQuery.toLowerCase();
    return categoriesList.filter(
      (c) => c.title.toLowerCase().includes(q) || (c.desc && c.desc.toLowerCase().includes(q))
    );
  }, [categoriesList, filterQuery]);

  // Real first-card poster thumbnails per category (cached in localStorage, never fake/mismatched)
  const [catThumbs, setCatThumbs] = useState(() => readCachedCategoryThumbs());

  // Lightweight background hydration of each category's REAL first card poster & page-1 cache
  useEffect(() => {
    if (selectedCat) return;
    let alive = true;
    const queue = categoriesList.filter((cat) => {
      if (catThumbs[cat.id] && _categoryPage1Cache.has(cat.id)) return false;
      if (cat.items?.[0]?.poster_path && !_categoryPage1Cache.has(cat.id)) {
        // Seed real poster immediately from tabOperating if available
        return !catThumbs[cat.id];
      }
      return !catThumbs[cat.id];
    });
    if (queue.length === 0) return;

    const runWorker = async (list) => {
      let idx = 0;
      const worker = async () => {
        while (alive && idx < list.length) {
          const cat = list[idx++];
          try {
            const isDirectMlbd = Boolean(cat.mlbdPath);
            const res = isDirectMlbd
              ? await browseDirectMlbdCategory(cat.mlbdPath, 1)
              : await fetchCategoryApiContent(cat, 1);
            if (!alive) return;
            const rawItems = res?.items || [];
            const mapped = isDirectMlbd ? rawItems : rawItems.map(mapApiItem).filter(Boolean);
            const safe = mapped.filter((it) => {
              if (!it || isAdultItem(it)) return false;
              if (!isDirectMlbd && !isCleanCategoryItem(it)) return false;
              return Boolean(it.poster_path && typeof it.poster_path === "string" && it.poster_path.startsWith("http"));
            });
            if (safe.length > 0) {
              _categoryPage1Cache.set(cat.id, {
                items: safe,
                hasMore: res?.hasMore ?? true,
                totalCount: res?.totalCount ?? null,
              });
              const firstPoster = safe[0].poster_path;
              setCatThumbs((prev) => {
                if (prev[cat.id] === firstPoster) return prev;
                const next = { ...prev, [cat.id]: firstPoster };
                writeCachedCategoryThumbs(next);
                return next;
              });
            }
          } catch {}
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    };

    runWorker(queue);
    return () => { alive = false; };
  }, [categoriesList, selectedCat]);

  // Fetch category videos with instant cache + target accuracy
  const fetchCategoryPage = useCallback(
    async (category, pageToFetch, isAppend = false) => {
      const catTitle = (category.title || "").toLowerCase();
      if (!isAppend && pageToFetch === 1 && _categoryPage1Cache.has(category.id)) {
        const cached = _categoryPage1Cache.get(category.id);
        setLoadedVideos(cached.items);
        if (cached.totalCount != null) setTotalCount(cached.totalCount);
        setHasMore(cached.hasMore);
        setPage(1);
        setLoadingVideos(false);
        return;
      }
      if (isAppend) {
        setLoadingMore(true);
      } else {
        setLoadingVideos(true);
      }

      try {
        console.log(`[Categories] Loading ${category.title} page ${pageToFetch}...`);
        const isDirectMlbd = Boolean(category.mlbdPath);
        const res = isDirectMlbd
          ? await browseDirectMlbdCategory(category.mlbdPath, pageToFetch)
          : await fetchCategoryApiContent(category, pageToFetch);

        if (activeCategoryRef.current !== category.id) {
          return; // Category switched, discard
        }

        const rawItems = res?.items || [];
        const total = res?.totalCount != null ? Number(res.totalCount) : null;
        const apiHasMore = res?.hasMore ?? (rawItems.length > 0);

        const mapped = isDirectMlbd ? rawItems : rawItems.map(mapApiItem).filter(Boolean);

        // Strict content safety: general categories MUST NEVER contain adult content
        const isAdultCat = Boolean(
          category.isAdult ||
          category.tabId === 9 ||
          isAdultCategory(category.title, category.tabId) ||
          BASE_ADULT_CATEGORIES.some(
            (b) => b.id === category.id || b.title?.toLowerCase() === category.title?.toLowerCase()
          )
        );
        const isKoreanDrama = category.id === "mb-korean-drama" || catTitle.includes("korean drama");
        const safeItems = mapped.filter((item) => {
          if (isAdultCat) return true;
          if (isAdultItem(item)) return false;
          if (!isDirectMlbd && !isCleanCategoryItem(item)) return false;
          if (isKoreanDrama) {
            return item.subjectType === 2 || item.media_type === "tv";
          }
          return true;
        });

        if (!isAppend && pageToFetch === 1 && safeItems.length > 0) {
          _categoryPage1Cache.set(category.id, {
            items: safeItems,
            hasMore: apiHasMore && rawItems.length > 0,
            totalCount: total,
          });
          const firstPoster = safeItems[0]?.poster_path;
          if (firstPoster && firstPoster.startsWith("http")) {
            setCatThumbs((prev) => {
              if (prev[category.id] === firstPoster) return prev;
              const next = { ...prev, [category.id]: firstPoster };
              writeCachedCategoryThumbs(next);
              return next;
            });
          }
        }

        setLoadedVideos((prev) => {
          if (!isAppend) {
            const seen = new Set();
            const list = [];

            // 1. First add authentic curated items from category.items if available
            if (category.items && category.items.length > 0) {
              for (const init of category.items) {
                if (!seen.has(init.id)) {
                  if (isAdultCat || !isAdultItem(init)) {
                    seen.add(init.id);
                    list.push(init);
                  }
                }
              }
            }

            // 2. Then add fetched items
            for (const item of safeItems) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                list.push(item);
              }
            }
            return list;
          } else {
            const seen = new Set(prev.map((i) => i.id));
            const nextList = [...prev];
            for (const item of safeItems) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                nextList.push(item);
              }
            }
            return nextList;
          }
        });

        if (total != null) setTotalCount(total);
        setHasMore(apiHasMore && rawItems.length > 0);
        setPage(pageToFetch);
      } catch (err) {
        console.error(`[Categories] Error loading ${category.title}:`, err);
        if (!isAppend && category.items?.length > 0) {
          setLoadedVideos(category.items);
        }
      } finally {
        if (activeCategoryRef.current === category.id) {
          setLoadingVideos(false);
          setLoadingMore(false);
        }
      }
    },
    []
  );

  // Handle category selection
  const handleSelectCategory = useCallback(
    (category) => {
      setSelectedCat(category);
      activeCategoryRef.current = category.id;
      setPage(1);
      setHasMore(true);
      setTotalCount(null);

      // Instantly paint authentic preview items if available
      if (category.items && category.items.length > 0) {
        setLoadedVideos(category.items);
      } else {
        setLoadedVideos([]);
      }

      // Fetch massive live collection from MovieBox API
      fetchCategoryPage(category, 1, false);
      const scrollRoot = document.querySelector(".main");
      if (scrollRoot) {
        scrollRoot.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [fetchCategoryPage]
  );

  // Load more videos button handler
  const handleLoadMore = useCallback(() => {
    if (loadingMore || loadingVideos || !hasMore || !selectedCat) return;
    fetchCategoryPage(selectedCat, page + 1, true);
  }, [loadingMore, loadingVideos, hasMore, selectedCat, page, fetchCategoryPage]);

  // Infinite scroll observer: only observe when initial videos are loaded and NOT currently loading
  useEffect(() => {
    if (!selectedCat || !hasMore || loadingMore || loadingVideos || loadedVideos.length === 0) return;

    if (loadMoreObserverRef.current) {
      loadMoreObserverRef.current.disconnect();
    }

    const scrollRoot = document.querySelector(".main");
    loadMoreObserverRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loadingVideos) {
          handleLoadMore();
        }
      },
      { root: scrollRoot || null, rootMargin: "100px" }
    );

    if (sentinelRef.current) {
      loadMoreObserverRef.current.observe(sentinelRef.current);
    }

    return () => {
      if (loadMoreObserverRef.current) {
        loadMoreObserverRef.current.disconnect();
      }
    };
  }, [selectedCat, hasMore, loadingMore, loadingVideos, loadedVideos.length, handleLoadMore]);

  // Horizontal gradient banner category card using ONLY the real first card poster from inside that category
  const renderCategoryCard = useCallback(
    (cat) => {
      const start = cat.startColor || "#2A2A38";
      const end = cat.endColor || "#12121A";
      const bgPoster = catThumbs[cat.id] || cat.items?.[0]?.poster_path || cat.items?.[0]?.coverUrl || "";
      return (
        <div
          key={cat.id}
          onClick={() => handleSelectCategory(cat)}
          style={{
            position: "relative",
            background: `linear-gradient(90deg, ${start} 0%, ${end} 100%)`,
            border: "none",
            borderRadius: 16,
            padding: "0 24px",
            cursor: "pointer",
            transition: "transform 0.18s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.18s ease",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 112,
            boxShadow: "0 6px 18px rgba(0, 0, 0, 0.35)",
            overflow: "hidden",
            contain: "layout style paint",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "translateY(-3px) scale(1.015)";
            e.currentTarget.style.boxShadow = `0 12px 26px ${start}55`;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "translateY(0) scale(1)";
            e.currentTarget.style.boxShadow = "0 6px 18px rgba(0, 0, 0, 0.35)";
          }}
        >
          {/* Real first-card poster softly blended on the right side */}
          {bgPoster && (
            <>
              <img
                src={bgPoster}
                alt=""
                loading="lazy"
                decoding="async"
                style={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  height: "100%",
                  width: "54%",
                  objectFit: "cover",
                  opacity: 0.45,
                  pointerEvents: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(90deg, ${start} 0%, ${start}E6 46%, transparent 100%)`,
                  pointerEvents: "none",
                }}
              />
            </>
          )}

          {/* Left title + crisp large icon without outer border box */}
          <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative", zIndex: 1, minWidth: 0 }}>
            <CategoryVectorIcon type={cat.iconType} size={42} />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 800,
                  color: "#fff",
                  letterSpacing: "-0.3px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {cat.title}
              </div>
              {cat.desc && (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "rgba(255, 255, 255, 0.78)",
                    marginTop: 3,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {cat.desc}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    },
    [handleSelectCategory, catThumbs]
  );

  // Lightweight, snappy media card renderer (no heavy per-card TMDB rating re-render storm)
  const renderMediaCard = useCallback(
    (item) => (
      <MediaCard
        key={`${item.media_type}_${item.id}`}
        item={item}
        onClick={() => onSelect(item)}
        progress={0}
        watched={watched}
        onMarkWatched={onMarkWatched}
        onMarkUnwatched={onMarkUnwatched}
      />
    ),
    [onSelect, watched, onMarkWatched, onMarkUnwatched]
  );

  if (loading && categoriesList.length === 0) {
    return (
      <div className="loader" style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div className="spinner" />
      </div>
    );
  }

  const isAdultSubcategory = Boolean(
    selectedCat?.isAdult ||
    selectedCat?.tabId === 9 ||
    isAdultCategory(selectedCat?.title, selectedCat?.tabId) ||
    BASE_ADULT_CATEGORIES.some((b) => b.id === selectedCat?.id || b.title?.toLowerCase() === selectedCat?.title?.toLowerCase())
  );

  // Dynamically calculate columns to ensure exactly 4 rows per ad placement on any display
  const [gridCols, setGridCols] = useState(() => {
    if (typeof window !== "undefined") {
      const w = window.innerWidth - 100;
      return Math.max(2, Math.floor(w / 176));
    }
    return 6;
  });

  useEffect(() => {
    const updateCols = () => {
      if (typeof window !== "undefined") {
        const w = window.innerWidth - 100;
        setGridCols(Math.max(2, Math.floor(w / 176)));
      }
    };
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  const adultChunkSize = Math.max(8, gridCols * 4); // Exactly 4 full rows of media cards

  const adultChunks = useMemo(() => {
    if (!isAdultSubcategory || loadedVideos.length === 0) return [];
    const chunks = [];
    for (let i = 0; i < loadedVideos.length; i += adultChunkSize) {
      chunks.push(loadedVideos.slice(i, i + adultChunkSize));
    }
    return chunks;
  }, [isAdultSubcategory, loadedVideos, adultChunkSize]);

  return (
    <div className="fade-in" style={{ padding: "28px 36px", minHeight: "100vh" }}>
      {/* ─── DEFAULT VIEW: ONLY SHOW CATEGORY CARDS / NAMES ─── */}
      {!selectedCat ? (
        <div>
          {/* Header */}
          <div style={{ marginBottom: 28, display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
            <div>
              <div
                className="section-title"
                style={{ fontSize: 36, marginBottom: 8, letterSpacing: "-0.5px", color: "#fff", fontWeight: 800 }}
              >
                Categories
              </div>
              <div style={{ color: "var(--text3)", fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span>{categoriesList.length} categories available</span>
                <span>•</span>
                <span>Select a category to explore</span>
              </div>
            </div>

            {/* Quick search input */}
            <div style={{ position: "relative", minWidth: 260 }}>
              <input
                type="text"
                placeholder="Search categories..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 16px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--surface2)",
                  color: "var(--text)",
                  fontSize: 13,
                  outline: "none",
                  transition: "border-color 0.2s",
                }}
              />
              {filterQuery && (
                <button
                  onClick={() => setFilterQuery("")}
                  style={{
                    position: "absolute",
                    right: 12,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "var(--text3)",
                    cursor: "pointer",
                    fontSize: 14,
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Gradient Category Banner Cards (real first-card posters, lightweight & snappy) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: 16,
              marginBottom: 48,
              contain: "layout style",
            }}
          >
            {displayCategories.map((cat) => renderCategoryCard(cat))}
          </div>
        </div>
      ) : (
        /* ─── SELECTED CATEGORY VIEW: ONLY THIS CATEGORY WITH HUGE COLLECTION ─── */
        <div>
          {/* Back & Switcher Bar */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
            <button
              onClick={() => {
                setSelectedCat(null);
                setLoadedVideos([]);
                const scrollRoot = document.querySelector(".main");
                if (scrollRoot) scrollRoot.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: "var(--surface2)",
                color: "#fff",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: "8px 16px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "var(--red)";
                e.currentTarget.style.background = "var(--surface3)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "var(--border)";
                e.currentTarget.style.background = "var(--surface2)";
              }}
            >
              <BackIcon />
              <span>Back to all Categories</span>
            </button>

            {/* Quick switcher tabs */}
            <div
              style={{
                display: "flex",
                gap: 8,
                overflowX: "auto",
                maxWidth: "65%",
                paddingBottom: 4,
                scrollbarWidth: "none",
              }}
            >
              {categoriesList.map((cat) => {
                const isActive = cat.id === selectedCat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleSelectCategory(cat)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 20,
                      background: isActive
                        ? "linear-gradient(135deg, var(--red), #b20710)"
                        : "var(--surface2)",
                      border: isActive ? "1px solid var(--red)" : "1px solid var(--border)",
                      color: isActive ? "#fff" : "var(--text2)",
                      fontSize: 12,
                      fontWeight: isActive ? 700 : 500,
                      whiteSpace: "nowrap",
                      cursor: "pointer",
                      transition: "all 0.15s",
                      flexShrink: 0,
                    }}
                  >
                    {cat.icon} {cat.title}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Banner Title */}
          <div
            style={{
              padding: "24px 28px",
              background: selectedCat.isAdult
                ? "linear-gradient(135deg, rgba(45, 12, 18, 0.95) 0%, rgba(20, 10, 14, 0.95) 100%)"
                : "linear-gradient(135deg, rgba(32, 32, 42, 0.9) 0%, rgba(18, 18, 24, 0.95) 100%)",
              border: selectedCat.isAdult
                ? "1px solid rgba(229, 9, 20, 0.5)"
                : "1px solid var(--border)",
              borderRadius: 14,
              marginBottom: 28,
              boxShadow: "0 6px 20px rgba(0, 0, 0, 0.35)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 8, flexWrap: "wrap" }}>
              {selectedCat.isOtt ? (
                <OttGoogleLogo platform={selectedCat} size={46} />
              ) : (
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    background: `linear-gradient(135deg, ${selectedCat.startColor || "#e50914"}, ${selectedCat.endColor || "#1a1a24"})`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CategoryVectorIcon type={selectedCat.iconType} size={24} />
                </div>
              )}
              <h1
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  color: "#fff",
                  margin: 0,
                  letterSpacing: "-0.5px",
                }}
              >
                {selectedCat.title}
              </h1>
              {selectedCat.isAdult && (
                <span
                  style={{
                    background: "linear-gradient(135deg, #e50914, #b20710)",
                    color: "#fff",
                    fontSize: 11,
                    fontWeight: 800,
                    padding: "4px 10px",
                    borderRadius: 6,
                    letterSpacing: "0.5px",
                    boxShadow: "0 2px 8px rgba(229, 9, 20, 0.4)",
                  }}
                >
                  🔞 18+ ADULT COLLECTION
                </span>
              )}
            </div>

            <div style={{ color: "var(--text3)", fontSize: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span>
                Showing <strong>{loadedVideos.length}</strong>
                {totalCount ? ` of ${totalCount > 1000 ? "1000+" : totalCount} videos` : " videos"}
              </span>
              <span>•</span>
              <span>Page {page}</span>
              {loadingVideos && (
                <span style={{ color: "var(--red)", display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                  <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  Loading videos...
                </span>
              )}
            </div>
          </div>

          {/* Videos Grid */}
          {loadedVideos.length === 0 && loadingVideos ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                gap: 16,
              }}
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    aspectRatio: "2 / 3",
                    background: "var(--surface2)",
                    borderRadius: "var(--radius)",
                    animation: "pulse 1.5s infinite ease-in-out",
                  }}
                />
              ))}
            </div>
          ) : loadedVideos.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "80px 20px",
                color: "var(--text3)",
              }}
            >
              <div style={{ fontSize: 44, marginBottom: 16 }}>🎬</div>
              <div style={{ fontSize: 18, color: "var(--text)", fontWeight: 700, marginBottom: 8 }}>
                No videos found in this category
              </div>
              <div style={{ fontSize: 14 }}>Try selecting another category or check your network.</div>
            </div>
          ) : (
            <div>
              {isAdultSubcategory ? (
                /* Adult collection: top 18+ sponsor banner + diverse adult sponsor ad after every 4 rows until page end */
                <div>
                  {/* Top 18+ In-Page Sponsor Ad Banner */}
                  <div style={{ margin: "4px 0 24px 0" }}>
                    <UnderPlayerAd
                      key={`ad-adult-top-${selectedCat.id || selectedCat.title}`}
                      smartlink={ADSTERRA_ADULT_SMARTLINK}
                      slotIndex={0}
                      isAdult={true}
                      title={`Cineflix 18+ Featured Sponsor • ${selectedCat.title}`}
                      height={420}
                    />
                  </div>

                  {adultChunks.map((chunk, index) => {
                    const showAd = chunk.length > 0;
                    return (
                      <div key={`adult-chunk-${index}`}>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                            gap: 16,
                            marginBottom: 20,
                          }}
                        >
                          {chunk.map(renderMediaCard)}
                        </div>

                        {showAd && (
                          <div style={{ margin: "12px 0 28px 0" }}>
                            <UnderPlayerAd
                              key={`ad-adult-${selectedCat.id || selectedCat.title}-${index + 1}`}
                              smartlink={ADSTERRA_ADULT_SMARTLINK}
                              slotIndex={index + 1}
                              isAdult={true}
                              title={`Cineflix 18+ Sponsor • Partner #${index + 2}`}
                              height={420}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Snappy, lightweight single-grid view for non-adult categories (no heavy embedded iframe ad) */
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                    gap: 16,
                    marginBottom: 32,
                    contain: "layout style",
                  }}
                >
                  {loadedVideos.map(renderMediaCard)}
                </div>
              )}

              {/* Sentinel for Infinite Scroll */}
              <div ref={sentinelRef} style={{ height: 1, width: "100%" }} />

              {/* Load More Button & Status */}
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "24px 0 60px" }}>
                {hasMore ? (
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    style={{
                      background: loadingMore ? "var(--surface3)" : "linear-gradient(135deg, var(--red), #b20710)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 10,
                      padding: "14px 32px",
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: loadingMore ? "default" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      boxShadow: "0 4px 16px rgba(229, 9, 20, 0.35)",
                      transition: "all 0.2s",
                      minWidth: 220,
                      justifyContent: "center",
                    }}
                    onMouseEnter={(e) => {
                      if (!loadingMore) e.currentTarget.style.transform = "translateY(-2px)";
                    }}
                    onMouseLeave={(e) => {
                      if (!loadingMore) e.currentTarget.style.transform = "translateY(0)";
                    }}
                  >
                    {loadingMore ? (
                      <>
                        <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                        <span>Loading more videos...</span>
                      </>
                    ) : (
                      <>
                        <span>Load More Videos</span>
                        {totalCount && (
                          <span style={{ opacity: 0.8, fontSize: 12 }}>
                            ({loadedVideos.length} of {totalCount > 1000 ? "1000+" : totalCount})
                          </span>
                        )}
                      </>
                    )}
                  </button>
                ) : (
                  <div style={{ color: "var(--text3)", fontSize: 13, display: "flex", alignItems: "center", gap: 8 }}>
                    <span>✓</span>
                    <span>
                      You have reached the end of this collection • {loadedVideos.length} videos loaded
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
