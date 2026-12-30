import { useCallback, useMemo, useState, useEffect } from "react";
import MediaCard from "../components/MediaCard";
import { imgUrl } from "../utils/api";
import { EyeIcon, WatchedIcon } from "../components/Icons";
import { useRatings, getRatingForItem } from "../utils/useRatings";
import { isRestricted } from "../utils/ageRating";
import { storage, STORAGE_KEYS } from "../utils/storage";

export default function LibraryPage({
  history,
  inProgress,
  saved,
  progress,
  onSelect,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  onRemoveHistory,
}) {
  const allItems = useMemo(
    () => [...inProgress, ...saved],
    [inProgress, saved],
  );
  const { ratingsMap, ageLimitSetting } = useRatings(allItems);

  const [sort, setSort] = useState(
    () => storage.get(STORAGE_KEYS.LIBRARY_SORT) || "manual",
  );
  useEffect(() => {
    const handler = (e) => setSort(e.detail);
    window.addEventListener("cineflix:library-sort-changed", handler);
    return () =>
      window.removeEventListener("cineflix:library-sort-changed", handler);
  }, []);

  const sortLabels = {
    manual: "Custom order",
    title: "A-Z",
    rating: "Top rated",
    year: "Newest first",
  };

  const getRating = useCallback(
    (item) => getRatingForItem(item, ratingsMap),
    [ratingsMap],
  );
  const itemRestricted = useCallback(
    (item) => isRestricted(getRating(item).minAge, ageLimitSetting),
    [getRating, ageLimitSetting],
  );

  const [activeTab, setActiveTab] = useState("history");

  return (
    <div className="fade-in">
      <div
        className="library-header"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <div className="library-title">My Library</div>
          <div className="library-sub">
            Watch history, progress, and saved titles
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            style={{
              padding: "8px 18px",
              borderRadius: 999,
              border: activeTab === "history" ? "1px solid var(--red, #e50914)" : "1px solid var(--border, rgba(255,255,255,0.12))",
              background: activeTab === "history" ? "var(--red, #e50914)" : "var(--surface2, rgba(255,255,255,0.06))",
              color: activeTab === "history" ? "#ffffff" : "var(--text, #ffffff)",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("favourite")}
            style={{
              padding: "8px 18px",
              borderRadius: 999,
              border: activeTab === "favourite" ? "1px solid var(--red, #e50914)" : "1px solid var(--border, rgba(255,255,255,0.12))",
              background: activeTab === "favourite" ? "var(--red, #e50914)" : "var(--surface2, rgba(255,255,255,0.06))",
              color: activeTab === "favourite" ? "#ffffff" : "var(--text, #ffffff)",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            Favourite ({saved.length})
          </button>
        </div>
      </div>

      {activeTab === "favourite" ? (
        <div className="library-section">
          <div className="library-section-title">
            Favourite ({saved.length})
            {sort !== "manual" && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 400,
                  color: "var(--text3)",
                  marginLeft: 10,
                }}
              >
                {sortLabels[sort]}
              </span>
            )}
          </div>
          {saved.length > 0 ? (
            <div className="cards-grid">
              {saved.map((item) => {
                const r = getRating(item);
                const restr = itemRestricted(item);
                return (
                  <MediaCard
                    key={`${item.media_type}_${item.id}`}
                    item={item}
                    onClick={() => onSelect(item)}
                    watched={watched}
                    onMarkWatched={onMarkWatched}
                    onMarkUnwatched={onMarkUnwatched}
                    ageRating={r.cert}
                    restricted={restr}
                  />
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <EyeIcon />
              <h3>No favourites yet</h3>
              <p>Mark a movie or series as Watchlist to save it here.</p>
            </div>
          )}
        </div>
      ) : (
        <>
          {inProgress.length > 0 && (
            <div className="library-section">
              <div className="library-section-title">Continue Watching</div>
              <div className="cards-grid">
                {inProgress.map((item) => {
                  const pk =
                    item.media_type === "movie"
                      ? `movie_${item.id}`
                      : `tv_${item.id}_s${item.season}e${item.episode}`;
                  const r = getRating(item);
                  const restr = itemRestricted(item);
                  return (
                    <MediaCard
                      key={pk}
                      item={item}
                      onClick={() => onSelect(item)}
                      progress={progress[pk] || 0}
                      watched={watched}
                      onMarkWatched={onMarkWatched}
                      onMarkUnwatched={onMarkUnwatched}
                      ageRating={r.cert}
                      restricted={restr}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="library-section">
              <div className="library-section-title">Watch History</div>
              <div className="history-rows">
                {history.map((item) => {
                  const pk =
                    item.media_type === "movie"
                      ? `movie_${item.id}`
                      : `tv_${item.id}_s${item.season}e${item.episode}`;
                  const isWatched = !!watched?.[pk];
                  return (
                    <div
                      key={`${pk}_${item.watchedAt}`}
                      className="history-row"
                      onClick={() => onSelect(item)}
                    >
                      <div className="history-thumb">
                        {item.poster_path && (
                          <img src={imgUrl(item.poster_path, "w92")} alt="" />
                        )}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 500,
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          {item.title}
                          {isWatched && <WatchedIcon size={16} />}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text3)" }}>
                          {item.media_type === "tv" &&
                            item.season != null &&
                            item.episode != null && (
                              <>
                                {`S${item.season}E${item.episode}`}
                                {item.episodeName ? ` · ${item.episodeName}` : ""}
                                {" · "}
                              </>
                            )}
                          {new Date(item.watchedAt).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      </div>
                      <span
                        className={`search-result-type ${item.media_type === "tv" ? "type-tv" : "type-movie"}`}
                      >
                        {item.media_type === "tv" ? "Series" : "Movie"}
                      </span>
                      {onRemoveHistory && (
                        <button
                          className="history-remove-btn"
                          title="Remove from history"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveHistory(item);
                          }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {history.length === 0 && inProgress.length === 0 && (
            <div className="empty-state">
              <EyeIcon />
              <h3>Nothing here yet</h3>
              <p>
                Start watching a movie or series and your history will appear here.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
