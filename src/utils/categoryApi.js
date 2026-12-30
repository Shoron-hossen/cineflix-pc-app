// ── Category API stub (UI category definitions preserved; API calls removed) ──

export const BASE_GENERAL_CATEGORIES = [
  { id: "mb-bollywood", title: "Bollywood", icon: "🎭", desc: "Top Indian cinema & blockbusters" },
  { id: "mb-hollywood", title: "Hollywood", icon: "🎬", desc: "Hollywood blockbusters & global hits" },
  { id: "mb-south-indian", title: "South Indian", icon: "🔥", desc: "Tamil & Telugu dubbed blockbusters" },
  { id: "mb-indian-drama", title: "Indian Drama", icon: "📺", desc: "Top Indian drama & web series" },
  { id: "mb-korean-drama", title: "Korean Drama", icon: "🇰🇷", desc: "Top Korean drama & K-series" },
  { id: "mb-anime", title: "Animes", icon: "⚡", desc: "Top anime series & movies" },
  { id: "mb-western-tv", title: "Western TV", icon: "🌟", desc: "Binge-worthy Western television" },
  { id: "mb-bengali", title: "New Bengali Movies", icon: "🎥", desc: "Bengali movies & classics" },
  { id: "mb-trending-now", title: "Trending Now", icon: "🚀", desc: "Currently trending" },
  { id: "mb-hot-movies", title: "Hot Movies", icon: "🍿", desc: "Most popular movies" },
  { id: "mb-hot-series", title: "Hot Series", icon: "🎞️", desc: "Most popular TV series" },
];

export const BASE_ADULT_CATEGORIES = [];

export function cleanTitle(raw) {
  if (!raw) return "";
  return raw.replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
}

export function getCategoryIcon(title, isAdult = false) {
  if (isAdult) return "🔞";
  const l = (title || "").toLowerCase();
  if (l.includes("hot movie")) return "🍿";
  if (l.includes("hot series") || l.includes("series")) return "🎞️";
  if (l.includes("korean") || l.includes("k-drama")) return "🇰🇷";
  if (l.includes("anime")) return "⚡";
  if (l.includes("bollywood")) return "🎭";
  if (l.includes("hollywood")) return "🎬";
  if (l.includes("south indian")) return "🔥";
  if (l.includes("drama")) return "📺";
  if (l.includes("bengali")) return "🎥";
  if (l.includes("trending")) return "🚀";
  if (l.includes("new release") || l.includes("new episode")) return "✨";
  if (l.includes("western")) return "🌟";
  if (l.includes("top rated") || l.includes("recommended")) return "⭐";
  return "🎬";
}

export function setGlobalTabSectionCache() {}

export function mapApiItem(item) {
  return item || null;
}

export async function fetchAdultSearch() {
  return { items: [], hasMore: false };
}

export async function fetchCategoryApiContent() {
  return { items: [], hasMore: false };
}
