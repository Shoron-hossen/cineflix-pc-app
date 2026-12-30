// ── Ad Manager stub (all ads & popups removed) ────────────────────────────────

export const DESKTOP_PASS_PAGE_URL = "";
export const MONETAG_SMARTLINK = "";
export const ADSTERRA_SMARTLINK = "";
export const ANTI_ADBLOCK_SMARTLINK = "";
export const ADSTERRA_ADULT_SMARTLINK = "";
export const ADSTERRA_ADULT_SMARTLINK_V2 = "";
export const AD_SECTIONS = {};
export const AD_UNLOCK_DURATION_MS = 12 * 60 * 60 * 1000;

export function isSectionUnlocked() {
  return true;
}

export function unlockSection() {}

export function isAdUnlocked() {
  return true;
}

export function unlockAdForSession() {}

export const unlockAdFor12Hours = unlockAdForSession;

export function resetAdPasses() {}

export function grant12HourPass() {}

export function getPassInfo() {
  return { unlocked: true, remainingMs: AD_UNLOCK_DURATION_MS };
}

export function subscribeToAdModal() {
  return () => {};
}

export function showAdForSection(section, onComplete) {
  if (typeof onComplete === "function") onComplete();
}

export function showAdIfNeeded(onComplete) {
  if (typeof onComplete === "function") onComplete();
}

export function notifyAdCompleted() {}

export function notifyAdClosed() {}

export function openExternalAd() {}
