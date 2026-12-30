import { useState, useEffect } from "react";

// ── Marvel & DC movie IDs for random poster backgrounds ──────────────────────
const HERO_MOVIE_IDS = [
  // Marvel MCU
  299536, 299534, 363088, 284054, 1726, 68721, 315162, 24428, 27205,
  10138, 11834, 10292, 127585, 131931, 50524, 320288, 447332, 353081,
  524434, 396535, 453395, 565754, 667538, 674324, 76600, 940721,
  // DC
  297761, 297762, 429617, 346364, 298366, 209112, 155, 1891, 1555,
  424694, 971873, 268927, 466420, 507086, 619264, 793429, 87827,
];

const TMDB_API_KEY = "05902896074695709d7763505bb88b4d";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

// Known good fallback posters (guaranteed to exist)
const FALLBACK_POSTERS = [
  `${TMDB_IMAGE_BASE}/original/8ZtUatV9xqzFBrCUmFP7l9cEhIO.jpg`,
  `${TMDB_IMAGE_BASE}/original/sQckRFtLlWMoGiZS3M3RilNtB8v.jpg`,
  `${TMDB_IMAGE_BASE}/original/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg`,
  `${TMDB_IMAGE_BASE}/original/7lmBUF0MqI44GhLQsJ4gqL4S3dT.jpg`,
];

export default function FirebaseUpdateModal({
  remoteVersion,
  downloadUrl,
  websiteUrl,
  forceUpdate,
  onDismiss,
}) {
  const [countdown, setCountdown] = useState(forceUpdate ? 3 : 0);
  const [posterUrl, setPosterUrl] = useState(null);

  // ── Fetch random hero poster from TMDB ───────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function loadPoster() {
      // Shuffle and try movie IDs
      const shuffled = [...HERO_MOVIE_IDS].sort(() => Math.random() - 0.5);
      const candidates = shuffled.slice(0, 5);

      for (const id of candidates) {
        if (cancelled) return;
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 3000);
          const res = await fetch(
            `https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_API_KEY}`,
            { signal: controller.signal }
          );
          clearTimeout(timeout);
          if (!res.ok) continue;
          const data = await res.json();
          if (data.backdrop_path) {
            const url = `${TMDB_IMAGE_BASE}/original${data.backdrop_path}`;
            // Preload the image
            const img = new Image();
            img.onload = () => {
              if (!cancelled) setPosterUrl(url);
            };
            img.onerror = () => { /* skip, try next */ };
            img.src = url;
            // Wait a bit for preload, then move to next if failed
            await new Promise((r) => setTimeout(r, 2000));
            if (posterUrl || cancelled) return;
          }
        } catch {
          continue;
        }
      }

      // All failed — use fallback
      if (!cancelled) {
        const fb = FALLBACK_POSTERS[Math.floor(Math.random() * FALLBACK_POSTERS.length)];
        const img = new Image();
        img.onload = () => { if (!cancelled) setPosterUrl(fb); };
        img.src = fb;
      }
    }

    loadPoster();
    return () => { cancelled = true; };
  }, []);

  // ── Countdown timer ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!forceUpdate || countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) { clearInterval(t); return 0; }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [forceUpdate]);

  // ── Close app handler ────────────────────────────────────────────────────
  const handleCloseApp = () => {
    window.electron?.closeApp?.();
  };

  const handleDismiss = forceUpdate ? handleCloseApp : onDismiss;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {/* Background poster — blurred */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: posterUrl ? `url(${posterUrl})` : "none",
          backgroundSize: "cover",
          backgroundPosition: "center 20%",
          filter: "blur(20px) brightness(0.3) saturate(1.4)",
          transform: "scale(1.15)",
          transition: "opacity 1s ease",
          opacity: posterUrl ? 1 : 0,
        }}
      />

      {/* Dark gradient overlays for depth */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.65) 60%, rgba(0,0,0,0.92) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.4) 40%, rgba(0,0,0,0.95) 100%)",
        }}
      />

      {/* Close button — always visible */}
      <button
        onClick={handleDismiss}
        title={forceUpdate ? "Close App" : "Dismiss"}
        style={{
          position: "absolute",
          top: 20,
          right: 20,
          zIndex: 2,
          width: 44,
          height: 44,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.08)",
          border: "1px solid rgba(255,255,255,0.15)",
          color: "#fff",
          fontSize: 20,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.2s",
          backdropFilter: "blur(10px)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(229,9,20,0.6)";
          e.currentTarget.style.borderColor = "rgba(229,9,20,0.8)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255,255,255,0.08)";
          e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
        }}
      >
        ✕
      </button>

      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          padding: "40px 32px",
          maxWidth: 500,
          width: "100%",
        }}
      >
        {/* App name */}
        <div
          style={{
            fontSize: 42,
            fontWeight: 900,
            fontFamily: "var(--font-display)",
            letterSpacing: 6,
            color: "#fff",
            marginBottom: 14,
            textShadow: "0 2px 30px rgba(229,9,20,0.6), 0 0 80px rgba(229,9,20,0.2)",
          }}
        >
          CINEFLIX
        </div>

        {/* Version badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(229,9,20,0.15)",
            border: "1px solid rgba(229,9,20,0.4)",
            borderRadius: 24,
            padding: "7px 20px",
            marginBottom: 32,
            backdropFilter: "blur(10px)",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e50914" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span style={{ fontSize: 12, color: "#e50914", fontWeight: 700 }}>
            v{remoteVersion}
          </span>
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>
            UPDATE AVAILABLE
          </span>
        </div>

        {/* Title */}
        <div
          style={{
            fontSize: 30,
            fontWeight: 800,
            color: "#fff",
            marginBottom: 10,
            lineHeight: 1.3,
          }}
        >
          New Version Ready
        </div>

        {/* Description */}
        <div
          style={{
            fontSize: 14,
            color: "rgba(255,255,255,0.5)",
            marginBottom: 36,
            lineHeight: 1.7,
            maxWidth: 400,
          }}
        >
          {forceUpdate
            ? "This update is required to continue. Please download and install the latest version."
            : "A new version of Cineflix is available. Update now for the best experience."}
        </div>

        {/* ── Button: Download Installer ── */}
        {downloadUrl && (
          <button
            onClick={() => window.electron?.openExternal(downloadUrl)}
            style={{
              width: "100%",
              maxWidth: 360,
              padding: "16px 24px",
              background: "linear-gradient(135deg, #e50914 0%, #b8070f 100%)",
              color: "#fff",
              border: "none",
              borderRadius: 12,
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
              marginBottom: 12,
              letterSpacing: 0.3,
              boxShadow: "0 4px 24px rgba(229,9,20,0.4), inset 0 1px 0 rgba(255,255,255,0.1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              transition: "transform 0.15s, box-shadow 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "scale(1.03)";
              e.currentTarget.style.boxShadow =
                "0 6px 32px rgba(229,9,20,0.6), inset 0 1px 0 rgba(255,255,255,0.1)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "scale(1)";
              e.currentTarget.style.boxShadow =
                "0 4px 24px rgba(229,9,20,0.4), inset 0 1px 0 rgba(255,255,255,0.1)";
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download Installer
          </button>
        )}

        {/* ── Button: Download from Website ── */}
        {websiteUrl && (
          <button
            onClick={() => window.electron?.openExternal(websiteUrl)}
            style={{
              width: "100%",
              maxWidth: 360,
              padding: "14px 24px",
              background: "rgba(255,255,255,0.06)",
              color: "rgba(255,255,255,0.8)",
              border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: 12,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              marginBottom: 20,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              backdropFilter: "blur(10px)",
              transition: "border-color 0.15s, background 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "rgba(255,255,255,0.4)";
              e.currentTarget.style.background = "rgba(255,255,255,0.1)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
              e.currentTarget.style.background = "rgba(255,255,255,0.06)";
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            Download from Website
          </button>
        )}

        {/* ── Close / Exit button ── */}
        <button
          onClick={handleDismiss}
          style={{
            width: "100%",
            maxWidth: 360,
            padding: "14px 24px",
            background: "rgba(255,255,255,0.04)",
            color: "rgba(255,255,255,0.4)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            transition: "all 0.2s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "rgba(255,255,255,0.7)";
            e.currentTarget.style.borderColor = "rgba(255,255,255,0.2)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "rgba(255,255,255,0.4)";
            e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18" />
            <path d="M6 6l12 12" />
          </svg>
          {forceUpdate ? "Close App" : "Dismiss"}
        </button>

        {/* Forced notice */}
        {forceUpdate && (
          <div
            style={{
              marginTop: 16,
              fontSize: 11,
              color: "rgba(229,9,20,0.7)",
              fontWeight: 600,
              letterSpacing: 1.5,
              textTransform: "uppercase",
            }}
          >
            This update is mandatory
          </div>
        )}
      </div>
    </div>
  );
}
