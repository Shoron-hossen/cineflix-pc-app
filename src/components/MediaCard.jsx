import { useState, useEffect, useRef, useCallback, memo } from "react";
import { isAnimeContent, optimizeCdnImage } from "../utils/api";
import {
  PlayIcon,
  FilmIcon,
  TVIcon,
  WatchedIcon,
  RatingShieldIcon,
  RatingLockIcon,
} from "./Icons";

let _cachedDayMs = 0;
let _cachedDayTs = 0;
function getTodayMidnightMs() {
  const now = Date.now();
  if (now - _cachedDayTs > 60000) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    _cachedDayMs = d.getTime();
    _cachedDayTs = now;
  }
  return _cachedDayMs;
}

function getWatchedKey(item) {
  const isTV = item?.media_type === "tv";
  return isTV
    ? item.season != null && item.episode != null
      ? `tv_${item.id}_s${item.season}e${item.episode}`
      : `tv_${item.id}`
    : `movie_${item?.id}`;
}

const MediaCard = memo(function MediaCard({
  item,
  onClick,
  onOpenNewTab,
  progress,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  ageRating,
  restricted,
  newEpisode,
  airDate,
}) {
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  const isTV = item.media_type === "tv";
  const isAnime = isAnimeContent(item);

  // Unreleased detection
  const rawDate = item.release_date || item.first_air_date;
  const isUnreleased = rawDate ? Date.parse(rawDate) > getTodayMidnightMs() : false;

  // Build watched key for TV cards from Continue Watching we get season/episode
  const watchedKey = getWatchedKey(item);

  const isWatched = !!watched?.[watchedKey];

  // Context menu state
  const [menu, setMenu] = useState(null); // { x, y }
  const menuRef = useRef(null);

  // For TV series cards without a specific episode, watched marking is disabled
  const canMarkWatched = !isTV || (item.season != null && item.episode != null);

  const openMenu = useCallback(
    (e) => {
      if (!onOpenNewTab && !canMarkWatched) return; // no context menu if neither action is available
      e.preventDefault();
      e.stopPropagation();
      setMenu({ x: e.clientX, y: e.clientY });
    },
    [onOpenNewTab, canMarkWatched],
  );

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("contextmenu", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("contextmenu", close);
    };
  }, [menu]);

  const handleMarkWatched = (e) => {
    e.stopPropagation();
    onMarkWatched?.(watchedKey);
    setMenu(null);
  };
  const handleMarkUnwatched = (e) => {
    e.stopPropagation();
    onMarkUnwatched?.(watchedKey);
    setMenu(null);
  };

  const rawPoster =
    (typeof item.poster_path === "string" && item.poster_path.startsWith("http") ? item.poster_path : null) ||
    (typeof item.coverUrl === "string" && item.coverUrl.startsWith("http") ? item.coverUrl : null) ||
    (item.cover && typeof item.cover === "object" && typeof item.cover.url === "string" && item.cover.url.startsWith("http") ? item.cover.url : null) ||
    (item.cover && typeof item.cover === "object" && typeof item.cover.path === "string" && item.cover.path.startsWith("http") ? item.cover.path : null) ||
    (typeof item.cover === "string" && item.cover.startsWith("http") ? item.cover : null) ||
    (typeof item.pic === "string" && item.pic.startsWith("http") ? item.pic : null) ||
    (typeof item.thumbnail === "string" && item.thumbnail.startsWith("http") ? item.thumbnail : null) ||
    (typeof item.backdrop_path === "string" && item.backdrop_path.startsWith("http") ? item.backdrop_path : null) ||
    (typeof item.poster_path === "string" && !item.poster_path.includes("[object") ? item.poster_path : "") ||
    "";
  const validPoster =
    typeof rawPoster === "string" &&
    rawPoster.trim().length > 0 &&
    !rawPoster.includes("[object Object]") &&
    !rawPoster.includes("undefined")
      ? optimizeCdnImage(rawPoster.trim(), 420, 85)
      : null;

  return (
    <>
      <div
        className={`card${isWatched ? " ep-watched" : ""}${isUnreleased ? " card--unreleased" : ""}${newEpisode ? " media-card--new-episode" : ""}`}
        onClick={onClick}
        onContextMenu={openMenu}
      >
        <div className="card-poster">
          {newEpisode && (
            <div className="new-episode-indicator">Latest Episode</div>
          )}
          {validPoster ? (
            <img
              src={validPoster}
              alt={title}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                if (e.currentTarget.nextElementSibling) {
                  e.currentTarget.nextElementSibling.style.display = "flex";
                }
              }}
            />
          ) : null}
          <div
            className="no-poster"
            style={{ display: validPoster ? "none" : "flex" }}
          >
            {isTV ? <TVIcon /> : <FilmIcon />}
            <span style={{ fontSize: 10, color: "var(--text3)" }}>
              No Image
            </span>
          </div>
          {ageRating && (
            <div
              className={`card-age-badge${restricted ? " card-age-badge--restricted" : ""}`}
            >
              {restricted ? (
                <RatingLockIcon size={9} />
              ) : (
                <RatingShieldIcon size={9} />
              )}
              {ageRating}
            </div>
          )}

          <div className="card-overlay">
            {isUnreleased ? (
              <div className="card-unreleased-overlay">
                <span className="card-unreleased-label">🔒 Unreleased</span>
              </div>
            ) : (
              <div className="card-play">
                <PlayIcon />
              </div>
            )}
          </div>
          {!isUnreleased && progress > 0 && !isWatched && (
            <div className="card-progress">
              <div
                className="card-progress-fill"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
          )}
          {!isUnreleased && isWatched && (
            <div className="card-watched-badge">
              <WatchedIcon size={26} />
            </div>
          )}
          {(item.seriesInfo || item.dubBadge) && (
            <div
              style={{
                position: "absolute",
                left: 6,
                right: 6,
                bottom: 6,
                display: "flex",
                flexWrap: "wrap",
                gap: 4,
                pointerEvents: "none",
                zIndex: 3,
              }}
            >
              {item.seriesInfo && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "2px 6px",
                    borderRadius: 5,
                    background: "rgba(0,0,0,0.78)",
                    color: "#fff",
                    letterSpacing: "0.2px",
                    border: "1px solid rgba(255,255,255,0.16)",
                  }}
                >
                  {item.seriesInfo}
                </span>
              )}
              {item.dubBadge &&
                String(item.dubBadge)
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((code, idx) => (
                    <span
                      key={`${code}-${idx}`}
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "2px 6px",
                        borderRadius: 5,
                        background: "rgba(229,9,20,0.88)",
                        color: "#fff",
                        letterSpacing: "0.2px",
                      }}
                    >
                      {code}
                    </span>
                  ))}
            </div>
          )}
        </div>
        <div className="card-info">
          <div className="card-title" title={title}>
            {title}
          </div>
          <div className="card-year">
            {isTV && item.season != null && item.episode != null
              ? `S${item.season}E${item.episode}${item.episodeName ? ` · ${item.episodeName}` : ""}`
              : newEpisode && airDate
              ? (
                <>
                  <span className="new-episode-air-date">📅 Latest: {new Date(airDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                  <span style={{ marginLeft: 8, color: "var(--text3)" }}>{year} · Series</span>
                </>
              )
              : airDate
              ? `${year} · ${isTV ? "Series" : "Movie"} · 📅 ${new Date(airDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
              : [year, isTV ? "Series" : "Movie"].filter(Boolean).join(" · ")}
          </div>
        </div>
         <span
           className={`card-badge${isUnreleased ? " card-badge--unreleased" : ""}${isAnime && !isUnreleased ? " card-badge--anime" : ""}${newEpisode ? " card-badge--new" : ""}`}
         >
           {isUnreleased ? "SOON" : isAnime ? "ANIME" : newEpisode ? "NEW" : item.qualityTag ? item.qualityTag : isTV ? "TV" : "HD"}
         </span>
      </div>

      {menu && (
        <div
          ref={menuRef}
          className="context-menu"
          style={{ top: menu.y, left: menu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {onOpenNewTab && (
            <button
              type="button"
              className="context-menu-item"
              onClick={(e) => {
                e.stopPropagation();
                onOpenNewTab(item);
                setMenu(null);
              }}
            >
              <span style={{ marginRight: 6 }}>⧉</span> Open in New Tab
            </button>
          )}
          {canMarkWatched && (
            isWatched ? (
              <button type="button" className="context-menu-item" onClick={handleMarkUnwatched}>
                ↩ Mark as Unwatched
              </button>
            ) : (
              <button type="button" className="context-menu-item" onClick={handleMarkWatched}>
                ✓ Mark as Watched
              </button>
            )
          )}
        </div>
      )}
    </>
  );
}, (prev, next) => {
  if (prev.item !== next.item) {
    if (
      prev.item?.id !== next.item?.id ||
      prev.item?.subjectId !== next.item?.subjectId ||
      prev.item?.poster_path !== next.item?.poster_path ||
      prev.item?.coverUrl !== next.item?.coverUrl ||
      prev.item?.title !== next.item?.title ||
      prev.item?.name !== next.item?.name ||
      prev.item?.qualityTag !== next.item?.qualityTag ||
      prev.item?.dubBadge !== next.item?.dubBadge ||
      prev.item?.seriesInfo !== next.item?.seriesInfo
    ) return false;
  }
  if (prev.progress !== next.progress) return false;
  if (prev.ageRating !== next.ageRating) return false;
  if (prev.restricted !== next.restricted) return false;
  if (prev.newEpisode !== next.newEpisode) return false;
  if (prev.airDate !== next.airDate) return false;
  const wk = getWatchedKey(next.item);
  if (Boolean(prev.watched?.[wk]) !== Boolean(next.watched?.[wk])) return false;
  return true;
});
export default MediaCard;
