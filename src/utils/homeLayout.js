// ── Home Page Layout Utilities ────────────────────────────────────────────────
// Shared between SettingsPage (editing) and HomePage (reading).

import { storage } from "./storage";

export const HOME_ROWS = [
  { id: "hotMovies", label: "Hot Movies" },
  { id: "hotSeries", label: "Hot Series" },
  { id: "trendingNow", label: "Trending Now" },
  { id: "koreanDrama", label: "Korean Series" },
  { id: "bollywood", label: "Bollywood" },
  { id: "hollywood", label: "Hollywood" },
  { id: "anime", label: "Anime" },
  { id: "southIndian", label: "South Indian" },
];

const DEFAULT_ROW_ORDER = HOME_ROWS.map((r) => r.id);
const DEFAULT_ROW_VISIBLE = Object.fromEntries(
  HOME_ROWS.map((r) => [r.id, true]),
);

export function loadHomeLayout() {
  const savedOrder = storage.get("homeRowOrder_v5");
  const savedVisible = storage.get("homeRowVisible_v5");
  const knownIds = new Set(HOME_ROWS.map((r) => r.id));

  // If previous saved order doesn't have the new top 3, use DEFAULT_ROW_ORDER
  if (!savedOrder || !Array.isArray(savedOrder) || savedOrder[0] !== "hotMovies" || !savedOrder.includes("trendingNow")) {
    return { order: DEFAULT_ROW_ORDER, visible: DEFAULT_ROW_VISIBLE };
  }

  const mergedOrder = [
    ...savedOrder.filter((id) => knownIds.has(id)),
    ...DEFAULT_ROW_ORDER.filter((id) => !savedOrder.includes(id)),
  ];
  const order = mergedOrder.length ? mergedOrder : DEFAULT_ROW_ORDER;
  const visible = savedVisible ? { ...DEFAULT_ROW_VISIBLE, ...savedVisible } : DEFAULT_ROW_VISIBLE;

  return { order, visible };
}

export function saveHomeLayout(order, visible) {
  storage.set("homeRowOrder_v5", order);
  storage.set("homeRowVisible_v5", visible);
}

/** "carousel" (default) | "list" */
export function loadHomeViewMode() {
  return storage.get("homeViewMode") || "carousel";
}

export function saveHomeViewMode(mode) {
  storage.set("homeViewMode", mode);
}

export function loadStartPage() {
  return storage.get("startPage") || "home";
}
