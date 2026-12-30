import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import MediaCard from "./MediaCard";
import { fetchCategoryApiContent, mapApiItem, getCategoryIcon } from "../utils/categoryApi";
import { browseDirectMlbdCategory } from "../utils/myflixApi";
import { isAdultItem } from "../utils/isAdultCategory";

export default function CategoryCollectionModal({
  isOpen,
  onClose,
  categoryTitle,
  categorySection = null,
  initialItems = [],
  onSelect,
  watched,
  onMarkWatched,
  onMarkUnwatched,
  progress,
  enrichedRatingsMap,
}) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const seenIdsRef = useRef(new Set());
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const activeModalKeyRef = useRef("");

  const isSpotlightCategory = categoryTitle === "Pinned" || categoryTitle === "New Releases";
  const categoryQuery = useMemo(
    () => ({
      ...(categorySection || {}),
      title: categoryTitle,
      initialItems,
    }),
    [categorySection, categoryTitle, initialItems]
  );

  // Initialize with initialItems immediately when opened
  useEffect(() => {
    if (!isOpen) {
      activeModalKeyRef.current = "";
      setItems([]);
      setPage(1);
      setHasMore(true);
      setLoading(false);
      loadingRef.current = false;
      setSearchQuery("");
      seenIdsRef.current = new Set();
      return;
    }

    const modalKey = `${categorySection?.id || ""}:${categorySection?.opId || ""}:${categoryTitle || ""}`;
    activeModalKeyRef.current = modalKey;

    const seen = new Set();
    const cleanInitial = [];
    (initialItems || []).forEach((it) => {
      if (!it) return;
      const mapped = (it.poster_path && typeof it.poster_path === "string" && it.title) ? it : mapApiItem(it);
      if (!mapped) return;
      if (isAdultItem(mapped)) return;
      const id = String(mapped.id || mapped.subjectId || "");
      if (id && !seen.has(id)) {
        seen.add(id);
        cleanInitial.push(mapped);
      }
    });

    seenIdsRef.current = seen;
    setItems(cleanInitial);
    loadingRef.current = false;
    setLoading(false);

    const isMlbdBrowse = Boolean(categorySection?.mlbdPath);
    const isDirectSectionId =
      !isMlbdBrowse && (
        categorySection?.isStatic === true ||
        categorySection?.id === "s5_trending_now" ||
        categorySection?.id === "s4_recently_updated" ||
        categorySection?.id === "s5_recently_updated"
      );

    const isCustomOrStatic =
      isSpotlightCategory ||
      isDirectSectionId ||
      (!isMlbdBrowse &&
        cleanInitial.length > 0 &&
        cleanInitial.every((it) => /^(directmlbd|movielinkbd|play4u|myflixbd|spotlight):/i.test(String(it?.subjectId || it?.id || ""))));

    if (cleanInitial.length > 0) {
      setPage(0);
      if (isCustomOrStatic) {
        setHasMore(false);
      } else {
        setHasMore(true);
        if (cleanInitial.length < 24 && categoryTitle) {
          loadMore(1, seen, modalKey);
        }
      }
    } else if (categoryTitle && !isCustomOrStatic) {
      setPage(0);
      setHasMore(true);
      loadMore(1, seen, modalKey);
    }
  }, [isOpen, categoryTitle, categorySection]);

  // Load more pages
  const loadMore = useCallback(
    async (nextPage, currentSeen = seenIdsRef.current, expectedModalKey = activeModalKeyRef.current) => {
      if (isSpotlightCategory || !categoryTitle || loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);

      try {
        let targetPage = nextPage;
        const isMlbdBrowse = Boolean(categorySection?.mlbdPath);
        let res = isMlbdBrowse
          ? await browseDirectMlbdCategory(categorySection.mlbdPath, targetPage)
          : await fetchCategoryApiContent(categoryQuery, targetPage);
        if (activeModalKeyRef.current !== expectedModalKey) return;

        const filterUnique = (resp) => {
          const rawItems = Array.isArray(resp) ? resp : (resp?.items || []);
          const mapped = isMlbdBrowse
            ? rawItems
            : rawItems.map((it) => {
                if (it && it.poster_path && typeof it.poster_path === "string" && it.title) return it;
                return mapApiItem(it);
              }).filter(Boolean);

          const out = [];
          mapped.forEach((item) => {
            if (!item || isAdultItem(item)) return;
            if (!isMlbdBrowse) {
              if (item.hasResource === false) return;
              if (!item.poster_path || typeof item.poster_path !== "string" || !item.poster_path.startsWith("http")) return;
              const corner = String(item.corner || "").toLowerCase();
              if (corner.includes("soon") || corner.includes("upcoming") || corner.includes("cam")) return;
              if (Number(item.subjectType) === 6 || Number(item.subjectType) === 9) return;
            }
            const id = String(item.id || item.subjectId || "");
            if (id && !currentSeen.has(id)) {
              currentSeen.add(id);
              out.push(item);
            }
          });
          return out;
        };

        let newItems = filterUnique(res);

        // If page 1 completely overlapped with initialItems, advance once to page 2
        if (newItems.length === 0 && targetPage === 1 && (res?.hasMore ?? true)) {
          targetPage = 2;
          res = isMlbdBrowse
            ? await browseDirectMlbdCategory(categorySection.mlbdPath, targetPage)
            : await fetchCategoryApiContent(categoryQuery, targetPage);
          if (activeModalKeyRef.current !== expectedModalKey) return;
          newItems = filterUnique(res);
        }

        if (newItems.length > 0) {
          setItems((prev) => [...prev, ...newItems]);
          setPage(targetPage);
          setHasMore(res?.hasMore ?? true);
        } else {
          setHasMore(false);
        }
      } catch (err) {
        console.error(`[CategoryCollectionModal] Error loading page ${nextPage}:`, err);
        setHasMore(false);
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [categoryQuery, categoryTitle, isSpotlightCategory]
  );

  // Infinite scroll intersection observer
  useEffect(() => {
    if (!isOpen || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingRef.current) {
          loadMore(page + 1);
        }
      },
      { rootMargin: "300px" }
    );
    const el = sentinelRef.current;
    if (el) observer.observe(el);

    return () => {
      if (el) observer.unobserve(el);
    };
  }, [isOpen, hasMore, loading, page, loadMore]);

  // ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Filter items by search query if user types in search box
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase().trim();
    return items.filter(
      (i) =>
        (i.title || i.name || "").toLowerCase().includes(q) ||
        (i.genre || "").toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  if (!isOpen) return null;

  const icon = getCategoryIcon(categoryTitle);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 999990,
        backgroundColor: "rgba(7, 9, 14, 0.98)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        .cat-modal-card-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 18px 14px;
          padding: 20px 32px 60px;
          contain: layout style;
        }
        @media (max-width: 900px) {
          .cat-modal-card-grid {
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
            gap: 14px 10px;
            padding: 14px 18px 40px;
          }
        }
      `}</style>

      {/* Top Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 32px",
          background: "linear-gradient(180deg, rgba(18, 22, 34, 0.98) 0%, rgba(10, 13, 20, 0.92) 100%)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          flexShrink: 0,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.6)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "10px",
              background: "rgba(229, 9, 20, 0.15)",
              border: "1px solid rgba(229, 9, 20, 0.35)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "20px",
            }}
          >
            {icon}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h2
                style={{
                  fontSize: "22px",
                  fontWeight: "800",
                  color: "#fff",
                  margin: 0,
                  letterSpacing: "-0.3px",
                }}
              >
                {categoryTitle}
              </h2>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: "700",
                  padding: "3px 9px",
                  borderRadius: "20px",
                  background: "rgba(229, 9, 20, 0.2)",
                  color: "#ff4d4d",
                  border: "1px solid rgba(229, 9, 20, 0.4)",
                }}
              >
                {items.length}+ Titles
              </span>
            </div>
            <div style={{ fontSize: "12px", color: "rgba(255, 255, 255, 0.5)", marginTop: "2px" }}>
              Explore full collection
            </div>
          </div>
        </div>

        {/* Search filter input & Close Button */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(255, 255, 255, 0.06)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: "20px",
              padding: "6px 14px",
              width: "220px",
            }}
          >
            <span style={{ fontSize: "12px", opacity: 0.5 }}>🔍</span>
            <input
              type="text"
              placeholder={`Filter in ${categoryTitle}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#fff",
                fontSize: "12px",
                width: "100%",
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                style={{
                  background: "none",
                  border: "none",
                  color: "rgba(255,255,255,0.4)",
                  cursor: "pointer",
                  fontSize: "12px",
                  padding: 0,
                }}
              >
                ✕
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            title="Close (Esc)"
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              fontSize: "16px",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "#e50914";
              e.currentTarget.style.borderColor = "#e50914";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
              e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.15)";
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Scrollable Grid Collection Area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(255, 255, 255, 0.2) transparent",
        }}
      >
        {filteredItems.length === 0 && !loading ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "50vh",
              color: "rgba(255, 255, 255, 0.4)",
              gap: "12px",
            }}
          >
            <div style={{ fontSize: "36px" }}>🎬</div>
            <div>No matching titles found in this category.</div>
          </div>
        ) : (
          <div className="cat-modal-card-grid">
            {filteredItems.map((item) => {
              const type = item.media_type === "tv" ? "tv" : "movie";
              const rk = `${type}_${item.id}`;
              const rd = enrichedRatingsMap?.[rk] || {};
              return (
                <MediaCard
                  key={`${item.media_type}_${item.id}`}
                  item={item}
                  onClick={() => {
                    onClose();
                    onSelect(item);
                  }}
                  progress={0}
                  watched={watched}
                  onMarkWatched={onMarkWatched}
                  onMarkUnwatched={onMarkUnwatched}
                  ageRating={rd.cert}
                  restricted={rd.restricted}
                />
              );
            })}
          </div>
        )}

        {/* Loading Spinner & Sentinel for Infinite Scroll */}
        {hasMore && (
          <div
            ref={sentinelRef}
            style={{
              padding: "24px 0 40px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
            }}
          >
            {loading ? (
              <>
                <div
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    border: "3px solid #e50914",
                    borderTopColor: "transparent",
                    animation: "spin 0.8s linear infinite",
                  }}
                />
                <div style={{ fontSize: "12px", color: "rgba(255, 255, 255, 0.5)" }}>
                  Loading...
                </div>
              </>
            ) : (
              <button
                onClick={() => loadMore(page + 1)}
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  borderRadius: "20px",
                  padding: "8px 24px",
                  color: "#fff",
                  fontSize: "13px",
                  fontWeight: "600",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#e50914";
                  e.currentTarget.style.borderColor = "#e50914";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                  e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.18)";
                }}
              >
                Load More Titles ⬇
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
