import { useState, useRef, useEffect, memo } from "react";
import { PlayIcon } from "./Icons";

function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatViews(views) {
  if (!views) return null;
  const num = typeof views === "string" ? parseInt(views.replace(/[^0-9]/g, ""), 10) : views;
  if (!num || isNaN(num)) return views;
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toString();
}

const AdultVideoCard = memo(function AdultVideoCard({
  video,
  onClick,
  onOpenNewTab,
  onRefresh,
  onChannelClick,
  onPornstarClick,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const hoverTimeoutRef = useRef(null);
  const videoRef = useRef(null);

  // Close context menu on click outside
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("contextmenu", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("contextmenu", close);
    };
  }, [contextMenu]);

  // Handle preview video playback on hover (plays official preview trailer, NOT full video)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (!isHovered || !video?.previewVideo) {
      try {
        vid.pause();
        vid.removeAttribute("src");
        vid.load();
      } catch (_) {}
      setIsVideoLoaded(false);
      return;
    }

    let isMounted = true;
    vid.src = video.previewVideo;
    vid.muted = true;
    vid.loop = true;
    vid.currentTime = 0;

    const playPromise = vid.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          if (isMounted) setIsVideoLoaded(true);
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
      try {
        vid.pause();
        vid.removeAttribute("src");
        vid.load();
      } catch (_) {}
    };
  }, [isHovered, video?.previewVideo]);

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovered(true);
    }, 180);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setIsHovered(false);
    setIsVideoLoaded(false);
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      } catch (_) {}
    }
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handleChannelClick = (e) => {
    e.stopPropagation();
    if (video.channel && onChannelClick) {
      onChannelClick(
        video.channel,
        video.channelSlug,
        video.channelUrl,
        video.channelAvatar
      );
    }
  };

  const handlePornstarClick = (e, star) => {
    e.stopPropagation();
    if (onPornstarClick) {
      onPornstarClick(star.name, star.slug, star.avatar);
    }
  };

  return (
    <>
      <div
        className="adult-video-card"
        onClick={() => onClick?.(video)}
        onContextMenu={handleContextMenu}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className="adult-video-thumbnail">
          <img
            src={video.thumbnail}
            alt={video.title}
            loading="lazy"
            className="adult-video-thumbnail-img"
          />

          {/* In-Card Video Preview: Official high-resolution teaser trailer */}
          {video.previewVideo && isHovered && (
            <video
              ref={videoRef}
              className={`adult-video-preview-element ${isVideoLoaded ? "loaded" : ""}`}
              muted
              playsInline
              loop
              preload="auto"
              onPlaying={() => setIsVideoLoaded(true)}
              onLoadedData={() => setIsVideoLoaded(true)}
              onError={() => setIsVideoLoaded(false)}
            />
          )}

          {/* Preview loading indicator */}
          {isHovered && !isVideoLoaded && (
            <div className="adult-preview-buffering">
              <div className="adult-preview-loading-indicator" />
            </div>
          )}

          {video.duration && (
            <span className="adult-video-duration">
              {formatDuration(video.duration)}
            </span>
          )}

          {video.quality && (
            <span className={`adult-video-quality q-${video.quality.toLowerCase()}`}>
              {video.quality}
            </span>
          )}

          <div className={`adult-video-overlay ${isVideoLoaded ? "preview-active" : ""}`}>
            <span className="adult-play-icon">
              <PlayIcon />
            </span>
          </div>
        </div>

        <div className="adult-video-info">
          <h3 className="adult-video-title" title={video.title}>
            {video.title}
          </h3>

          <div className="adult-video-meta">
            {video.channel && (
              <span
                className="adult-video-channel adult-clickable"
                onClick={handleChannelClick}
                title={`View all content from ${video.channel}`}
              >
                📺 {video.channel}
              </span>
            )}

            {video.pornstars && video.pornstars.length > 0 && (
              <div className="adult-video-pornstars">
                {video.pornstars.map((star, idx) => (
                  <span
                    key={star.slug || star.name || idx}
                    className="adult-video-pornstar adult-clickable"
                    onClick={(e) => handlePornstarClick(e, star)}
                    title={`View all videos of ${star.name}`}
                  >
                    ★ {star.name}
                    {idx < video.pornstars.length - 1 ? ", " : ""}
                  </span>
                ))}
              </div>
            )}

            {video.views && <span>{formatViews(video.views)} views</span>}
          </div>
        </div>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          className="adult-card-context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="adult-context-item"
            onClick={() => {
              setContextMenu(null);
              onClick?.(video);
            }}
          >
            <span className="adult-context-icon">▶</span>
            <span>Play Video</span>
          </div>
          <div
            className="adult-context-item"
            onClick={() => {
              setContextMenu(null);
              onOpenNewTab?.(video);
            }}
          >
            <span className="adult-context-icon">⧉</span>
            <span>Open in New Tab</span>
          </div>
          <div
            className="adult-context-item"
            onClick={() => {
              setContextMenu(null);
              onRefresh?.();
            }}
          >
            <span className="adult-context-icon">↻</span>
            <span>Reload Tab</span>
          </div>
        </div>
      )}
    </>
  );
});

export default AdultVideoCard;
