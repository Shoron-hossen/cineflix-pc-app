import { useState, useEffect, useMemo } from "react";
import { resolveDownloadPath } from "../utils/storage";
import { showAdForSection } from "../utils/adManager";
import { isAdultCategory, isAdultItem } from "../utils/isAdultCategory";

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(1)} ${units[i]}`;
}

export default function MovieBoxDownloadModal({
  onClose,
  item,
  type,
  selectedSeason,
  selectedEpisode,
  onGoToDownloads,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloads, setDownloads] = useState([]);
  const [captions, setCaptions] = useState([]);
  const [downloading, setDownloading] = useState(null);

  // TV series: season/episode selection
  const [dlSeason, setDlSeason] = useState(selectedSeason || 1);
  const [dlEpisode, setDlEpisode] = useState(selectedEpisode || 1);
  const isTV = type === "tv";

  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);

  // Fetch download links from MovieBox API
  useEffect(() => {
    if (!window.electron?.movieboxApiLinks) return;
    setLoading(true);
    setError(null);
    setDownloads([]);
    setCaptions([]);

    const params = {
      subjectId: item.subjectId, // DIRECT: Use subjectId for instant loading!
      type,
    };
    
    // Only add query/year if no subjectId (fallback)
    if (!item.subjectId) {
      params.query = title;
      params.tmdbId = item.id;
      params.year = year;
    }
    
    if (isTV) {
      params.s = dlSeason;
      params.e = dlEpisode;
    }

    console.log('[MovieBoxDownload] Fetching with params:', params);

    window.electron
      .movieboxApiLinks(params)
      .then((res) => {
        // IPC returns { ok, data } where data has { success, downloads, downloadOptions, captions }
        const data = res?.data || res;
        const dlList = (data?.downloadOptions && data.downloadOptions.length > 0) ? data.downloadOptions : data?.downloads;
        if (data?.success && dlList?.length > 0) {
          setDownloads(dlList);
          setCaptions(data.captions || []);
        } else {
          setError(data?.error || "No download links found for this title");
        }
      })
      .catch((e) => setError(e.message || "Failed to fetch links"))
      .finally(() => setLoading(false));
  }, [item.id, item.subjectId, type, dlSeason, dlEpisode, isTV, title, year]);

  // Group downloads by language, deduplicate same resolution per language
  const grouped = useMemo(() => {
    const groups = {};
    for (const dl of downloads) {
      const lang = dl.language || "Unknown";
      if (!groups[lang]) groups[lang] = [];
      groups[lang].push(dl);
    }
    // Deduplicate: keep only one entry per unique resolution per language
    for (const lang of Object.keys(groups)) {
      const seen = new Set();
      groups[lang] = groups[lang].filter((dl) => {
        const key = `${dl.resolution || 0}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      groups[lang].sort((a, b) => (b.resolution || 0) - (a.resolution || 0));
    }
    // Remove empty language groups
    for (const lang of Object.keys(groups)) {
      if (groups[lang].length === 0) delete groups[lang];
    }
    return groups;
  }, [downloads]);

  const languageKeys = Object.keys(grouped);

  const isAdultContent = Boolean(
    item?.isAdult ||
    item?.adult ||
    isAdultCategory(title) ||
    isAdultItem(item)
  );

  const handleDownload = (dl) => {
    showAdForSection("download", async () => {
      const resLabel = dl.resolution ? `${dl.resolution}p` : "HD";
      const filename = `${title}${isTV ? ` S${dlSeason}E${dlEpisode}` : ""} [${resLabel}] [${dl.language || "Original"}].mp4`;
      const downloadPath = (await resolveDownloadPath()) || "";
      if (!downloadPath) {
        alert("Please set a download folder in Settings first.");
        return;
      }
      setDownloading(dl);
      try {
        const targetUrl = dl.originalUrl || dl.url;
        const isDash = dl.type === "dash" || (targetUrl || "").includes(".mpd");
        const isHls = dl.type === "hls" || dl.ext === "m3u8" || (targetUrl || "").includes(".m3u8") || (targetUrl || "").includes("/hls/");
        const res = await window.electron.downloadHttpFile({
          url: targetUrl,
          audioUrl: dl.audioUrl || "",
          signCookie: dl.signCookie || "",
          isDash,
          isHls,
          resolution: dl.resolution || 720,
          filename,
          downloadPath,
          mediaId: item.id,
          mediaType: type,
          tmdbId: item.id,
          posterPath: item.poster_path || item.backdrop_path || null,
          subtitles: (captions || []).slice(0, 3),
        });
        if (res?.ok) {
          if (onGoToDownloads) {
            onGoToDownloads();
          } else {
            onClose();
          }
        } else {
          alert(res?.error || "Failed to start download");
        }
      } catch (e) {
        alert(e.message || "Download failed");
      } finally {
        setDownloading(null);
      }
    }, isAdultContent);
  };

  return (
    <div className="dl-modal-overlay" onClick={onClose}>
      <div className="dl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dl-modal-header">
          <h3>Download {title}</h3>
          <button className="dl-modal-close" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="dl-modal-body">
          {/* TV Season/Episode selector */}
          {isTV && (() => {
            const seasonCount = Math.max(
              1,
              Number(item.number_of_seasons) ||
                (Array.isArray(item.seasons) ? item.seasons.length : 0) ||
                1,
            );
            const activeSeasonObj = Array.isArray(item.seasons)
              ? item.seasons.find(
                  (s) => Number(s.season_number ?? s.se ?? s.season) === dlSeason,
                )
              : null;
            const epCount = Math.max(
              1,
              Number(activeSeasonObj?.episode_count) ||
                (Array.isArray(activeSeasonObj?.episodes)
                  ? activeSeasonObj.episodes.length
                  : 0) ||
                Number(item.number_of_episodes) ||
                10,
            );
            return (
              <>
                <div className="dl-season-tabs">
                  {Array.from({ length: seasonCount }, (_, i) => (
                    <button
                      key={i + 1}
                      className={`dl-season-tab${dlSeason === i + 1 ? " active" : ""}`}
                      onClick={() => {
                        setDlSeason(i + 1);
                        setDlEpisode(1);
                      }}
                    >
                      Season {i + 1}
                    </button>
                  ))}
                </div>
                <div className="dl-episode-grid">
                  {Array.from({ length: epCount }, (_, i) => (
                    <button
                      key={i + 1}
                      className={`dl-episode-btn${dlEpisode === i + 1 ? " active" : ""}`}
                      onClick={() => setDlEpisode(i + 1)}
                    >
                      E{i + 1}
                    </button>
                  ))}
                </div>
              </>
            );
          })()}

          {loading && (
            <div className="dl-loading">
              <div className="spinner" />
              <span>Fetching download links...</span>
            </div>
          )}

          {error && (
            <div
              style={{
                textAlign: "center",
                padding: "30px 20px",
                color: "var(--text3)",
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 8 }}>&#9888;</div>
              <div style={{ color: "var(--text)", fontWeight: 500, marginBottom: 4 }}>
                {error}
              </div>
              <div style={{ fontSize: 13 }}>
                Try a different title or check your connection
              </div>
            </div>
          )}

          {!loading && !error && languageKeys.length === 0 && (
            <div
              style={{
                textAlign: "center",
                padding: "30px 20px",
                color: "var(--text3)",
              }}
            >
              No download links available
            </div>
          )}

          {!loading &&
            !error &&
            languageKeys.map((lang) => (
              <div key={lang} className="dl-language-group">
                <div className="dl-language-label">
                  <span>&#127760;</span> {lang}
                </div>
                <div className="dl-quality-list">
                  {grouped[lang].map((dl, i) => (
                    <div
                      key={i}
                      className="dl-quality-item"
                      onClick={() => handleDownload(dl)}
                    >
                      <div className="dl-quality-info">
                        <span className="dl-quality-res">
                          {dl.resolution ? `${dl.resolution}p` : "HD"}
                        </span>
                        {dl.size > 0 && (
                          <span className="dl-quality-size">
                            {formatBytes(dl.size)}
                          </span>
                        )}
                        <span className="dl-quality-ext">
                          {dl.ext || "mp4"}
                        </span>
                      </div>
                      <span className="dl-quality-download">Download</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
