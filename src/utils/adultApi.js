// ── Adult API stub (external APIs removed) ───────────────────────────────────

export function isIndianContent() {
  return false;
}

export function isBangladeshiContent() {
  return false;
}

export function isPakistaniContent() {
  return false;
}

export function isDesiOrSouthAsian() {
  return false;
}

export const adultApi = {
  getHome: async () => ({ sections: [], videos: [] }),
  getCategory: async () => ({ videos: [], hasMore: false }),
  search: async () => ({ videos: [], hasMore: false }),
  getVideoDetail: async () => null,
  getRelated: async () => [],
};
