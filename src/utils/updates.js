// ── Update checker stub (backend update checks removed) ───────────────────────

export const GITHUB_REPO = "truelockmc/cineflix";
export const CODEBERG_REPO = "truelockmc/cineflix";

export const UPDATE_SOURCES = {
  website: { id: "website", label: "Website" },
  github: { id: "github", label: "GitHub" },
  codeberg: { id: "codeberg", label: "Codeberg" },
};

export const DEFAULT_UPDATE_SOURCE = "website";

export function normaliseVersion(v) {
  return String(v || "").replace(/^v/i, "").trim();
}

export function semverGt(a, b) {
  const pa = normaliseVersion(a).split(".").map(Number);
  const pb = normaliseVersion(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return true;
    if (da < db) return false;
  }
  return false;
}

export async function checkForUpdates(source = DEFAULT_UPDATE_SOURCE) {
  return {
    hasUpdate: false,
    latest: null,
    error: false,
    sourceLabel: UPDATE_SOURCES[source]?.label || "Disabled",
  };
}

export async function checkForUpdatesWithFallback(source = DEFAULT_UPDATE_SOURCE) {
  return checkForUpdates(source);
}
