import { useState, useEffect } from "react";
import { tmdbFetch } from "../utils/api";

const BUILTIN_TMDB_KEY =
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiIwZGFlOWM4ODBhMDZhYmIwZDNlMWUzNDEzZjUwOTdmOSIsIm5iZiI6MTc4MDMxMjc5Ni41OTksInN1YiI6IjZhMWQ2YWRjNTQ0YzBkYTA4YzM1OTc1MiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.zlEEjJyOfvwfX05qJQ2mPIy5b-T3WkNaC6UQviWbDv0";

const _heroBackdropCache = new Map();

function cleanTitleForSearch(raw) {
  return String(raw || "")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getHeroImageUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) {
    return `https://image.tmdb.org/t/p/original${trimmed}`;
  }
  if (/image\.tmdb\.org\/t\/p\/w\d+\//i.test(trimmed)) {
    return trimmed.replace(/\/t\/p\/w\d+\//i, "/t/p/original/");
  }
  if (/aoneroom\.com/i.test(trimmed) && trimmed.includes("x-oss-process=")) {
    try {
      const u = new URL(trimmed);
      u.searchParams.delete("x-oss-process");
      return u.toString();
    } catch {
      return trimmed.split("?")[0];
    }
  }
  return trimmed;
}

/**
 * Netout-style full-width Hero Showcase with 3-second auto-rotating poster slides.
 * Shared between HomePage and AnimePage.
 */
export default function NetoutHero({ items = [], labelPrefix = "", apiKey, onSelect }) {
  const slides = (items || []).filter((i) => i && (i.backdrop_path || i.poster_path || i.coverUrl)).slice(0, 8);
  const slidesKey = slides.map((s) => s.id || s.subjectId || s.title || s.name || "").join("|");
  const [idx, setIdx] = useState(0);
  const [tmdbBackdrops, setTmdbBackdrops] = useState({});

  useEffect(() => {
    setIdx(0);
  }, [slidesKey, labelPrefix]);

  // Fetch true widescreen 16:9 high-res TMDB backdrops for slides that only have portrait coverUrl
  useEffect(() => {
    let cancelled = false;
    const key = apiKey || BUILTIN_TMDB_KEY;

    slides.forEach((s) => {
      const slideKey = String(s.id || s.subjectId || s.title || s.name || "");
      if (!slideKey) return;

      const raw = s.backdrop_path || s.poster_path || s.coverUrl || "";
      const hasNativeTmdbBackdrop =
        typeof s.backdrop_path === "string" &&
        s.backdrop_path !== s.poster_path &&
        (s.backdrop_path.startsWith("/") || /image\.tmdb\.org/i.test(s.backdrop_path));

      if (hasNativeTmdbBackdrop) {
        const url = getHeroImageUrl(s.backdrop_path);
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = url;
        return;
      }

      if (_heroBackdropCache.has(slideKey)) {
        const cached = _heroBackdropCache.get(slideKey);
        if (cached && !cancelled) {
          setTmdbBackdrops((prev) => (prev[slideKey] === cached ? prev : { ...prev, [slideKey]: cached }));
        }
        return;
      }

      const fallbackUrl = getHeroImageUrl(raw);
      if (fallbackUrl) {
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = fallbackUrl;
      }

      const query = cleanTitleForSearch(s.title || s.name || "");
      if (!query) return;

      const isTV = s.media_type === "tv" || s.subjectType === 2;
      const year = String(s.release_date || s.first_air_date || s.year || "").slice(0, 4);
      const endpoint = isTV ? "tv" : "movie";

      tmdbFetch(`/search/${endpoint}?query=${encodeURIComponent(query)}`, key)
        .then((res) => {
          const results = (res?.results || []).filter((r) => r?.backdrop_path);
          if (results.length > 0) return results;
          return tmdbFetch(`/search/multi?query=${encodeURIComponent(query)}`, key).then((m) =>
            (m?.results || []).filter((r) => r?.backdrop_path)
          );
        })
        .then((results) => {
          if (cancelled || !results || results.length === 0) {
            _heroBackdropCache.set(slideKey, null);
            return;
          }
          const yearMatch = year
            ? results.find((r) =>
                String(r.release_date || r.first_air_date || "").startsWith(year)
              )
            : null;
          const best = yearMatch || results[0];
          const url = `https://image.tmdb.org/t/p/original${best.backdrop_path}`;
          _heroBackdropCache.set(slideKey, url);
          const preload = new Image();
          preload.referrerPolicy = "no-referrer";
          preload.src = url;
          setTmdbBackdrops((prev) => ({ ...prev, [slideKey]: url }));
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesKey, apiKey]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const iv = setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, 3000);
    return () => clearInterval(iv);
  }, [slides.length]);

  const active = slides[idx % Math.max(1, slides.length)];
  if (!active) return null;

  const activeKey = String(active.id || active.subjectId || active.title || active.name || "");
  const backdropRaw = active.backdrop_path || "";
  const posterRaw = active.poster_path || active.coverUrl || "";
  const rawImg = backdropRaw || posterRaw;
  const tmdbBgUrl = tmdbBackdrops[activeKey] || _heroBackdropCache.get(activeKey) || "";
  const bgUrl = tmdbBgUrl || getHeroImageUrl(rawImg);
  const isWidescreen = Boolean(tmdbBgUrl) || (backdropRaw !== posterRaw && /image\.tmdb\.org|^\/[^/]/i.test(backdropRaw));
  const title = active.title || active.name || "";
  const year = String(active.release_date || active.first_air_date || "").slice(0, 4);
  const rating = Number(active.vote_average || 0);
  const isTV = active.media_type === "tv";
  const tagText = labelPrefix
    ? `${labelPrefix} · ${isTV ? "Series" : "Movie"}`
    : isTV
    ? "Series"
    : "Movie";

  return (
    <div
      style={{
        position: "relative",
        margin: "8px 28px 16px",
        height: 540,
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: "var(--bg, #110d22)",
        color: "#fff",
      }}
    >
      {/* Full-bleed sharp Hero Image */}
      {bgUrl && (
        <img
          key={active.id || active.subjectId || idx}
          src={bgUrl}
          alt={title}
          loading="eager"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: isWidescreen ? "center center" : "center 18%",
            imageRendering: "-webkit-optimize-contrast",
            transform: "translateZ(0)",
            opacity: 1,
          }}
        />
      )}

      {/* Clean bottom-left scrim only for text readability (no upper tint) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(to top, rgba(19,17,28,0.92) 0%, rgba(19,17,28,0.45) 28%, transparent 58%), linear-gradient(to right, rgba(19,17,28,0.85) 0%, rgba(19,17,28,0.35) 32%, transparent 58%)",
          zIndex: 1,
          pointerEvents: "none",
        }}
      />

      {/* Left-Bottom Spotlight Info */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          padding: "36px 36px 40px",
          zIndex: 3,
          maxWidth: 640,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "1.4px",
            textTransform: "uppercase",
            color: "#e50914",
          }}
        >
          <span>{tagText}</span>
          {year && <span style={{ color: "rgba(255,255,255,0.75)" }}>· {year}</span>}
          {rating > 0 && <span style={{ color: "#facc15" }}>· ★ {rating.toFixed(1)}</span>}
        </div>

        <h1
          style={{
            margin: "0 0 10px",
            fontSize: "clamp(1.75rem, 3vw, 2.75rem)",
            fontWeight: 800,
            lineHeight: 1.1,
            color: "#ffffff",
            textShadow: "2px 2px 6px rgba(0, 0, 0, 0.65)",
          }}
        >
          {title}
        </h1>

        {active.overview && (
          <p
            style={{
              margin: "0 0 18px",
              fontSize: 14,
              lineHeight: 1.45,
              color: "rgba(255, 255, 255, 0.88)",
              textShadow: "1px 1px 4px rgba(0, 0, 0, 0.55)",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {active.overview}
          </p>
        )}

        {/* Netout Action Buttons: White Play + Translucent Gray Info */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={() => onSelect?.(active)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 24px",
              borderRadius: 6,
              border: "none",
              backgroundColor: "#ffffff",
              color: "#000000",
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path d="M5 2.69127C5 1.93067 5.81547 1.44851 6.48192 1.81506L23.4069 11.1238C24.0977 11.5037 24.0977 12.4963 23.4069 12.8762L6.48192 22.1849C5.81546 22.5515 5 22.0693 5 21.3087V2.69127Z" />
            </svg>
            <span>Play</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect?.(active)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 24px",
              borderRadius: 6,
              border: "none",
              backgroundColor: "rgba(109, 109, 110, 0.72)",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2ZM0 12C0 5.37258 5.37258 0 12 0C18.6274 0 24 5.37258 24 12C24 18.6274 18.6274 24 12 24C5.37258 24 0 18.6274 0 12ZM13 10V18H11V10H13ZM12 8.5C12.8284 8.5 13.5 7.82843 13.5 7C13.5 6.17157 12.8284 5.5 12 5.5C11.1716 5.5 10.5 6.17157 10.5 7C10.5 7.82843 11.1716 8.5 12 8.5Z"
              />
            </svg>
            <span>More Info</span>
          </button>
        </div>
      </div>

      {/* Right-Bottom Netout Maturity / Slide Dots */}
      <div
        style={{
          position: "absolute",
          bottom: 40,
          right: 0,
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        {slides.length > 1 && (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {slides.map((s, i) => (
              <button
                key={s.id || s.subjectId || i}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => setIdx(i)}
                style={{
                  width: i === idx ? 18 : 7,
                  height: 7,
                  borderRadius: 4,
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  backgroundColor: i === idx ? "#ffffff" : "rgba(255,255,255,0.4)",
                  transition: "width 0.2s ease, background-color 0.2s ease",
                }}
              />
            ))}
          </div>
        )}
        <div
          style={{
            backgroundColor: "rgba(51, 51, 51, 0.65)",
            borderLeft: "3px solid #dcdcdc",
            padding: "6px 28px 6px 12px",
            fontSize: 13,
            fontWeight: 700,
            color: "#fff",
            letterSpacing: "0.5px",
          }}
        >
          {rating > 0 ? `★ ${rating.toFixed(1)}` : isTV ? "TV-14" : "HD"}
        </div>
      </div>
    </div>
  );
}
