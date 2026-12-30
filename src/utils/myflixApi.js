// ── Custom Server / Spotlight API stub (external APIs removed) ───────────────

export const DEFAULT_DESKTOP_SERVERS = [
  { id: "server1", label: "Server 1", provider: "Server 1", enabled: true },
  { id: "server4", label: "Server 4", provider: "Server 4", enabled: true },
  { id: "server5", label: "Server 5", provider: "Server 5", enabled: true },
];

export function getServerForId() {
  return null;
}

export function isMyFlixId() {
  return false;
}

export function parseSpotlightId() {
  return null;
}

export function extractMyFlixUrl() {
  return null;
}

export function getCachedCustomHome() {
  return null;
}

export async function getCustomHome() {
  return { sections: [], items: [], banner: null };
}

export async function browseDirectMlbdCategory() {
  return { items: [], hasMore: false };
}

export function getCachedSpotlightFeed() {
  return { pinned: [], newReleases: [] };
}

export async function getSpotlightFeed() {
  return { pinned: [], newReleases: [] };
}

export function getCachedDesktopServerConfig() {
  return DEFAULT_DESKTOP_SERVERS;
}

export async function getDesktopServerConfig() {
  return DEFAULT_DESKTOP_SERVERS;
}

export async function searchSpotlightFeed() {
  return [];
}

export async function searchCustomServer() {
  return [];
}

export async function getMyFlixSubjectDetail() {
  return null;
}

export async function getMyFlixSeasonInfo() {
  return { episodes: [], seasons: [] };
}
