// ── API module (external APIs removed; player source helpers preserved) ──────

export function optimizeCdnImage(url) {
  if (!url || typeof url !== "string") return "";
  return url.trim();
}

export const imgUrl = (path) => {
  if (!path) return null;
  if (/^(https?:)?\/\//i.test(path) || path.startsWith("data:")) {
    return path.trim();
  }
  return null;
};

export const setApiErrorHandlers = () => {};

export function clearTmdbCache() {
  try {
    localStorage.removeItem("cineflix_trendingCache");
  } catch {}
}

export const tmdbFetch = async () => null;

// ── Player Sources ────────────────────────────────────────────────────────────
export const PLAYER_SOURCES = [
  {
    id: "moviebox",
    label: "MovieBox",
    tag: null,
    note: "Local Player",
    supportsProgress: true,
    local: true,
    params: {},
    movieUrl: (id) => `__MOVIEBOX_MOVIE__${id}`,
    tvUrl: (id, season, ep) => `__MOVIEBOX_TV__${id}__${season}__${ep}`,
  },
];

export function getSourceUrl(sourceId, type, id, season, ep) {
  const src =
    PLAYER_SOURCES.find((s) => s.id === sourceId) ?? PLAYER_SOURCES[0];
  if (src.local && src.id === "moviebox") {
    return `__MOVIEBOX_LOCAL__${type}__${id}__${season || ""}__${ep || ""}`;
  }
  return type === "movie" ? src.movieUrl(id) : src.tvUrl(id, season, ep);
}

export const sourceSupportsProgress = (sourceId) =>
  PLAYER_SOURCES.find((s) => s.id === sourceId)?.supportsProgress ?? false;

export const sourceProgressViaFrames = (sourceId) =>
  PLAYER_SOURCES.find((s) => s.id === sourceId)?.progressViaFrames ?? false;

export const sourceIsAsync = (sourceId) =>
  PLAYER_SOURCES.find((s) => s.id === sourceId)?.async ?? false;

export const sourceIsLocal = (sourceId) =>
  PLAYER_SOURCES.find((s) => s.id === sourceId)?.local ?? false;

export const getNextNonAsyncSource = (currentId) => {
  const nonAsync = PLAYER_SOURCES.filter((s) => !s.async);
  if (nonAsync.length === 0) return null;
  const idx = nonAsync.findIndex((s) => s.id === currentId);
  if (idx < 0) return nonAsync[0].id;
  return nonAsync[(idx + 1) % nonAsync.length].id;
};

export const NEEDS_INTERCEPT = [];

export const cleanAnilistDescription = (desc) => {
  if (!desc) return desc;
  let clean = desc
    .split("<")
    .map((chunk, i) => (i === 0 ? chunk : chunk.slice(chunk.indexOf(">") + 1)))
    .join("")
    .replace(/>/g, "");
  clean = clean.replace(/\(Source:[^)]*\)/gi, "");
  clean = clean.replace(/\bNote:[^\n]*/gi, "");
  return clean.replace(/[\s\n]+$/, "").trim();
};

export const fetchAnilistData = async () => null;

export const buildAnilistSeasons = () => [];

export const isAnimeContent = (item, details) => {
  const d = details || item || {};
  const lang = d.original_language;
  const countries = d.origin_country || [];
  const genreIds = d.genre_ids || (d.genres || []).map((g) => g.id);
  const hasAnimation = genreIds.includes(16);
  return hasAnimation && (lang === "ja" || countries.includes("JP"));
};

export const ANIME_DEFAULT_SOURCE = "moviebox";
export const NON_ANIME_DEFAULT_SOURCE = "moviebox";

export const fetchEpisodeGroup = async () => null;
