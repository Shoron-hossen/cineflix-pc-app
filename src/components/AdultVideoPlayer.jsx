import { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import "./AdultVideoPlayer.css";

export default function AdultVideoPlayer({ videoMetadata, selectedVideo, onClose, autoPlay = true }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const containerRef = useRef(null);
  const progressWrapRef = useRef(null);
  const progressBgRef = useRef(null);
  const previewVideoRef = useRef(null); // Separate video for preview
  const previewCanvasRef = useRef(null); // Canvas for preview
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const [qualities, setQualities] = useState([]);
  const [selectedQuality, setSelectedQuality] = useState(null);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPosition, setHoverPosition] = useState(0);
  
  const controlsTimeoutRef = useRef(null);
  
  // Load video quality
  const loadVideoQuality = useCallback((quality, startTime = 0) => {
    if (!videoMetadata || !videoRef.current) return;
    
    const video = videoRef.current;
    const streamUrl = videoMetadata.qualities[quality] || videoMetadata.streamUrl;
    
    // Cleanup previous HLS instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    
    setIsLoading(true);
    
    if (Hls.isSupported()) {
      const hls = new Hls({
        debug: false,
        enableWorker: true,
        // FAST SEEKING & ANTI-STALL OPTIMIZATION: Moderate buffer to prevent bandwidth choking
        lowLatencyMode: false,
        backBufferLength: 30,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        maxBufferSize: 60 * 1024 * 1024,
        maxBufferHole: 0.8,
        highBufferWatchdogPeriod: 1,
        nudgeMaxRetry: 10,
        nudgeOffset: 0.2,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 4,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 4,
        fragLoadingTimeOut: 30000,
        fragLoadingMaxRetry: 6,
        startLevel: -1, // Auto quality
        abrEwmaDefaultEstimate: 20000000,
        abrBandWidthFactor: 0.9,
        abrBandWidthUpFactor: 0.8,
        startFragPrefetch: true,
        progressive: true,
      });
      
      hlsRef.current = hls;
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
      
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setIsLoading(false);
        if (startTime > 0) {
          video.currentTime = startTime;
        }
        if (autoPlay) {
          video.play().catch(() => {});
        }
      });
      
      hls.on(Hls.Events.ERROR, (event, data) => {
        console.error("HLS error:", data);
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              console.log("Network error, recovering...");
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              console.log("Media error, recovering...");
              hls.recoverMediaError();
              break;
            default:
              console.error("Fatal error, destroying HLS");
              hls.destroy();
              setIsLoading(false);
              break;
          }
        }
      });
      
      // Better buffering for high quality
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        if (autoPlay && video.paused) {
          video.play().catch(() => {});
        }
      });
      
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = streamUrl;
      video.addEventListener("loadedmetadata", () => {
        setIsLoading(false);
        if (startTime > 0) {
          video.currentTime = startTime;
        }
        if (autoPlay) {
          video.play().catch(() => {});
        }
      }, { once: true });
    }
  }, [videoMetadata, autoPlay]);
  
  const previewSeekTimeoutRef = useRef(null);

  // Load preview video (hidden, for timeline hover) using low-res stream to save CPU/bandwidth
  useEffect(() => {
    if (!videoMetadata || !previewVideoRef.current) return;
    
    const previewVideo = previewVideoRef.current;
    // Prefer lowest resolution stream for timeline scrubbing to prevent bandwidth/GPU contention
    const previewStreamUrl =
      videoMetadata.qualities?.["240"] ||
      videoMetadata.qualities?.["360"] ||
      videoMetadata.qualities?.["480"] ||
      videoMetadata.streamUrl;
    
    if (Hls.isSupported()) {
      const previewHls = new Hls({
        debug: false,
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 2,
        maxMaxBufferLength: 5,
        maxBufferSize: 3 * 1024 * 1024,
      });
      
      previewHls.loadSource(previewStreamUrl);
      previewHls.attachMedia(previewVideo);
      previewVideo.muted = true;
      previewVideo.preload = "auto";
      
      return () => {
        previewHls.destroy();
      };
    } else if (previewVideo.canPlayType("application/vnd.apple.mpegurl")) {
      previewVideo.src = previewStreamUrl;
      previewVideo.muted = true;
      previewVideo.preload = "auto";
    }
  }, [videoMetadata]);
  
  // Update preview when hovering with seek throttling
  useEffect(() => {
    if (hoverTime !== null && previewVideoRef.current && duration > 0) {
      const previewVideo = previewVideoRef.current;
      
      if (previewSeekTimeoutRef.current) {
        clearTimeout(previewSeekTimeoutRef.current);
      }

      previewSeekTimeoutRef.current = setTimeout(() => {
        if (previewVideo && !isNaN(hoverTime)) {
          previewVideo.currentTime = hoverTime;
        }
      }, 50);
      
      // Wait for seeked event, then draw to canvas
      const drawFrame = () => {
        if (previewCanvasRef.current && previewVideo) {
          const canvas = previewCanvasRef.current;
          const ctx = canvas.getContext('2d');
          canvas.width = 240;
          canvas.height = 135;
          
          try {
            ctx.drawImage(previewVideo, 0, 0, canvas.width, canvas.height);
          } catch (e) {
            console.error('Failed to draw preview frame:', e);
          }
        }
      };
      
      previewVideo.addEventListener('seeked', drawFrame, { once: true });
      
      return () => {
        if (previewSeekTimeoutRef.current) {
          clearTimeout(previewSeekTimeoutRef.current);
        }
        previewVideo.removeEventListener('seeked', drawFrame);
      };
    }
  }, [hoverTime, duration]);
  
  const videoStreamUrl = videoMetadata?.streamUrl || "";

  // Initialize player once when video stream URL loads
  useEffect(() => {
    if (!videoMetadata || !videoRef.current || !videoStreamUrl) return;
    
    const qualityOptions = Object.keys(videoMetadata.qualities || {})
      .map((quality) => ({
        label: `${quality}p`,
        value: quality,
      }))
      .sort((a, b) => parseInt(b.value) - parseInt(a.value));
    
    setQualities(qualityOptions);
    
    const default1080 = qualityOptions.find(q => q.value === "1080");
    const defaultQuality = default1080 ? "1080" : qualityOptions[0]?.value || "Auto";
    
    setSelectedQuality(defaultQuality);
    
    // INSTANT LOAD - Preload video immediately
    const video = videoRef.current;
    video.preload = "auto";
    video.autoplay = autoPlay;
    
    loadVideoQuality(defaultQuality, 0);
    
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [videoStreamUrl]);
  
  // Video event listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      setCurrentTime(video.currentTime);
    };
    const onDurationChange = () => setDuration(video.duration);
    const onProgress = () => {
      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1));
      }
    };
    const onWaiting = () => setIsLoading(true);
    const onPlaying = () => setIsLoading(false);
    
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("durationchange", onDurationChange);
    video.addEventListener("progress", onProgress);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("durationchange", onDurationChange);
      video.removeEventListener("progress", onProgress);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
    };
  }, []);
  
  // Controls auto-hide
  useEffect(() => {
    const resetTimer = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
      if (isPlaying) {
        controlsTimeoutRef.current = setTimeout(() => {
          setShowControls(false);
        }, 3000);
      }
    };
    
    const onMouseMove = () => resetTimer();
    const onMouseLeave = () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
      setShowControls(false);
    };
    
    const container = containerRef.current;
    if (container) {
      container.addEventListener("mousemove", onMouseMove);
      container.addEventListener("mouseleave", onMouseLeave);
    }
    
    resetTimer();
    
    return () => {
      if (container) {
        container.removeEventListener("mousemove", onMouseMove);
        container.removeEventListener("mouseleave", onMouseLeave);
      }
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, [isPlaying]);
  
  // Handlers
  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
    }
  };
  
  const handleSeek = (e) => {
    if (!videoRef.current || !duration || !progressWrapRef.current) return;
    
    e.stopPropagation();
    
    // Calculate position relative to the WRAP (which has padding)
    const wrapRect = progressWrapRef.current.getBoundingClientRect();
    const clickX = e.clientX - wrapRect.left - 24; // Subtract left padding
    const wrapWidth = wrapRect.width - 48; // Subtract both paddings
    const percent = Math.max(0, Math.min(1, clickX / wrapWidth));
    const newTime = percent * duration;
    
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    videoRef.current.play().catch(() => {});
  };
  
  const handleProgressMouseMove = (e) => {
    if (!duration || !progressWrapRef.current) return;
    
    const wrapRect = progressWrapRef.current.getBoundingClientRect();
    const mouseX = e.clientX - wrapRect.left - 24; // Subtract left padding
    const wrapWidth = wrapRect.width - 48; // Subtract both paddings
    const percent = Math.max(0, Math.min(1, mouseX / wrapWidth));
    const time = percent * duration;
    
    setHoverTime(time);
    setHoverPosition(e.clientX - wrapRect.left); // Position relative to wrap
  };
  
  const handleProgressMouseLeave = () => {
    setHoverTime(null);
  };
  
  const handleVolumeChange = (e) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
    }
  };
  
  const toggleMute = () => {
    if (videoRef.current) {
      const newMuted = !isMuted;
      setIsMuted(newMuted);
      videoRef.current.muted = newMuted;
      if (newMuted) {
        videoRef.current.volume = 0;
      } else {
        videoRef.current.volume = volume;
      }
    }
  };
  
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };
  
  const handleQualityChange = (quality) => {
    setSelectedQuality(quality);
    setShowQualityMenu(false);
    const currentTime = videoRef.current?.currentTime || 0;
    loadVideoQuality(quality, currentTime);
  };
  
  const formatTime = (seconds) => {
    if (!seconds || !isFinite(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };
  
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration > 0 ? (buffered / duration) * 100 : 0;
  
  // Calculate thumb position correctly (accounting for 24px padding)
  const thumbLeftPosition = progressBgRef.current ? 24 + (progressPercent / 100) * (progressBgRef.current.offsetWidth) : 24;
  
  // Close quality menu on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showQualityMenu && !e.target.closest('.adult-quality-wrap')) {
        setShowQualityMenu(false);
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showQualityMenu]);
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (videoRef.current && duration) {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (videoRef.current && duration) {
          videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 10);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, duration]);
  
  // Sync fullscreen state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  return (
    <div ref={containerRef} className={`adult-video-player ${isFullscreen ? "fullscreen" : ""}`}>
      <video
        ref={videoRef}
        className="adult-video-element"
        playsInline
        preload="auto"
        onClick={togglePlay}
        style={{
          backgroundColor: '#000',
        }}
      />
      
      {/* Hidden preview video for timeline hover */}
      <video
        ref={previewVideoRef}
        style={{ display: 'none' }}
        muted
        playsInline
      />
      
      {/* Loading Spinner */}
      {isLoading && (
        <div className="adult-loader">
          <div className="adult-spinner" />
        </div>
      )}
      
      {/* Play Overlay */}
      {!isPlaying && !isLoading && (
        <div className="adult-play-overlay" onClick={togglePlay}>
          <div className="adult-play-btn" />
        </div>
      )}
      
      {/* Controls Bar */}
      <div className={`adult-controls-bar ${showControls ? "" : "hide"}`}>
        <div className="adult-cb-gradient" />
        
        {/* Progress Bar */}
        <div
          ref={progressWrapRef}
          className="adult-progress-wrap"
          onClick={handleSeek}
          onMouseMove={handleProgressMouseMove}
          onMouseLeave={handleProgressMouseLeave}
        >
          <div ref={progressBgRef} className="adult-progress-bg">
            <div className="adult-progress-buffered" style={{ width: `${bufferedPercent}%` }} />
            <div className="adult-progress-filled" style={{ width: `${progressPercent}%` }} />
          </div>
          <div
            className="adult-progress-thumb"
            style={{ left: `${thumbLeftPosition}px` }}
          />
          {hoverTime !== null && (
            <div
              className="adult-progress-tooltip"
              style={{ 
                left: `${hoverPosition}px`,
                transform: 'translateX(-50%)',
              }}
            >
              <div className="adult-tooltip-time">{formatTime(hoverTime)}</div>
              <div className="adult-tooltip-preview">
                <canvas
                  ref={previewCanvasRef}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              </div>
            </div>
          )}
        </div>
        
        {/* Bottom Controls Row */}
        <div className="adult-bottom-row">
          {/* Left Section */}
          <div className="adult-bl">
            {/* Play/Pause Button */}
            <button className="adult-cb" onClick={togglePlay}>
              {isPlaying ? (
                <svg viewBox="0 0 24 24">
                  <rect x="5" y="3" width="4" height="18" />
                  <rect x="15" y="3" width="4" height="18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24">
                  <polygon points="6,3 20,12 6,21" />
                </svg>
              )}
            </button>
            
            {/* Volume */}
            <div className="adult-vol-group">
              <button className="adult-cb adult-small" onClick={toggleMute}>
                {isMuted ? (
                  <svg viewBox="0 0 24 24">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1-3.29-2.5-4.03v8.06c1.5-.74 2.5-2.26 2.5-4.03z" />
                    <line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" strokeWidth="2" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8.5v7a4.47 4.47 0 002.5-3.5zm2.5 0A7 7 0 0014 5.7v2.05a5 5 0 010 8.5v2.05A7 7 0 0019 12z" />
                  </svg>
                )}
              </button>
              <div className="adult-vol-slider-wrap">
                <input
                  type="range"
                  className="adult-vol-slider"
                  min="0"
                  max="1"
                  step="0.02"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                />
              </div>
            </div>
            
            {/* Time Display */}
            <span className="adult-time-display">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
          
          {/* Center Section - Title */}
          <div className="adult-bc">
            <span className="adult-title-text">{videoMetadata?.title}</span>
          </div>
          
          {/* Right Section */}
          <div className="adult-br">
            {/* Quality Selector */}
            {qualities.length > 0 && (
              <div className="adult-quality-wrap">
                <button
                  className="adult-cb adult-small adult-quality-btn"
                  onClick={() => setShowQualityMenu(!showQualityMenu)}
                >
                  {selectedQuality}p
                </button>
                {showQualityMenu && (
                  <div className="adult-quality-dropdown">
                    {qualities.map((q) => (
                      <div
                        key={q.value}
                        className={`adult-quality-opt ${selectedQuality === q.value ? "active" : ""}`}
                        onClick={() => handleQualityChange(q.value)}
                      >
                        {q.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            {/* Fullscreen Button */}
            <button className="adult-cb adult-small" onClick={toggleFullscreen}>
              <svg viewBox="0 0 24 24">
                <polyline points="15 3 21 3 21 9" fill="none" stroke="currentColor" strokeWidth="2" />
                <polyline points="9 21 3 21 3 15" fill="none" stroke="currentColor" strokeWidth="2" />
                <line x1="21" y1="3" x2="14" y2="10" stroke="currentColor" strokeWidth="2" />
                <line x1="3" y1="21" x2="10" y2="14" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
