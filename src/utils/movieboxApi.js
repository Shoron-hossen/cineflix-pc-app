// ── MovieBox API stub (external API & server calls removed) ──────────────────

export class MovieItem {
  constructor(data = {}) {
    Object.assign(this, data);
  }
}

export class ContentItem {
  constructor(data = {}) {
    Object.assign(this, data);
  }
}

export const ApiEndpoints = {};
export const _md5 = () => "";
export const _hmacMd5 = () => "";
export const _buildHeaders = () => ({});
export const _fetch = async () => null;

export async function search() {
  return { items: [], hasMore: false, total: 0 };
}

export async function searchSuggest() {
  return [];
}

export async function getTrending() {
  return { items: [], sections: [] };
}

export async function ensureToken() {
  return null;
}

export async function getSearchRank() {
  return [];
}

export async function getBottomTab() {
  return [];
}

export async function getTabOperating() {
  return { items: [], sections: [], banner: null, hasMore: false };
}

export async function getSubjectList() {
  return { items: [], hasMore: false, total: 0 };
}

export async function getGenreTop() {
  return { items: [], hasMore: false };
}

export async function getFilterItems() {
  return {};
}

export async function getSubjectDetail() {
  return null;
}

export async function getSeasonInfo() {
  return { episodes: [], seasons: [] };
}

export async function getPlayInfo() {
  return null;
}

export async function getResourceList() {
  return [];
}

export async function resolveCdnUrl() {
  return null;
}

export const movieboxApi = {
  search,
  searchSuggest,
  getTrending,
  ensureToken,
  getSearchRank,
  getBottomTab,
  getTabOperating,
  getSubjectList,
  getGenreTop,
  getFilterItems,
  getSubjectDetail,
  getSeasonInfo,
  getPlayInfo,
  getResourceList,
  resolveCdnUrl,
};
