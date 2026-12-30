import { useState, useEffect, useRef, useCallback } from "react";
import Hls from "hls.js";

const PRIMARY = "#E50914";

const GENRE_BANNERS = [
  { id: "Trending", title: "Trending", desc: "Global & hot tracks right now", start: "#B91C1C", end: "#450A0A", icon: "flame" },
  { id: "Bengali", title: "Bengali", desc: "Bangla hits & classics", start: "#8B5E12", end: "#2E1E04", icon: "film" },
  { id: "Coke Studio", title: "Coke Studio", desc: "Live fusion sessions", start: "#9D174D", end: "#3B0720", icon: "mic" },
  { id: "Gaan Bangla", title: "Gaan Bangla", desc: "Wind of Change & originals", start: "#0F766E", end: "#042F2E", icon: "wave" },
  { id: "Bollywood", title: "Bollywood", desc: "Chart-topping Hindi hits", start: "#C2410C", end: "#431407", icon: "spark" },
  { id: "Punjabi", title: "Punjabi", desc: "Bhangra & urban beats", start: "#B45309", end: "#451A03", icon: "bolt" },
  { id: "Pop", title: "Pop", desc: "Global pop anthems", start: "#1D4ED8", end: "#172554", icon: "globe" },
  { id: "Lofi", title: "Lofi", desc: "Chill beats to focus", start: "#4338CA", end: "#1E1B4B", icon: "moon" },
  { id: "Romantic", title: "Romantic", desc: "Love songs & melodies", start: "#BE185D", end: "#500724", icon: "heart" },
  { id: "Hip-Hop", title: "Hip-Hop", desc: "Rap, trap & street flows", start: "#6D28D9", end: "#2E1065", icon: "headphones" },
  { id: "Telugu", title: "Telugu", desc: "Tollywood top tracks", start: "#15803D", end: "#052E16", icon: "disc" },
  { id: "Tamil", title: "Tamil", desc: "Kollywood essentials", start: "#0369A1", end: "#082F49", icon: "disc" },
];

// Verified real artist photos (global + Bollywood + Bangladesh)
const TOP_ARTISTS = [
  { id: "the-weeknd", name: "The Weeknd", image: "https://cdn-images.dzcdn.net/images/artist/581693b4724a7fcfa754455101e13a44/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "taylor-swift", name: "Taylor Swift", image: "https://cdn-images.dzcdn.net/images/artist/cc2495870fe1a792ad0cdb05501ad5ec/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "ed-sheeran", name: "Ed Sheeran", image: "https://cdn-images.dzcdn.net/images/artist/d6bb84390641d8ae9118228d9544e53d/250x250-000000-80-0-0.jpg", tag: "Pop" },
  { id: "billie-eilish", name: "Billie Eilish", image: "https://cdn-images.dzcdn.net/images/artist/8eab1a9a644889aabaca1e193e05f984/250x250-000000-80-0-0.jpg", tag: "Alt Pop" },
  { id: "bruno-mars", name: "Bruno Mars", image: "https://cdn-images.dzcdn.net/images/artist/90f0b5b11df4f87ee878f38569b5995b/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "drake", name: "Drake", image: "https://cdn-images.dzcdn.net/images/artist/eb0ed5b21d1ea5af021fc074ded0e91f/250x250-000000-80-0-0.jpg", tag: "Hip-Hop" },
  { id: "ariana-grande", name: "Ariana Grande", image: "https://a10.gaanacdn.com/gn_img/artists/a7LWBaz3zX/7LWBk2mzbz/size_m_1718015457.jpg", fallbackImage: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/25/ArianaGrande-byPhilipRomano6_%28crop_1%29.jpg/330px-ArianaGrande-byPhilipRomano6_%28crop_1%29.jpg", tag: "Global Pop" },
  { id: "coldplay", name: "Coldplay", image: "https://cdn-images.dzcdn.net/images/artist/3087954bca22f306324912e5ac8375c3/250x250-000000-80-0-0.jpg", tag: "Pop Rock" },
  { id: "imagine-dragons", name: "Imagine Dragons", image: "https://cdn-images.dzcdn.net/images/artist/1ba025c23cae3dee14b51152990285fc/250x250-000000-80-0-0.jpg", tag: "Rock" },
  { id: "bts", name: "BTS", image: "https://cdn-images.dzcdn.net/images/artist/b5c64fa8216ca158e52b4d88bd9388ff/250x250-000000-80-0-0.jpg", tag: "K-Pop" },
  { id: "justin-bieber", name: "Justin Bieber", image: "https://cdn-images.dzcdn.net/images/artist/fe097f693cebf1f882e3da79e99e3bf9/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "dua-lipa", name: "Dua Lipa", image: "https://cdn-images.dzcdn.net/images/artist/877872aaf75694f11d53c318700ab2b5/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "sabrina-carpenter", name: "Sabrina Carpenter", image: "https://cdn-images.dzcdn.net/images/artist/4a9cdc7737e2a0e59b4917b47884b859/250x250-000000-80-0-0.jpg", tag: "Global Pop" },
  { id: "arijit-singh", name: "Arijit Singh", image: "https://cdn-images.dzcdn.net/images/artist/ac5350cff290edd5b69fa584b8b1bd4f/250x250-000000-80-0-0.jpg", tag: "Bollywood" },
  { id: "shreya-ghoshal", name: "Shreya Ghoshal", image: "https://cdn-images.dzcdn.net/images/artist/3bb832d37d10ff2affcfa9afdc7c68a0/250x250-000000-80-0-0.jpg", tag: "Bollywood" },
  { id: "atif-aslam", name: "Atif Aslam", image: "https://cdn-images.dzcdn.net/images/artist/0ea90444148fff9c11d77f06a344724e/250x250-000000-80-0-0.jpg", tag: "Bollywood / Pop" },
  { id: "pritam", name: "Pritam", image: "https://cdn-images.dzcdn.net/images/artist/d4914ccd414067cd5e2c108867079a85/250x250-000000-80-0-0.jpg", tag: "Bollywood" },
  { id: "tahsan", name: "Tahsan", image: "https://cdn-images.dzcdn.net/images/artist/f923621137f5f592a7fd81f8e55afdb1/250x250-000000-80-0-0.jpg", tag: "Bangladeshi" },
  { id: "habib-wahid", name: "Habib Wahid", image: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/54/Habib_Wahid_in_2022.jpg/330px-Habib_Wahid_in_2022.jpg", fallbackImage: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/25/cf/6c/25cf6c00-e2cc-08e9-43cb-0d44622cbe2c/b45601ba-ba43-4a6f-b3ed-4176bb982d2a.jpg/400x400bb.jpg", tag: "Bangladeshi" },
  { id: "james", name: "James", image: "https://cdn-images.dzcdn.net/images/artist/2cff837d0349f0b4ac4b5bd92ac69b2e/250x250-000000-80-0-0.jpg", tag: "Nagar Baul" },
];

const TOP_CHARTS = [
  { id: "gaana-dj-hot-top-50", name: "Global & Hot Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/ZaP37OR3Dy/P375oPv1bD/size_l.jpg", tag: "Trending", accent: "#B91C1C", end: "#3B0A0A" },
  { id: "gaana-dj-gaana-international-top-50", name: "International Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/oAJbDElKnL/JbDEDR0lKn/size_l.jpg", tag: "Worldwide", accent: "#1D4ED8", end: "#172554" },
  { id: "gaana-dj-pop-top-50", name: "Pop Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/Dk9KNk23Bx/9KN6Xy6dKB/size_l.jpg", tag: "Pop", accent: "#0F766E", end: "#042F2E" },
  { id: "gaana-dj-k-pop-top-50", name: "K-Pop Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/oAJbDElKnL/JbDEDR0lKn/size_l.jpg", tag: "K-Pop", accent: "#9333EA", end: "#3B0764" },
  { id: "gaana-dj-hip-hop-top-50", name: "Hip-Hop Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/Oxd3xP3gVY/d3xG1d2RKg/size_l.jpg", tag: "Hip-Hop", accent: "#6D28D9", end: "#2E1065" },
  { id: "gaana-dj-hindi-top-50-1", name: "Hindi Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/P7m3GNKqxo/7m3GQwOybq/size_l.jpg", tag: "Hindi", accent: "#E50914", end: "#450A0A" },
  { id: "gaana-dj-bengali-top-50", name: "Bengali Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/ZaP37RKDy7/aP37qwJ9bD/size_l.jpg", tag: "Bengali", accent: "#15803D", end: "#052E16" },
  { id: "gaana-dj-punjabi-top-50-1", name: "Punjabi Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/w4MKPgOboj/4MKP2xArWo/size_l.jpg", tag: "Punjabi", accent: "#C2410C", end: "#431407" },
  { id: "gaana-dj-hindi-romance-top-50", name: "Romance Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/zLp36v3rGe/Lp36kP5NWr/size_l.jpg", tag: "Romance", accent: "#BE185D", end: "#500724" },
  { id: "gaana-dj-dance-top-50-1", name: "Dance Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/Dk9KNk23Bx/9KN6Xy6dKB/size_l.jpg", tag: "Dance", accent: "#0369A1", end: "#082F49" },
  { id: "gaana-dj-2000s-top-50", name: "2000s Bollywood Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/Oxd3xP3gVY/d3xG1d2RKg/size_l.jpg", tag: "Retro", accent: "#A16207", end: "#422006" },
  { id: "gaana-dj-90s-top-50", name: "90s Classics Top 50", coverUrl: "https://a10.gaanacdn.com/gn_pl_img/playlists/P7m3GNKqxo/7m3GQwOybq/size_l.jpg", tag: "Classics", accent: "#4338CA", end: "#1E1B4B" },
];

// Client-side memory caches for instant, snappy genre & chart switching
const _genreCache = new Map();
const _chartCache = new Map();

function fmtTime(t) {
  if (!t || isNaN(t) || t < 0) return "0:00";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtDuration(d) {
  if (!d) return "";
  if (typeof d === "string" && d.includes(":")) return d;
  const num = Number(d);
  if (!isNaN(num) && num > 0) return fmtTime(num);
  return "";
}

// ── Crisp Inline SVG Icons (zero emojis) ───────────────────────────────────
function SvgIcon({ children, size = 18, strokeWidth = 1.9, fill = "none", style }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={fill === "none" ? "currentColor" : "none"}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, display: "block", ...style }}
    >
      {children}
    </svg>
  );
}

const IconSearch = ({ size = 16 }) => (
  <SvgIcon size={size}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </SvgIcon>
);

const IconPlay = ({ size = 18 }) => (
  <SvgIcon size={size} fill="currentColor">
    <polygon points="6 4 20 12 6 20 6 4" />
  </SvgIcon>
);

const IconPause = ({ size = 18 }) => (
  <SvgIcon size={size} fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </SvgIcon>
);

const IconPrev = ({ size = 18 }) => (
  <SvgIcon size={size} fill="currentColor">
    <polygon points="19 20 9 12 19 4 19 20" />
    <rect x="5" y="4" width="2.2" height="16" rx="1" />
  </SvgIcon>
);

const IconNext = ({ size = 18 }) => (
  <SvgIcon size={size} fill="currentColor">
    <polygon points="5 4 15 12 5 20 5 4" />
    <rect x="16.8" y="4" width="2.2" height="16" rx="1" />
  </SvgIcon>
);

const IconChevronLeft = ({ size = 26 }) => (
  <SvgIcon size={size} strokeWidth={2.4}>
    <polyline points="15 18 9 12 15 6" />
  </SvgIcon>
);

const IconChevronRight = ({ size = 26 }) => (
  <SvgIcon size={size} strokeWidth={2.4}>
    <polyline points="9 18 15 12 9 6" />
  </SvgIcon>
);

const IconHeart = ({ size = 16, filled = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={filled ? PRIMARY : "none"}
    stroke={filled ? PRIMARY : "currentColor"}
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ flexShrink: 0, display: "block" }}
  >
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);

const IconPlus = ({ size = 16 }) => (
  <SvgIcon size={size}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </SvgIcon>
);

const IconListPlus = ({ size = 17 }) => (
  <SvgIcon size={size}>
    <line x1="3" y1="6" x2="15" y2="6" />
    <line x1="3" y1="12" x2="15" y2="12" />
    <line x1="3" y1="18" x2="10" y2="18" />
    <line x1="18" y1="14" x2="18" y2="20" />
    <line x1="15" y1="17" x2="21" y2="17" />
  </SvgIcon>
);

const IconVolume = ({ size = 16, muted = false }) => (
  <SvgIcon size={size}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    {muted ? (
      <>
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </>
    ) : (
      <>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </>
    )}
  </SvgIcon>
);

const IconRepeat = ({ size = 15, single = false }) => (
  <SvgIcon size={size}>
    <polyline points="17 1 21 5 17 9" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <polyline points="7 23 3 19 7 15" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    {single && <path d="M11.5 10h1v4" />}
  </SvgIcon>
);

const IconBack = ({ size = 16 }) => (
  <SvgIcon size={size}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </SvgIcon>
);

const IconTrash = ({ size = 15 }) => (
  <SvgIcon size={size}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </SvgIcon>
);

const IconClose = ({ size = 15 }) => (
  <SvgIcon size={size}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </SvgIcon>
);

const IconMusicNote = ({ size = 20 }) => (
  <SvgIcon size={size}>
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </SvgIcon>
);

function GenreBannerIcon({ type, size = 34 }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "#fff", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", style: { flexShrink: 0, opacity: 0.95 } };
  switch (type) {
    case "flame":
      return (
        <svg {...common}>
          <path d="M12 2c.5 3.5-2 5.5-2 8.5a4 4 0 0 0 8 0c0-3.5-3-6.5-6-8.5z" />
          <path d="M8.5 10.5C6.5 12 6 14 6 15.5a6 6 0 0 0 12 0" />
        </svg>
      );
    case "mic":
      return (
        <svg {...common}>
          <rect x="9" y="2" width="6" height="11" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0" />
          <line x1="12" y1="17" x2="12" y2="21" />
          <line x1="8" y1="21" x2="16" y2="21" />
        </svg>
      );
    case "wave":
      return (
        <svg {...common}>
          <line x1="4" y1="10" x2="4" y2="14" />
          <line x1="8" y1="6" x2="8" y2="18" />
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="16" y1="7" x2="16" y2="17" />
          <line x1="20" y1="10" x2="20" y2="14" />
        </svg>
      );
    case "spark":
      return (
        <svg {...common}>
          <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...common}>
          <polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2" />
        </svg>
      );
    case "globe":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "moon":
      return (
        <svg {...common}>
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      );
    case "headphones":
      return (
        <svg {...common}>
          <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z" />
          <path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
        </svg>
      );
    case "disc":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      );
  }
}

// ── Scrollable Row without Scrollbar (shows < > icons only on hover, no circle) ──
function ScrollRow({ children }) {
  const rowRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const syncScroll = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    syncScroll();
    window.addEventListener("resize", syncScroll);
    return () => window.removeEventListener("resize", syncScroll);
  }, [syncScroll, children]);

  const scrollByDir = (dir) => {
    const el = rowRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(360, el.clientWidth * 0.72), behavior: "smooth" });
  };

  return (
    <div className="mp-scroll-row-wrap">
      {canLeft && (
        <button
          type="button"
          className="mp-row-arrow left"
          onClick={() => scrollByDir(-1)}
          aria-label="Scroll left"
        >
          <IconChevronLeft size={28} />
        </button>
      )}
      <div ref={rowRef} className="mp-horizontal-row" onScroll={syncScroll}>
        {children}
      </div>
      {canRight && (
        <button
          type="button"
          className="mp-row-arrow right"
          onClick={() => scrollByDir(1)}
          aria-label="Scroll right"
        >
          <IconChevronRight size={28} />
        </button>
      )}
    </div>
  );
}

// Module-level persistent music playback state (persists across page switches)
const globalMusicState = {
  audio: null,
  hls: null,
  currentSong: null,
  isPlaying: false,
  position: 0,
  duration: 0,
  volume: 0.8,
  queue: [],
  queueIndex: -1,
  isAutoplay: true,
  repeatMode: "all",
  dolbyEnabled: false,
  dolbyCtx: null,
  dolbyNodes: {},
};

function stopActiveMusic() {
  if (globalMusicState.hls) {
    try { globalMusicState.hls.destroy(); } catch (_) {}
    globalMusicState.hls = null;
  }
  if (globalMusicState.dolbyCtx) {
    try { globalMusicState.dolbyCtx.close(); } catch (_) {}
    globalMusicState.dolbyCtx = null;
    globalMusicState.dolbyNodes = {};
  }
  if (globalMusicState.audio) {
    try {
      globalMusicState.audio.pause();
      globalMusicState.audio.src = "";
      globalMusicState.audio.load();
    } catch (_) {}
    globalMusicState.audio = null;
  }
  if (window.__mb_current_audio) {
    try {
      window.__mb_current_audio.pause();
      window.__mb_current_audio.src = "";
      window.__mb_current_audio.load();
    } catch (_) {}
    window.__mb_current_audio = null;
  }
  globalMusicState.isPlaying = false;
}

function attachDolbyChain(audio, enabled) {
  if (!audio) return;
  try {
    if (!globalMusicState.dolbyCtx) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const source = ctx.createMediaElementSource(audio);

      const bass = ctx.createBiquadFilter(); bass.type = "lowshelf"; bass.frequency.value = 80;
      const lowMid = ctx.createBiquadFilter(); lowMid.type = "peaking"; lowMid.frequency.value = 300; lowMid.Q.value = 0.9;
      const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1500; mid.Q.value = 0.5;
      const highMid = ctx.createBiquadFilter(); highMid.type = "peaking"; highMid.frequency.value = 5000; highMid.Q.value = 0.7;
      const treble = ctx.createBiquadFilter(); treble.type = "highshelf"; treble.frequency.value = 10000;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -15; compressor.ratio.value = 3; compressor.attack.value = 0.005; compressor.release.value = 0.2; compressor.knee.value = 8;

      const exciter = ctx.createWaveShaper();
      exciter.oversample = "4x";
      const n = 44100; const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = ((Math.PI + 0.1) * x) / (Math.PI + 0.1 * Math.abs(x)) + 0.08 * Math.sin(x * Math.PI) * x * x;
      }
      exciter.curve = curve;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.01; limiter.knee.value = 0;

      const master = ctx.createGain();
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      const delayL = ctx.createDelay(0.0003); delayL.delayTime.value = 0;
      const delayR = ctx.createDelay(0.0003); delayR.delayTime.value = 0.00019;

      source.connect(bass); bass.connect(lowMid); lowMid.connect(mid);
      mid.connect(highMid); highMid.connect(treble); treble.connect(compressor);
      compressor.connect(exciter); exciter.connect(limiter); limiter.connect(master);

      master.connect(splitter);
      splitter.connect(delayL, 0); delayL.connect(merger, 0, 0);
      splitter.connect(delayR, 1); delayR.connect(merger, 0, 1);
      merger.connect(ctx.destination);

      globalMusicState.dolbyCtx = ctx;
      globalMusicState.dolbyNodes = { bass, lowMid, mid, highMid, treble, master };
    }

    const ctx = globalMusicState.dolbyCtx;
    const nodes = globalMusicState.dolbyNodes;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const t = ctx.currentTime + 0.03;
    if (enabled) {
      nodes.bass.gain.setTargetAtTime(10, t, 0.03);
      nodes.lowMid.gain.setTargetAtTime(2.5, t, 0.03);
      nodes.mid.gain.setTargetAtTime(2, t, 0.03);
      nodes.highMid.gain.setTargetAtTime(4.5, t, 0.03);
      nodes.treble.gain.setTargetAtTime(7, t, 0.03);
      nodes.master.gain.setTargetAtTime(1.15, t, 0.03);
    } else {
      nodes.bass.gain.setTargetAtTime(0, t, 0.03);
      nodes.lowMid.gain.setTargetAtTime(0, t, 0.03);
      nodes.mid.gain.setTargetAtTime(0, t, 0.03);
      nodes.highMid.gain.setTargetAtTime(0, t, 0.03);
      nodes.treble.gain.setTargetAtTime(0, t, 0.03);
      nodes.master.gain.setTargetAtTime(1, t, 0.03);
    }
  } catch (e) {
    console.error("[music] Dolby audio error:", e);
  }
}

export default function MusicPage() {
  const api = window.electron;

  const [isLoading, setIsLoading] = useState(() => {
    try {
      const c = JSON.parse(localStorage.getItem("mb_music_home_cache_v2") || "null");
      return !(c?.trendingSongs?.length > 0);
    } catch {
      return true;
    }
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchArtists, setSearchArtists] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const [trendingSongs, setTrendingSongs] = useState(() => {
    try {
      const c = JSON.parse(localStorage.getItem("mb_music_home_cache_v2") || "null");
      return c?.trendingSongs || [];
    } catch {
      return [];
    }
  });
  const [newReleases, setNewReleases] = useState(() => {
    try {
      const c = JSON.parse(localStorage.getItem("mb_music_home_cache_v2") || "null");
      return c?.newReleases || [];
    } catch {
      return [];
    }
  });

  // null = Discover overview; string = open genre collection view (including "Trending")
  const [activeGenre, setActiveGenre] = useState(null);
  const [genreSongs, setGenreSongs] = useState([]);
  const [genreLoading, setGenreLoading] = useState(false);

  const [charts, setCharts] = useState(TOP_CHARTS);
  const [activeChart, setActiveChart] = useState(null);
  const [chartSongs, setChartSongs] = useState([]);
  const [chartLoading, setChartLoading] = useState(false);

  const [artistView, setArtistView] = useState(null);
  const [artistSongs, setArtistSongs] = useState([]);
  const [artistLoading, setArtistLoading] = useState(false);

  const [currentSong, setCurrentSong] = useState(() => globalMusicState.currentSong);
  const [isPlaying, setIsPlaying] = useState(() =>
    globalMusicState.audio ? !globalMusicState.audio.paused : globalMusicState.isPlaying
  );
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [position, setPosition] = useState(() =>
    globalMusicState.audio ? globalMusicState.audio.currentTime : globalMusicState.position
  );
  const [duration, setDuration] = useState(() =>
    globalMusicState.audio ? (globalMusicState.audio.duration || 0) : globalMusicState.duration
  );
  const [volume, setVolume] = useState(() => globalMusicState.volume);
  const [queue, setQueue] = useState(() => globalMusicState.queue);
  const [queueIndex, setQueueIndex] = useState(() => globalMusicState.queueIndex);
  const [isAutoplay, setIsAutoplay] = useState(() => globalMusicState.isAutoplay);
  const [repeatMode, setRepeatMode] = useState(() => globalMusicState.repeatMode);
  const [dolbyEnabled, setDolbyEnabled] = useState(() => globalMusicState.dolbyEnabled);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [playlistMenuSong, setPlaylistMenuSong] = useState(null);

  const isAutoplayRef = useRef(isAutoplay);
  const repeatModeRef = useRef(repeatMode);
  const queueRef = useRef(queue);
  const queueIndexRef = useRef(queueIndex);
  const dolbyEnabledRef = useRef(dolbyEnabled);
  const playSongRef = useRef(null);

  useEffect(() => { isAutoplayRef.current = isAutoplay; globalMusicState.isAutoplay = isAutoplay; }, [isAutoplay]);
  useEffect(() => { repeatModeRef.current = repeatMode; globalMusicState.repeatMode = repeatMode; }, [repeatMode]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => { dolbyEnabledRef.current = dolbyEnabled; globalMusicState.dolbyEnabled = dolbyEnabled; }, [dolbyEnabled]);

  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem("musicFavorites") || "[]"); } catch { return []; }
  });
  const [playlists, setPlaylists] = useState(() => {
    try { return JSON.parse(localStorage.getItem("musicPlaylists") || "[]"); } catch { return []; }
  });

  const [view, setView] = useState("home");
  const [activePlaylist, setActivePlaylist] = useState(null);
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [sidebarWidth, setSidebarWidth] = useState(84);
  const [contextMenu, setContextMenu] = useState(null);

  const audioRef = useRef(null);
  const hlsRef = useRef(null);
  const searchTimeoutRef = useRef(null);
  const playRequestIdRef = useRef(0);
  const chartSectionRef = useRef(null);
  const contentScrollRef = useRef(null);

  useEffect(() => {
    const audio = globalMusicState.audio;
    if (!audio) return;

    audioRef.current = audio;
    hlsRef.current = globalMusicState.hls;

    setCurrentSong(globalMusicState.currentSong);
    setIsPlaying(!audio.paused);
    setPosition(audio.currentTime || 0);
    setDuration(audio.duration || 0);

    const onTime = () => {
      setPosition(audio.currentTime);
      globalMusicState.position = audio.currentTime;
    };
    const onDur = () => {
      setDuration(audio.duration || 0);
      globalMusicState.duration = audio.duration || 0;
    };
    const onPlay = () => { setIsPlaying(true); globalMusicState.isPlaying = true; };
    const onPause = () => { setIsPlaying(false); globalMusicState.isPlaying = false; };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onDur);
    audio.addEventListener("loadedmetadata", onDur);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onDur);
      audio.removeEventListener("loadedmetadata", onDur);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, []);

  useEffect(() => {
    const handleStopMusic = () => {
      stopActiveMusic();
      audioRef.current = null;
      hlsRef.current = null;
      globalMusicState.currentSong = null;
      setCurrentSong(null);
      setIsPlaying(false);
      setIsAudioLoading(false);
    };
    window.__mb_stop_music = handleStopMusic;
    window.addEventListener("cineflix-stop-music", handleStopMusic);
    return () => window.removeEventListener("cineflix-stop-music", handleStopMusic);
  }, []);

  useEffect(() => {
    if (!showPlaylistMenu) return;
    const handleClickOutside = (e) => {
      if (!e.target.closest(".mp-playlist-popover")) {
        setShowPlaylistMenu(false);
        setPlaylistMenuSong(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showPlaylistMenu]);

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

  const openSongContextMenu = useCallback((e, song, onRemoveCustom = null) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 100);
    setContextMenu({ type: "song", song, onRemoveCustom, x, y });
  }, []);

  const openPlaylistContextMenu = useCallback((e, playlist) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 60);
    setContextMenu({ type: "playlist", playlist, x, y });
  }, []);

  useEffect(() => {
    try { localStorage.setItem("musicFavorites", JSON.stringify(favorites)); } catch {}
  }, [favorites]);

  useEffect(() => {
    try { localStorage.setItem("musicPlaylists", JSON.stringify(playlists)); } catch {}
  }, [playlists]);

  const isSongFavorite = useCallback((songId) => favorites.some((s) => s.id === songId), [favorites]);

  const toggleFavorite = useCallback((song) => {
    if (!song) return;
    setFavorites((prev) =>
      prev.some((s) => s.id === song.id) ? prev.filter((s) => s.id !== song.id) : [...prev, song]
    );
  }, []);

  const createPlaylist = useCallback((name) => {
    const newPlaylist = {
      id: Date.now().toString(),
      name: name.trim(),
      songs: [],
      createdAt: Date.now(),
    };
    setPlaylists((prev) => [...prev, newPlaylist]);
    return newPlaylist;
  }, []);

  const addToPlaylist = useCallback((playlistId, song) => {
    if (!song) return;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.songs.some((s) => s.id === song.id)) return pl;
        return { ...pl, songs: [...pl.songs, song] };
      })
    );
  }, []);

  const removeSongFromPlaylist = useCallback((playlistId, songId) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId ? { ...pl, songs: pl.songs.filter((s) => s.id !== songId) } : pl
      )
    );
  }, []);

  const deletePlaylist = useCallback((playlistId) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  useEffect(() => {
    const checkSidebarWidth = () => {
      const sidebar = document.querySelector(".sidebar");
      if (sidebar) setSidebarWidth(sidebar.offsetWidth || 84);
    };
    checkSidebarWidth();
    const sidebar = document.querySelector(".sidebar");
    const observer = new MutationObserver(checkSidebarWidth);
    if (sidebar) {
      observer.observe(sidebar, { attributes: true, attributeFilter: ["class"] });
      sidebar.addEventListener("transitionend", checkSidebarWidth);
    }
    window.addEventListener("resize", checkSidebarWidth);
    return () => {
      observer.disconnect();
      if (sidebar) sidebar.removeEventListener("transitionend", checkSidebarWidth);
      window.removeEventListener("resize", checkSidebarWidth);
    };
  }, []);

  // Load Music home data
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!api?.musicHome) {
          setIsLoading(false);
          return;
        }
        const data = await api.musicHome();
        if (!mounted || !data) return;
        if (data.charts && data.charts.length > 0) {
          setCharts(
            data.charts.map((ch, idx) => ({
              ...TOP_CHARTS[idx % TOP_CHARTS.length],
              ...ch,
              accent: ch.accent || TOP_CHARTS[idx % TOP_CHARTS.length].accent,
              end: ch.end || TOP_CHARTS[idx % TOP_CHARTS.length].end,
            }))
          );
        }
        if (data.trendingSongs && data.trendingSongs.length > 0) setTrendingSongs(data.trendingSongs);
        if (data.newReleases && data.newReleases.length > 0) setNewReleases(data.newReleases);
        try {
          localStorage.setItem(
            "mb_music_home_cache_v2",
            JSON.stringify({
              trendingSongs: data.trendingSongs || [],
              newReleases: data.newReleases || [],
            })
          );
        } catch {}
      } catch (e) {
        console.error("[music] Load error:", e);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [api]);

  // Open any genre (including Trending!) with instant client-side cache
  const loadCategory = useCallback(async (cat) => {
    setActiveGenre(cat);
    setActiveChart(null);
    setChartSongs([]);
    setChartLoading(false);
    contentScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });

    if (_genreCache.has(cat)) {
      setGenreSongs(_genreCache.get(cat));
      setGenreLoading(false);
      return;
    }

    setGenreLoading(true);
    setGenreSongs([]);
    try {
      const data = await api.musicCategory(cat);
      const list = data?.trendingSongs || [];
      if (list.length > 0) _genreCache.set(cat, list);
      setGenreSongs(list);
    } catch (e) {
      console.error("[music] Category error:", e);
      setGenreSongs([]);
    } finally {
      setGenreLoading(false);
    }
  }, [api]);

  // Load a Top Chart playlist with instant client-side cache
  const loadChart = useCallback(async (chart) => {
    setActiveChart(chart);
    setTimeout(() => {
      chartSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);

    if (_chartCache.has(chart.id)) {
      setChartSongs(_chartCache.get(chart.id));
      setChartLoading(false);
      return;
    }

    setChartSongs([]);
    setChartLoading(true);
    try {
      const data = await api.musicPlaylist(chart);
      const list = data?.songs || [];
      if (list.length > 0) _chartCache.set(chart.id, list);
      setChartSongs(list);
    } catch (e) {
      console.error("[music] Chart error:", e);
      setChartSongs([]);
    } finally {
      setChartLoading(false);
    }
  }, [api]);

  // Search
  const handleSearch = useCallback((val) => {
    setSearchQuery(val);
    setArtistView(null);
    setArtistSongs([]);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    if (!val.trim()) {
      setSearchResults([]);
      setSearchArtists([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const data = await api.musicSearch(val.trim());
        setSearchResults(data?.songs || []);
        setSearchArtists(data?.artists || []);
      } catch {
        setSearchResults([]);
        setSearchArtists([]);
      } finally {
        setIsSearching(false);
      }
    }, 260);
  }, [api]);

  // Play song
  const playSong = useCallback(async (song, songList = []) => {
    const requestId = ++playRequestIdRef.current;

    stopActiveMusic();
    audioRef.current = null;
    hlsRef.current = null;

    setCurrentSong(song);
    globalMusicState.currentSong = song;
    setIsPlaying(false);
    globalMusicState.isPlaying = false;
    setIsAudioLoading(true);
    setPosition(0);
    globalMusicState.position = 0;
    setDuration(0);
    globalMusicState.duration = 0;

    if (songList.length > 0) {
      setQueue(songList);
      globalMusicState.queue = songList;
      queueRef.current = songList;
      const idx = songList.findIndex((s) => s.id === song.id);
      const chosenIdx = idx >= 0 ? idx : 0;
      setQueueIndex(chosenIdx);
      globalMusicState.queueIndex = chosenIdx;
      queueIndexRef.current = chosenIdx;
    }

    try {
      const res = await api.musicStreamUrl(song.id);
      if (playRequestIdRef.current !== requestId) return;
      if (!res?.url) throw new Error("No stream URL");

      const audio = new Audio();
      audio.crossOrigin = "anonymous";
      audio.volume = globalMusicState.volume;

      audio.onloadedmetadata = () => {
        if (playRequestIdRef.current !== requestId) return;
        setDuration(audio.duration);
        globalMusicState.duration = audio.duration;
        setIsAudioLoading(false);
      };

      audio.ontimeupdate = () => {
        if (playRequestIdRef.current !== requestId) return;
        setPosition(audio.currentTime);
        globalMusicState.position = audio.currentTime;
      };

      audio.onplay = () => { setIsPlaying(true); globalMusicState.isPlaying = true; };
      audio.onpause = () => { setIsPlaying(false); globalMusicState.isPlaying = false; };

      audio.onended = () => {
        if (playRequestIdRef.current !== requestId) return;
        if (repeatModeRef.current === "single") {
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }
        if (isAutoplayRef.current) {
          const q = queueRef.current;
          const qi = queueIndexRef.current;
          if (q.length > 0 && qi >= 0) {
            const nextIdx = (qi + 1) % q.length;
            playSongRef.current?.(q[nextIdx], q);
          }
        } else {
          setIsPlaying(false);
          globalMusicState.isPlaying = false;
        }
      };

      audio.onerror = () => {
        if (playRequestIdRef.current !== requestId) return;
        setIsAudioLoading(false);
      };

      let hls = null;
      if (res.url.includes(".m3u8") && Hls.isSupported()) {
        hls = new Hls({ enableWorker: true });
        hls.loadSource(res.url);
        hls.attachMedia(audio);
        hlsRef.current = hls;
        globalMusicState.hls = hls;
      } else {
        audio.src = res.url;
      }

      audioRef.current = audio;
      globalMusicState.audio = audio;
      globalMusicState.currentSong = song;
      window.__mb_current_audio = audio;

      if (dolbyEnabledRef.current) {
        attachDolbyChain(audio, true);
      }

      await audio.play();
      setIsPlaying(true);
      globalMusicState.isPlaying = true;
    } catch (err) {
      if (playRequestIdRef.current !== requestId) return;
      console.error("[music] Play error:", err);
      setIsAudioLoading(false);
    }
  }, [api]);

  useEffect(() => { playSongRef.current = playSong; }, [playSong]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current || globalMusicState.audio;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setIsPlaying(false);
      globalMusicState.isPlaying = false;
    } else {
      audio.play().catch(() => {});
      setIsPlaying(true);
      globalMusicState.isPlaying = true;
    }
  }, []);

  const playNext = useCallback(() => {
    const q = queueRef.current;
    const qi = queueIndexRef.current;
    if (q.length === 0 || qi < 0) return;
    playSong(q[(qi + 1) % q.length], q);
  }, [playSong]);

  const playPrevious = useCallback(() => {
    const q = queueRef.current;
    const qi = queueIndexRef.current;
    if (q.length === 0 || qi < 0) return;
    playSong(q[(qi - 1 + q.length) % q.length], q);
  }, [playSong]);

  const openArtistPage = useCallback(async (artist) => {
    setArtistView(artist);
    setArtistSongs([]);
    setArtistLoading(true);
    contentScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    try {
      const idFormats = [
        artist.id,
        artist.artist_seo,
        artist.nameLower ? `${artist.nameLower}-${artist.nameLower}` : null,
        artist.name ? artist.name.toLowerCase().replace(/\s+/g, "-") : null,
      ].filter(Boolean);

      for (const id of idFormats) {
        try {
          const data = await api.musicArtistSongs(id);
          const songs = data?.songs || [];
          if (songs.length > 0) {
            setArtistSongs(songs);
            setArtistView((prev) => (prev ? { ...prev, songs } : prev));
            setArtistLoading(false);
            return;
          }
        } catch {}
      }
      setArtistView((prev) => (prev ? { ...prev, songs: [] } : prev));
    } catch (e) {
      console.error("[music] Artist page error:", e);
    } finally {
      setArtistLoading(false);
    }
  }, [api]);

  const toggleDolby = useCallback(() => {
    const audio = audioRef.current || globalMusicState.audio;
    const next = !dolbyEnabledRef.current;
    dolbyEnabledRef.current = next;
    globalMusicState.dolbyEnabled = next;
    setDolbyEnabled(next);
    if (audio) attachDolbyChain(audio, next);
  }, []);

  const seek = useCallback((t) => {
    const audio = audioRef.current || globalMusicState.audio;
    if (audio) {
      audio.currentTime = t;
      setPosition(t);
      globalMusicState.position = t;
    }
  }, []);

  const handleVolumeChange = useCallback((v) => {
    setVolume(v);
    globalMusicState.volume = v;
    const audio = audioRef.current || globalMusicState.audio;
    if (audio) audio.volume = v;
  }, []);

  // ── Clean Borderless Track Row ───────────────────────────────────────────
  const renderSongRow = (song, idx, songList, extraAction = null, onRemoveCustom = null) => {
    const isCurrent = currentSong?.id === song.id;
    const fav = isSongFavorite(song.id);
    const durLabel = fmtDuration(song.duration);

    return (
      <div
        key={`${song.id}_${idx}`}
        className={`mp-track-row${isCurrent ? " is-active" : ""}`}
        onClick={() => playSong(song, songList)}
        onContextMenu={(e) => openSongContextMenu(e, song, onRemoveCustom)}
      >
        <div className="mp-track-idx">
          {isCurrent && isPlaying ? (
            <div className="mp-eq">
              <span /><span /><span />
            </div>
          ) : (
            idx + 1
          )}
        </div>

        <div className="mp-track-art">
          <img src={song.artwork} alt="" loading="lazy" decoding="async" />
          <div className="mp-track-art-play">
            {isCurrent && isPlaying ? <IconPause size={14} /> : <IconPlay size={14} />}
          </div>
        </div>

        <div className="mp-track-meta">
          <div className="mp-track-title" style={{ color: isCurrent ? "#ff4d57" : "#fff" }}>
            {song.title}
          </div>
          <div className="mp-track-artist">{song.artist}</div>
        </div>

        <div className="mp-track-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`mp-icon-btn${fav ? " is-fav" : ""}`}
            onClick={() => toggleFavorite(song)}
            title={fav ? "Remove from Favorites" : "Add to Favorites"}
          >
            <IconHeart size={15} filled={fav} />
          </button>
          {extraAction}
        </div>

        {durLabel && <div className="mp-track-dur">{durLabel}</div>}
      </div>
    );
  };

  // ── Borderless Circular Artist Card ──────────────────────────────────────
  const renderArtistCircle = (artist) => (
    <div
      key={artist.id}
      className="mp-artist-circle"
      onClick={() => openArtistPage(artist)}
    >
      <div className="mp-artist-avatar">
        {artist.image ? (
          <img
            src={artist.image}
            alt={artist.name}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const fb = artist.fallbackImage;
              if (fb && e.currentTarget.src !== fb) {
                e.currentTarget.src = fb;
              } else {
                e.currentTarget.style.display = "none";
              }
            }}
          />
        ) : (
          <IconMusicNote size={32} />
        )}
        <div className="mp-artist-play-badge">
          <IconPlay size={14} />
        </div>
      </div>
      <div className="mp-artist-name">{artist.name}</div>
      {artist.tag && <div className="mp-artist-tag">{artist.tag}</div>}
    </div>
  );

  // ── Borderless Album Art Card (New Releases) ─────────────────────────────
  const renderReleaseCard = (song, songList) => {
    const isCurrent = currentSong?.id === song.id;
    return (
      <div
        key={song.id}
        className="mp-release-card"
        onClick={() => playSong(song, songList)}
      >
        <div className="mp-release-art">
          <img src={song.artwork} alt={song.title} loading="lazy" decoding="async" />
          <div className={`mp-release-fab${isCurrent && isPlaying ? " is-visible" : ""}`}>
            {isCurrent && isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />}
          </div>
        </div>
        <div className="mp-release-title" style={{ color: isCurrent ? "#ff4d57" : "#fff" }}>
          {song.title}
        </div>
        <div className="mp-release-artist">{song.artist}</div>
      </div>
    );
  };

  // ── Categories-Style Horizontal Gradient Banner (Genres) ─────────────────
  const renderGenreBanner = (genre) => {
    const isActive = activeGenre === genre.id;
    return (
      <div
        key={genre.id}
        className={`mp-banner-card${isActive ? " is-selected" : ""}`}
        onClick={() => loadCategory(genre.id)}
        style={{
          background: `linear-gradient(100deg, ${genre.start} 0%, ${genre.end} 100%)`,
          boxShadow: isActive ? `0 10px 28px ${genre.start}66` : "0 6px 18px rgba(0, 0, 0, 0.32)",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -18,
            bottom: -24,
            width: 96,
            height: 96,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.08)",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 26,
            top: -22,
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.05)",
            pointerEvents: "none",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 15, position: "relative", zIndex: 1, minWidth: 0 }}>
          <GenreBannerIcon type={genre.icon} size={34} />
          <div style={{ minWidth: 0 }}>
            <div className="mp-banner-title">{genre.title}</div>
            <div className="mp-banner-desc">{genre.desc}</div>
          </div>
        </div>
      </div>
    );
  };

  // ── Categories-Style Horizontal Gradient Banner (Top Charts with blended cover art) ──
  const renderChartBanner = (chart) => {
    const isSelected = activeChart?.id === chart.id;
    const isLoadingThis = isSelected && chartLoading;
    const start = chart.accent || "#B91C1C";
    const end = chart.end || "#181822";

    return (
      <div
        key={chart.id}
        className={`mp-banner-card${isSelected ? " is-selected" : ""}`}
        onClick={() => loadChart(chart)}
        style={{
          background: `linear-gradient(95deg, ${start} 0%, ${end} 100%)`,
          boxShadow: isSelected ? `0 10px 28px ${start}66` : "0 6px 18px rgba(0, 0, 0, 0.35)",
        }}
      >
        {chart.coverUrl && (
          <>
            <img
              src={chart.coverUrl}
              alt=""
              loading="lazy"
              decoding="async"
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                height: "100%",
                width: "52%",
                objectFit: "cover",
                opacity: 0.48,
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(90deg, ${start} 0%, ${start}E6 46%, transparent 100%)`,
                pointerEvents: "none",
              }}
            />
          </>
        )}

        <div style={{ position: "relative", zIndex: 1, minWidth: 0, flex: 1 }}>
          <div className="mp-chart-tag">{chart.tag}</div>
          <div className="mp-banner-title">{chart.name}</div>
        </div>

        <div style={{ position: "relative", zIndex: 1, flexShrink: 0, marginLeft: 12 }}>
          {isLoadingThis ? (
            <div className="mp-spinner-sm" />
          ) : (
            <div className="mp-chart-play-pill">
              <IconPlay size={14} />
            </div>
          )}
        </div>
      </div>
    );
  };

  const activeBannerMeta = GENRE_BANNERS.find((g) => g.id === activeGenre);
  const progressPct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const targetSongForPlaylist = playlistMenuSong || currentSong;

  return (
    <div className="mp-root">
      {/* Single-line Header: Left Title | Center Tabs | Right Search (seamless background) */}
      <div className="mp-header">
        <div className="mp-header-left">
          <h1 className="mp-display-title">MUSIC</h1>
        </div>

        <div className="mp-header-center">
          <div className="mp-nav-pills">
            <button
              type="button"
              className={`mp-nav-pill${view === "home" ? " active" : ""}`}
              onClick={() => {
                setView("home");
                setArtistView(null);
                setActiveGenre(null);
              }}
            >
              Discover
            </button>
            <button
              type="button"
              className={`mp-nav-pill${view === "favorites" ? " active" : ""}`}
              onClick={() => setView("favorites")}
            >
              Favorites
              {favorites.length > 0 && <span className="mp-pill-count">{favorites.length}</span>}
            </button>
            <button
              type="button"
              className={`mp-nav-pill${view === "playlists" || view === "playlistDetail" ? " active" : ""}`}
              onClick={() => setView("playlists")}
            >
              Playlists
              {playlists.length > 0 && <span className="mp-pill-count">{playlists.length}</span>}
            </button>
          </div>
        </div>

        <div className="mp-header-right">
          {view === "home" && (
            <div className="mp-search-box">
              <IconSearch size={15} />
              <input
                type="text"
                placeholder="Search songs, artists..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="mp-search-clear"
                  onClick={() => handleSearch("")}
                  title="Clear search"
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Scroll Area */}
      <div
        ref={contentScrollRef}
        className="mp-scroll-body"
        style={{ paddingBottom: currentSong ? 116 : 36 }}
      >
        {/* ─── HOME / DISCOVER VIEW ─────────────────────────────────────── */}
        {view === "home" && (
          <>
            {/* Artist Detail View */}
            {artistView && (
              <div className="mp-section fade-in">
                <button
                  type="button"
                  className="mp-back-btn"
                  onClick={() => { setArtistView(null); setArtistSongs([]); }}
                >
                  <IconBack size={15} />
                  <span>Back to Discover</span>
                </button>

                <div className="mp-artist-hero">
                  <div className="mp-artist-hero-avatar">
                    {artistView.image ? (
                      <img src={artistView.image} alt={artistView.name} />
                    ) : (
                      <IconMusicNote size={40} />
                    )}
                  </div>
                  <div>
                    <div className="mp-eyebrow">{artistView.tag || "Artist"}</div>
                    <h2 className="mp-hero-name">{artistView.name}</h2>
                    <div className="mp-hero-sub">
                      {artistLoading
                        ? "Loading tracks..."
                        : `${artistSongs.length} track${artistSongs.length !== 1 ? "s" : ""}`}
                    </div>
                    {artistSongs.length > 0 && (
                      <button
                        type="button"
                        className="mp-play-all-btn"
                        onClick={() => playSong(artistSongs[0], artistSongs)}
                      >
                        <IconPlay size={15} />
                        <span>Play All</span>
                      </button>
                    )}
                  </div>
                </div>

                {artistLoading ? (
                  <div className="mp-center-loader"><div className="mp-spinner" /></div>
                ) : artistSongs.length === 0 ? (
                  <div className="mp-empty">No tracks found for this artist.</div>
                ) : (
                  <div className="mp-track-list">
                    {artistSongs.map((song, idx) => renderSongRow(song, idx, artistSongs))}
                  </div>
                )}
              </div>
            )}

            {/* Loading state */}
            {!artistView && isLoading && (
              <div className="mp-center-loader"><div className="mp-spinner" /></div>
            )}

            {/* Search Results */}
            {!artistView && !isLoading && searchQuery && (
              <div className="fade-in">
                {isSearching && searchResults.length === 0 && searchArtists.length === 0 ? (
                  <div className="mp-center-loader"><div className="mp-spinner" /></div>
                ) : searchResults.length === 0 && searchArtists.length === 0 ? (
                  <div className="mp-empty">No results found for "{searchQuery}".</div>
                ) : (
                  <>
                    {searchArtists.length > 0 && (
                      <div className="mp-section">
                        <h3 className="mp-section-title" style={{ marginBottom: 14 }}>Artists</h3>
                        <ScrollRow>{searchArtists.map(renderArtistCircle)}</ScrollRow>
                      </div>
                    )}
                    {searchResults.length > 0 && (
                      <div className="mp-section">
                        <h3 className="mp-section-title" style={{ marginBottom: 14 }}>Songs</h3>
                        <div className="mp-track-list">
                          {searchResults.map((song, idx) => renderSongRow(song, idx, searchResults))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Selected Genre Collection View (works for ALL genres including Trending) */}
            {!artistView && !isLoading && !searchQuery && activeGenre && (
              <div className="fade-in">
                <div className="mp-genre-toolbar">
                  <button
                    type="button"
                    className="mp-back-btn"
                    onClick={() => setActiveGenre(null)}
                  >
                    <IconBack size={15} />
                    <span>All Genres</span>
                  </button>

                  <div className="mp-quick-chips">
                    {GENRE_BANNERS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={`mp-quick-chip${activeGenre === g.id ? " active" : ""}`}
                        onClick={() => loadCategory(g.id)}
                      >
                        {g.title}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="mp-genre-hero"
                  style={{
                    background: `linear-gradient(100deg, ${activeBannerMeta?.start || "#B91C1C"} 0%, ${activeBannerMeta?.end || "#181822"} 100%)`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                    <GenreBannerIcon type={activeBannerMeta?.icon || "flame"} size={44} />
                    <div>
                      <div className="mp-eyebrow">GENRE COLLECTION</div>
                      <h2 className="mp-hero-name" style={{ margin: "2px 0 4px" }}>{activeGenre}</h2>
                      <div className="mp-hero-sub">
                        {genreLoading ? "Loading collection..." : `${genreSongs.length} tracks`}
                      </div>
                    </div>
                  </div>

                  {genreSongs.length > 0 && (
                    <button
                      type="button"
                      className="mp-play-all-btn"
                      onClick={() => playSong(genreSongs[0], genreSongs)}
                    >
                      <IconPlay size={15} />
                      <span>Play All</span>
                    </button>
                  )}
                </div>

                {genreLoading ? (
                  <div className="mp-center-loader"><div className="mp-spinner" /></div>
                ) : genreSongs.length === 0 ? (
                  <div className="mp-empty">No songs found in {activeGenre}.</div>
                ) : (
                  <div className="mp-track-list">
                    {genreSongs.map((song, idx) => renderSongRow(song, idx, genreSongs))}
                  </div>
                )}
              </div>
            )}

            {/* Main Discover Feed */}
            {!artistView && !isLoading && !searchQuery && !activeGenre && (
              <div className="fade-in">
                {/* 1. Top Artists — Borderless Circular Cards + Hover < > */}
                <div className="mp-section">
                  <div className="mp-section-head">
                    <h3 className="mp-section-title">Top Artists</h3>
                    <span className="mp-section-sub">Worldwide, Bollywood & Bangladesh</span>
                  </div>
                  <ScrollRow>{TOP_ARTISTS.map(renderArtistCircle)}</ScrollRow>
                </div>

                {/* 2. Browse Genres — Categories-Style Horizontal Gradient Banners */}
                <div className="mp-section">
                  <div className="mp-section-head">
                    <h3 className="mp-section-title">Browse Genres</h3>
                    <span className="mp-section-sub">Select a mood or language</span>
                  </div>
                  <div className="mp-banner-grid">
                    {GENRE_BANNERS.map(renderGenreBanner)}
                  </div>
                </div>

                {/* 3. New Releases — Worldwide + Regional Latest Music + Hover < > */}
                {newReleases.length > 0 && (
                  <div className="mp-section">
                    <div className="mp-section-head">
                      <h3 className="mp-section-title">New Releases</h3>
                      <span className="mp-section-sub">Latest hits worldwide</span>
                    </div>
                    <ScrollRow>
                      {newReleases.map((song) => renderReleaseCard(song, newReleases))}
                    </ScrollRow>
                  </div>
                )}

                {/* 4. Top Charts — All Verified Gaana Top 50 Charts */}
                {charts.length > 0 && (
                  <div className="mp-section">
                    <div className="mp-section-head">
                      <h3 className="mp-section-title">Top Charts</h3>
                      <span className="mp-section-sub">Gaana official charts</span>
                    </div>
                    <div className="mp-banner-grid">
                      {charts.map(renderChartBanner)}
                    </div>
                  </div>
                )}

                {/* 5. Active Chart Songs OR Trending Tracks */}
                <div ref={chartSectionRef} className="mp-section">
                  {activeChart ? (
                    <>
                      <div className="mp-section-head">
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <h3 className="mp-section-title">{activeChart.name}</h3>
                          {chartLoading && <div className="mp-spinner-sm" />}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {chartSongs.length > 0 && (
                            <button
                              type="button"
                              className="mp-play-all-btn compact"
                              onClick={() => playSong(chartSongs[0], chartSongs)}
                            >
                              <IconPlay size={13} />
                              <span>Play All</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="mp-back-btn compact"
                            onClick={() => { setActiveChart(null); setChartSongs([]); }}
                          >
                            <IconClose size={13} />
                            <span>Close</span>
                          </button>
                        </div>
                      </div>

                      {chartLoading ? (
                        <div className="mp-center-loader"><div className="mp-spinner" /></div>
                      ) : chartSongs.length === 0 ? (
                        <div className="mp-empty">No songs found for this chart.</div>
                      ) : (
                        <div className="mp-track-list">
                          {chartSongs.map((song, idx) => renderSongRow(song, idx, chartSongs))}
                        </div>
                      )}
                    </>
                  ) : trendingSongs.length > 0 ? (
                    <>
                      <div className="mp-section-head">
                        <h3 className="mp-section-title">Trending Tracks</h3>
                        <button
                          type="button"
                          className="mp-play-all-btn compact"
                          onClick={() => playSong(trendingSongs[0], trendingSongs)}
                        >
                          <IconPlay size={13} />
                          <span>Play All</span>
                        </button>
                      </div>
                      <div className="mp-track-list">
                        {trendingSongs.map((song, idx) => renderSongRow(song, idx, trendingSongs))}
                      </div>
                    </>
                  ) : (
                    <div className="mp-empty">Select a chart or genre above to start listening.</div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ─── FAVORITES VIEW ───────────────────────────────────────────── */}
        {view === "favorites" && (
          <div className="fade-in">
            <div className="mp-section-head" style={{ marginBottom: 20 }}>
              <div>
                <h2 className="mp-hero-name" style={{ fontSize: 26 }}>Favorites</h2>
                <div className="mp-hero-sub">{favorites.length} saved track{favorites.length !== 1 ? "s" : ""}</div>
              </div>
              {favorites.length > 0 && (
                <button
                  type="button"
                  className="mp-play-all-btn"
                  onClick={() => playSong(favorites[0], favorites)}
                >
                  <IconPlay size={15} />
                  <span>Play All</span>
                </button>
              )}
            </div>

            {favorites.length === 0 ? (
              <div className="mp-empty">No favorite songs yet. Click the heart icon on any track to save it here.</div>
            ) : (
              <div className="mp-track-list">
                {favorites.map((song, idx) =>
                  renderSongRow(
                    song,
                    idx,
                    favorites,
                    <button
                      type="button"
                      className="mp-icon-btn mp-delete-icon-btn"
                      title="Remove from Favorites"
                      onClick={() => toggleFavorite(song)}
                    >
                      <IconTrash size={14} />
                    </button>,
                    () => toggleFavorite(song)
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* ─── PLAYLISTS VIEW ───────────────────────────────────────────── */}
        {view === "playlists" && (
          <div className="fade-in">
            <div className="mp-section-head" style={{ marginBottom: 24 }}>
              <div>
                <h2 className="mp-hero-name" style={{ fontSize: 26 }}>Your Playlists</h2>
                <div className="mp-hero-sub">{playlists.length} playlist{playlists.length !== 1 ? "s" : ""}</div>
              </div>
              <button
                type="button"
                className="mp-play-all-btn"
                onClick={() => setShowCreatePlaylist(true)}
              >
                <IconPlus size={15} />
                <span>New Playlist</span>
              </button>
            </div>

            {playlists.length === 0 ? (
              <div className="mp-empty">No playlists yet. Create one to organize your favorite tracks.</div>
            ) : (
              <div className="mp-playlist-grid">
                {playlists.map((playlist) => (
                  <div
                    key={playlist.id}
                    className="mp-release-card mp-playlist-card"
                    style={{ minWidth: 0, maxWidth: "none" }}
                    onClick={() => {
                      setActivePlaylist(playlist);
                      setView("playlistDetail");
                    }}
                    onContextMenu={(e) => openPlaylistContextMenu(e, playlist)}
                  >
                    <div className="mp-release-art mp-playlist-cover">
                      {playlist.songs.length > 0 ? (
                        <img src={playlist.songs[0].artwork} alt={playlist.name} />
                      ) : (
                        <IconMusicNote size={40} />
                      )}
                      <button
                        type="button"
                        className="mp-playlist-del-fab"
                        title={`Delete "${playlist.name}"`}
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePlaylist(playlist.id);
                          if (activePlaylist?.id === playlist.id) setActivePlaylist(null);
                        }}
                      >
                        <IconTrash size={14} />
                      </button>
                      <div className="mp-release-fab">
                        <IconPlay size={16} />
                      </div>
                    </div>
                    <div className="mp-release-title">{playlist.name}</div>
                    <div className="mp-release-artist">
                      {playlist.songs.length} track{playlist.songs.length !== 1 ? "s" : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── PLAYLIST DETAIL VIEW ─────────────────────────────────────── */}
        {view === "playlistDetail" && activePlaylist && (
          <div className="fade-in">
            <div className="mp-section-head" style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <button
                  type="button"
                  className="mp-back-btn"
                  onClick={() => { setView("playlists"); setSearchQuery(""); setSearchResults([]); }}
                >
                  <IconBack size={15} />
                  <span>Playlists</span>
                </button>
                <h2 className="mp-hero-name" style={{ fontSize: 24, margin: 0 }}>{activePlaylist.name}</h2>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {activePlaylist.songs.length > 0 && (
                  <button
                    type="button"
                    className="mp-play-all-btn compact"
                    onClick={() => playSong(activePlaylist.songs[0], activePlaylist.songs)}
                  >
                    <IconPlay size={13} />
                    <span>Play All</span>
                  </button>
                )}
                <button
                  type="button"
                  className="mp-danger-btn"
                  onClick={() => {
                    if (window.confirm(`Delete playlist "${activePlaylist.name}"?`)) {
                      deletePlaylist(activePlaylist.id);
                      setView("playlists");
                    }
                  }}
                >
                  <IconTrash size={14} />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            <div className="mp-search-box" style={{ maxWidth: 460, marginBottom: 24 }}>
              <IconSearch size={15} />
              <input
                type="text"
                placeholder="Search songs to add to this playlist..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="mp-search-clear"
                  onClick={() => { setSearchQuery(""); setSearchResults([]); }}
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>

            {searchQuery && searchResults.length > 0 && (
              <div className="mp-section">
                <h3 className="mp-section-title" style={{ fontSize: 15, marginBottom: 10 }}>
                  Add to "{activePlaylist.name}"
                </h3>
                <div className="mp-track-list">
                  {searchResults.slice(0, 6).map((song) => {
                    const exists = activePlaylist.songs.some((s) => s.id === song.id);
                    return (
                      <div
                        key={song.id}
                        className="mp-track-row"
                        style={{ opacity: exists ? 0.5 : 1 }}
                        onClick={() => {
                          if (exists) return;
                          addToPlaylist(activePlaylist.id, song);
                          setActivePlaylist((prev) => ({ ...prev, songs: [...prev.songs, song] }));
                        }}
                      >
                        <div className="mp-track-art">
                          <img src={song.artwork} alt="" />
                        </div>
                        <div className="mp-track-meta">
                          <div className="mp-track-title">{song.title}</div>
                          <div className="mp-track-artist">{song.artist}</div>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: exists ? "rgba(255,255,255,0.45)" : PRIMARY }}>
                          {exists ? "Added" : "+ Add"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activePlaylist.songs.length === 0 ? (
              <div className="mp-empty">This playlist is empty. Use the search bar above to add tracks.</div>
            ) : (
              <div className="mp-track-list">
                {activePlaylist.songs.map((song, idx) =>
                  renderSongRow(
                    song,
                    idx,
                    activePlaylist.songs,
                    <button
                      type="button"
                      className="mp-icon-btn mp-delete-icon-btn"
                      title="Remove from playlist"
                      onClick={() => {
                        removeSongFromPlaylist(activePlaylist.id, song.id);
                        setActivePlaylist((prev) => ({
                          ...prev,
                          songs: prev.songs.filter((s) => s.id !== song.id),
                        }));
                      }}
                    >
                      <IconTrash size={14} />
                    </button>,
                    () => {
                      removeSongFromPlaylist(activePlaylist.id, song.id);
                      setActivePlaylist((prev) => ({
                        ...prev,
                        songs: prev.songs.filter((s) => s.id !== song.id),
                      }));
                    }
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Playlist Modal */}
      {showCreatePlaylist && (
        <div className="mp-modal-backdrop" onClick={() => setShowCreatePlaylist(false)}>
          <div className="mp-modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 14px", fontSize: 18, fontWeight: 700 }}>Create Playlist</h3>
            <input
              type="text"
              placeholder="Playlist name..."
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newPlaylistName.trim()) {
                  createPlaylist(newPlaylistName);
                  setNewPlaylistName("");
                  setShowCreatePlaylist(false);
                }
              }}
              autoFocus
              className="mp-modal-input"
            />
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="mp-back-btn"
                onClick={() => { setShowCreatePlaylist(false); setNewPlaylistName(""); }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="mp-play-all-btn compact"
                disabled={!newPlaylistName.trim()}
                style={{ opacity: newPlaylistName.trim() ? 1 : 0.45 }}
                onClick={() => {
                  if (!newPlaylistName.trim()) return;
                  createPlaylist(newPlaylistName);
                  setNewPlaylistName("");
                  setShowCreatePlaylist(false);
                }}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Frosted-Glass Mini Player */}
      {currentSong && (
        <div
          className="mp-player-bar"
          style={{ left: `calc(${sidebarWidth}px + 12px)` }}
        >
          <div className="mp-player-left">
            <img src={currentSong.artwork} alt="" className="mp-player-art" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="mp-track-title">{currentSong.title}</div>
              <div className="mp-track-artist">{currentSong.artist}</div>
            </div>
            <button
              type="button"
              className={`mp-icon-btn${isSongFavorite(currentSong.id) ? " is-fav" : ""}`}
              onClick={() => toggleFavorite(currentSong)}
              title={isSongFavorite(currentSong.id) ? "Remove from Favorites" : "Add to Favorites"}
            >
              <IconHeart size={16} filled={isSongFavorite(currentSong.id)} />
            </button>
          </div>

          <div className="mp-player-center">
            <div className="mp-player-controls">
              <button
                type="button"
                className={`mp-ctrl-chip${isAutoplay ? " active" : ""}`}
                onClick={() => setIsAutoplay((p) => !p)}
                title={isAutoplay ? "Autoplay ON" : "Autoplay OFF"}
              >
                AUTO
              </button>

              <button type="button" className="mp-ctrl-btn" onClick={playPrevious} title="Previous">
                <IconPrev size={16} />
              </button>

              {isAudioLoading ? (
                <div className="mp-play-circle">
                  <div className="mp-spinner-sm" />
                </div>
              ) : (
                <button
                  type="button"
                  className="mp-play-circle"
                  onClick={togglePlayPause}
                  title={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <IconPause size={18} /> : <IconPlay size={18} />}
                </button>
              )}

              <button type="button" className="mp-ctrl-btn" onClick={playNext} title="Next">
                <IconNext size={16} />
              </button>

              <button
                type="button"
                className={`mp-ctrl-btn${repeatMode === "single" ? " is-accent" : ""}`}
                onClick={() => setRepeatMode((p) => (p === "all" ? "single" : "all"))}
                title={repeatMode === "single" ? "Repeat One" : "Repeat All"}
              >
                <IconRepeat size={15} single={repeatMode === "single"} />
              </button>
            </div>

            <div className="mp-progress-row">
              <span>{fmtTime(position)}</span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                value={position}
                onChange={(e) => seek(parseFloat(e.target.value))}
                style={{
                  background: `linear-gradient(to right, ${PRIMARY} 0%, ${PRIMARY} ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%, rgba(255,255,255,0.16) 100%)`,
                }}
              />
              <span>{fmtTime(duration)}</span>
            </div>
          </div>

          <div className="mp-player-right">
            <button
              type="button"
              className="mp-ctrl-btn"
              onClick={() => {
                setPlaylistMenuSong(currentSong);
                setShowPlaylistMenu((p) => !p);
              }}
              title="Add to playlist"
            >
              <IconListPlus size={17} />
            </button>

            <button
              type="button"
              className={`mp-dolby-pill${dolbyEnabled ? " active" : ""}`}
              onClick={toggleDolby}
              title={dolbyEnabled ? "Dolby Music: ON" : "Dolby Music: OFF"}
            >
              DOLBY
            </button>

            <div className="mp-vol-wrap">
              <button
                type="button"
                className="mp-ctrl-btn"
                onClick={() => handleVolumeChange(volume > 0 ? 0 : 0.8)}
                title={volume === 0 ? "Unmute" : "Mute"}
              >
                <IconVolume size={15} muted={volume === 0} />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                style={{
                  width: 78,
                  background: `linear-gradient(to right, #fff 0%, #fff ${volume * 100}%, rgba(255,255,255,0.18) ${volume * 100}%, rgba(255,255,255,0.18) 100%)`,
                }}
              />
            </div>
          </div>

          {showPlaylistMenu && targetSongForPlaylist && (
            <div className="mp-playlist-popover">
              <div className="mp-popover-title">Add to Playlist</div>
              {playlists.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "rgba(255,255,255,0.5)", padding: "6px 4px 10px" }}>
                  No playlists yet
                </div>
              ) : (
                <div style={{ marginBottom: 8, maxHeight: 200, overflowY: "auto" }}>
                  {playlists.map((pl) => {
                    const exists = pl.songs.some((s) => s.id === targetSongForPlaylist.id);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        disabled={exists}
                        className="mp-popover-item"
                        onClick={() => {
                          if (!exists) addToPlaylist(pl.id, targetSongForPlaylist);
                          setShowPlaylistMenu(false);
                        }}
                      >
                        <span>{pl.name}</span>
                        {exists && <span style={{ fontSize: 11, opacity: 0.55 }}>Added</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                className="mp-play-all-btn compact"
                style={{ width: "100%", justifyContent: "center" }}
                onClick={() => {
                  setShowPlaylistMenu(false);
                  setShowCreatePlaylist(true);
                }}
              >
                <IconPlus size={13} />
                <span>Create New Playlist</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Right-Click Context Menu (matches Live TV Favorites style) */}
      {contextMenu && (
        <div
          className="mp-context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === "song" && (
            <>
              <button
                type="button"
                className="mp-context-item"
                onClick={() => {
                  toggleFavorite(contextMenu.song);
                  setContextMenu(null);
                }}
              >
                <IconHeart size={14} filled={isSongFavorite(contextMenu.song?.id)} />
                <span>
                  {isSongFavorite(contextMenu.song?.id) ? "Remove from Favorites" : "Add to Favorites"}
                </span>
              </button>
              {contextMenu.onRemoveCustom && (
                <button
                  type="button"
                  className="mp-context-item is-danger"
                  onClick={() => {
                    contextMenu.onRemoveCustom();
                    setContextMenu(null);
                  }}
                >
                  <IconTrash size={14} />
                  <span>Remove from Playlist</span>
                </button>
              )}
            </>
          )}
          {contextMenu.type === "playlist" && (
            <button
              type="button"
              className="mp-context-item is-danger"
              onClick={() => {
                deletePlaylist(contextMenu.playlist.id);
                if (activePlaylist?.id === contextMenu.playlist.id) {
                  setActivePlaylist(null);
                  setView("playlists");
                }
                setContextMenu(null);
              }}
            >
              <IconTrash size={14} />
              <span>Delete Playlist</span>
            </button>
          )}
        </div>
      )}

      <style>{`
        .mp-root {
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          background: transparent;
          color: #fff;
          overflow: hidden;
        }
        .mp-header {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          gap: 16px;
          padding: 20px 36px 14px;
          flex-shrink: 0;
          background: transparent;
          border: none;
        }
        .mp-header-left {
          display: flex;
          align-items: center;
        }
        .mp-header-center {
          display: flex;
          justify-content: center;
        }
        .mp-header-right {
          display: flex;
          justify-content: flex-end;
        }
        .mp-display-title {
          margin: 0;
          font-family: "Bebas Neue", "DM Sans", sans-serif;
          font-size: 32px;
          letter-spacing: 1.5px;
          line-height: 1;
          color: #fff;
        }
        .mp-nav-pills {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: rgba(255, 255, 255, 0.05);
          padding: 4px;
          border-radius: 999px;
        }
        .mp-nav-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 18px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: rgba(255, 255, 255, 0.68);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.18s ease, color 0.18s ease;
        }
        .mp-nav-pill:hover {
          color: #fff;
        }
        .mp-nav-pill.active {
          background: ${PRIMARY};
          color: #fff;
        }
        .mp-pill-count {
          background: rgba(255, 255, 255, 0.22);
          padding: 1px 7px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
        }
        .mp-search-box {
          display: flex;
          align-items: center;
          gap: 10px;
          background: rgba(255, 255, 255, 0.06);
          padding: 8px 16px;
          border-radius: 999px;
          width: 260px;
          max-width: 100%;
          color: rgba(255, 255, 255, 0.55);
          transition: background 0.18s ease;
        }
        .mp-search-box:focus-within {
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
        }
        .mp-search-box input {
          background: none;
          border: none;
          outline: none;
          color: #fff;
          font-size: 13.5px;
          flex: 1;
          min-width: 0;
        }
        .mp-search-box input::placeholder {
          color: rgba(255, 255, 255, 0.42);
        }
        .mp-search-clear {
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.55);
          cursor: pointer;
          padding: 2px;
          display: flex;
        }
        .mp-search-clear:hover { color: #fff; }

        .mp-scroll-body {
          flex: 1;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 8px 36px 36px;
        }
        .mp-section {
          margin-bottom: 32px;
        }
        .mp-section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }
        .mp-section-title {
          margin: 0;
          font-size: 19px;
          font-weight: 800;
          letter-spacing: -0.2px;
          color: #fff;
        }
        .mp-section-sub {
          font-size: 12.5px;
          color: rgba(255, 255, 255, 0.45);
        }

        /* Scrollable Row: hidden scrollbar + clean < > hover arrows (no circle) */
        .mp-scroll-row-wrap {
          position: relative;
        }
        .mp-horizontal-row {
          display: flex;
          gap: 20px;
          overflow-x: auto;
          padding: 4px 2px 8px;
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .mp-horizontal-row::-webkit-scrollbar {
          display: none;
        }
        .mp-row-arrow {
          position: absolute;
          top: 0;
          bottom: 8px;
          width: 44px;
          border: none;
          color: rgba(255, 255, 255, 0.92);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.18s ease, color 0.16s ease, transform 0.16s ease;
          z-index: 6;
          padding: 0;
        }
        .mp-row-arrow.left {
          left: 0;
          background: linear-gradient(90deg, rgba(17, 13, 34, 0.92) 0%, rgba(17, 13, 34, 0.55) 55%, transparent 100%);
        }
        .mp-row-arrow.right {
          right: 0;
          background: linear-gradient(270deg, rgba(17, 13, 34, 0.92) 0%, rgba(17, 13, 34, 0.55) 55%, transparent 100%);
        }
        .mp-scroll-row-wrap:hover .mp-row-arrow {
          opacity: 1;
        }
        .mp-row-arrow:hover {
          color: #fff;
          transform: scale(1.12);
        }

        /* Borderless Circular Artist Cards */
        .mp-artist-circle {
          width: 124px;
          flex-shrink: 0;
          text-align: center;
          cursor: pointer;
          transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .mp-artist-circle:hover {
          transform: translateY(-4px);
        }
        .mp-artist-avatar {
          position: relative;
          width: 112px;
          height: 112px;
          border-radius: 50%;
          overflow: hidden;
          margin: 0 auto 10px;
          background: linear-gradient(135deg, rgba(229, 9, 20, 0.28), rgba(255, 255, 255, 0.06));
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
          transition: box-shadow 0.2s ease;
        }
        .mp-artist-circle:hover .mp-artist-avatar {
          box-shadow: 0 14px 32px rgba(229, 9, 20, 0.28);
        }
        .mp-artist-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.25s ease;
        }
        .mp-artist-circle:hover .mp-artist-avatar img {
          transform: scale(1.06);
        }
        .mp-artist-play-badge {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.36);
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.2s ease;
          color: #fff;
        }
        .mp-artist-circle:hover .mp-artist-play-badge {
          opacity: 1;
        }
        .mp-artist-name {
          font-size: 13.5px;
          font-weight: 700;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-artist-tag {
          font-size: 11.5px;
          color: rgba(255, 255, 255, 0.48);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Categories-Style Horizontal Gradient Banners */
        .mp-banner-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
          gap: 14px;
          contain: layout style;
        }
        .mp-banner-card {
          position: relative;
          height: 92px;
          border-radius: 16px;
          border: none;
          padding: 0 22px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          overflow: hidden;
          cursor: pointer;
          transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.18s ease;
          contain: layout style paint;
        }
        .mp-banner-card:hover {
          transform: translateY(-3px) scale(1.015);
        }
        .mp-banner-title {
          font-size: 18px;
          font-weight: 800;
          color: #fff;
          letter-spacing: -0.25px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-banner-desc {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.78);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-chart-tag {
          font-size: 10.5px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          color: rgba(255, 255, 255, 0.82);
          margin-bottom: 3px;
        }
        .mp-chart-play-pill {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.34);
          backdrop-filter: blur(8px);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.18s ease, background 0.18s ease;
        }
        .mp-banner-card:hover .mp-chart-play-pill {
          background: ${PRIMARY};
          transform: scale(1.08);
        }

        /* Borderless Album Art Cards (New Releases & Playlists) */
        .mp-release-card {
          min-width: 164px;
          max-width: 164px;
          flex-shrink: 0;
          cursor: pointer;
          transition: transform 0.2s ease;
        }
        .mp-release-card:hover {
          transform: translateY(-4px);
        }
        .mp-release-art {
          position: relative;
          width: 100%;
          aspect-ratio: 1;
          border-radius: 14px;
          overflow: hidden;
          margin-bottom: 9px;
          background: rgba(255, 255, 255, 0.06);
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.4);
        }
        .mp-playlist-cover {
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, rgba(229, 9, 20, 0.32), rgba(255, 255, 255, 0.06));
          color: rgba(255, 255, 255, 0.7);
        }
        .mp-release-art img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .mp-release-fab {
          position: absolute;
          right: 10px;
          bottom: 10px;
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: ${PRIMARY};
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
          opacity: 0;
          transform: translateY(6px);
          transition: opacity 0.2s ease, transform 0.2s ease;
        }
        .mp-release-card:hover .mp-release-fab,
        .mp-release-fab.is-visible {
          opacity: 1;
          transform: translateY(0);
        }
        .mp-release-title {
          font-size: 13.5px;
          font-weight: 700;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-release-artist {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Clean Borderless Track Rows */
        .mp-track-list {
          display: flex;
          flex-direction: column;
          gap: 3px;
          contain: layout style;
        }
        .mp-track-row {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 9px 14px;
          border-radius: 10px;
          cursor: pointer;
          transition: background 0.16s ease;
          content-visibility: auto;
          contain-intrinsic-size: 64px;
        }
        .mp-track-row:hover {
          background: rgba(255, 255, 255, 0.06);
        }
        .mp-track-row.is-active {
          background: rgba(229, 9, 20, 0.14);
        }
        .mp-track-idx {
          width: 26px;
          text-align: center;
          font-size: 13px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.4);
          flex-shrink: 0;
        }
        .mp-track-art {
          position: relative;
          width: 46px;
          height: 46px;
          border-radius: 8px;
          overflow: hidden;
          flex-shrink: 0;
          background: rgba(255, 255, 255, 0.06);
        }
        .mp-track-art img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .mp-track-art-play {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          opacity: 0;
          transition: opacity 0.16s ease;
        }
        .mp-track-row:hover .mp-track-art-play,
        .mp-track-row.is-active .mp-track-art-play {
          opacity: 1;
        }
        .mp-track-meta {
          flex: 1;
          min-width: 0;
        }
        .mp-track-title {
          font-size: 14px;
          font-weight: 600;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-track-artist {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.5);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-track-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .mp-track-dur {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.42);
          min-width: 40px;
          text-align: right;
          font-variant-numeric: tabular-nums;
        }
        .mp-icon-btn {
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.45);
          cursor: pointer;
          padding: 6px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: color 0.16s ease, background 0.16s ease;
        }
        .mp-icon-btn:hover {
          color: #fff;
          background: rgba(255, 255, 255, 0.08);
        }
        .mp-icon-btn.is-fav {
          color: ${PRIMARY};
        }

        /* Animated Equalizer */
        .mp-eq {
          display: inline-flex;
          align-items: flex-end;
          gap: 2px;
          height: 14px;
        }
        .mp-eq span {
          width: 3px;
          background: ${PRIMARY};
          border-radius: 2px;
          animation: mpEqBounce 0.75s ease-in-out infinite alternate;
        }
        .mp-eq span:nth-child(1) { height: 6px; animation-delay: 0s; }
        .mp-eq span:nth-child(2) { height: 13px; animation-delay: 0.2s; }
        .mp-eq span:nth-child(3) { height: 9px; animation-delay: 0.4s; }
        @keyframes mpEqBounce {
          from { height: 4px; }
          to { height: 14px; }
        }

        /* Hero & Sub-views */
        .mp-artist-hero {
          display: flex;
          align-items: center;
          gap: 24px;
          margin: 18px 0 28px;
        }
        .mp-artist-hero-avatar {
          width: 124px;
          height: 124px;
          border-radius: 50%;
          overflow: hidden;
          flex-shrink: 0;
          background: linear-gradient(135deg, rgba(229, 9, 20, 0.35), rgba(255, 255, 255, 0.08));
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
        }
        .mp-artist-hero-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .mp-eyebrow {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.72);
        }
        .mp-hero-name {
          font-size: 30px;
          font-weight: 900;
          margin: 4px 0;
          color: #fff;
        }
        .mp-hero-sub {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.6);
        }
        .mp-genre-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          margin-bottom: 18px;
        }
        .mp-quick-chips {
          display: flex;
          gap: 8px;
          overflow-x: auto;
          scrollbar-width: none;
          padding-bottom: 2px;
        }
        .mp-quick-chips::-webkit-scrollbar { display: none; }
        .mp-quick-chip {
          padding: 6px 14px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.07);
          color: rgba(255, 255, 255, 0.75);
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.16s ease, color 0.16s ease;
        }
        .mp-quick-chip:hover {
          background: rgba(255, 255, 255, 0.13);
          color: #fff;
        }
        .mp-quick-chip.active {
          background: ${PRIMARY};
          color: #fff;
        }
        .mp-genre-hero {
          border-radius: 18px;
          padding: 24px 28px;
          margin-bottom: 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
        }

        /* Buttons */
        .mp-play-all-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 12px;
          padding: 10px 22px;
          border-radius: 999px;
          border: none;
          background: ${PRIMARY};
          color: #fff;
          font-size: 13.5px;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.16s ease, filter 0.16s ease;
        }
        .mp-play-all-btn.compact {
          margin-top: 0;
          padding: 7px 16px;
          font-size: 12.5px;
        }
        .mp-play-all-btn:hover {
          transform: scale(1.03);
          filter: brightness(1.08);
        }
        .mp-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 15px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.08);
          color: #fff;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.16s ease;
        }
        .mp-back-btn.compact {
          padding: 7px 13px;
          font-size: 12.5px;
        }
        .mp-back-btn:hover {
          background: rgba(255, 255, 255, 0.14);
        }
        .mp-danger-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 14px;
          border-radius: 999px;
          border: none;
          background: rgba(239, 68, 68, 0.16);
          color: #f87171;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.16s ease;
        }
        .mp-danger-btn:hover {
          background: rgba(239, 68, 68, 0.26);
        }

        .mp-playlist-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
          gap: 20px;
        }
        .mp-empty {
          text-align: center;
          padding: 56px 20px;
          color: rgba(255, 255, 255, 0.45);
          font-size: 14px;
        }
        .mp-center-loader {
          display: flex;
          justify-content: center;
          padding: 48px 0;
        }
        .mp-spinner {
          width: 34px;
          height: 34px;
          border: 3px solid rgba(255, 255, 255, 0.12);
          border-top-color: ${PRIMARY};
          border-radius: 50%;
          animation: mpSpin 0.8s linear infinite;
        }
        .mp-spinner-sm {
          width: 18px;
          height: 18px;
          border: 2px solid rgba(255, 255, 255, 0.2);
          border-top-color: #fff;
          border-radius: 50%;
          animation: mpSpin 0.8s linear infinite;
        }
        @keyframes mpSpin { to { transform: rotate(360deg); } }

        /* Modal */
        .mp-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.72);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }
        .mp-modal {
          background: #171822;
          border-radius: 16px;
          padding: 24px;
          width: 400px;
          max-width: 90vw;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
        }
        .mp-modal-input {
          width: 100%;
          padding: 12px 16px;
          background: rgba(255, 255, 255, 0.06);
          border: none;
          border-radius: 10px;
          color: #fff;
          font-size: 14px;
          outline: none;
          margin-bottom: 18px;
          box-sizing: border-box;
        }
        .mp-modal-input:focus {
          background: rgba(255, 255, 255, 0.1);
        }

        /* Floating Frosted-Glass Mini Player */
        .mp-player-bar {
          position: fixed;
          bottom: 12px;
          right: 12px;
          background: rgba(15, 16, 24, 0.92);
          backdrop-filter: blur(24px);
          border-radius: 16px;
          padding: 11px 20px;
          box-shadow: 0 14px 40px rgba(0, 0, 0, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.07);
          display: grid;
          grid-template-columns: minmax(210px, 1fr) minmax(280px, 1.5fr) minmax(200px, 1fr);
          align-items: center;
          gap: 18px;
          transition: left 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          z-index: 60;
        }
        .mp-player-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }
        .mp-player-art {
          width: 50px;
          height: 50px;
          border-radius: 10px;
          object-fit: cover;
          flex-shrink: 0;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
        }
        .mp-player-center {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }
        .mp-player-controls {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .mp-ctrl-btn {
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.72);
          cursor: pointer;
          padding: 6px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: color 0.16s ease, background 0.16s ease;
        }
        .mp-ctrl-btn:hover {
          color: #fff;
          background: rgba(255, 255, 255, 0.08);
        }
        .mp-ctrl-btn.is-accent {
          color: ${PRIMARY};
        }
        .mp-ctrl-chip {
          background: rgba(255, 255, 255, 0.06);
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.6px;
          padding: 4px 9px;
          border-radius: 999px;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
        }
        .mp-ctrl-chip.active {
          background: rgba(70, 211, 105, 0.18);
          color: #46d369;
        }
        .mp-play-circle {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          border: none;
          background: ${PRIMARY};
          color: #fff;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 16px rgba(229, 9, 20, 0.45);
          transition: transform 0.16s ease;
        }
        .mp-play-circle:hover {
          transform: scale(1.07);
        }
        .mp-progress-row {
          width: 100%;
          max-width: 440px;
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 11px;
          color: rgba(255, 255, 255, 0.48);
          font-variant-numeric: tabular-nums;
        }
        .mp-progress-row input[type="range"],
        .mp-vol-wrap input[type="range"] {
          flex: 1;
          height: 4px;
          border-radius: 999px;
          outline: none;
          appearance: none;
          -webkit-appearance: none;
          cursor: pointer;
        }
        .mp-progress-row input[type="range"]::-webkit-slider-thumb,
        .mp-vol-wrap input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #fff;
          cursor: pointer;
        }
        .mp-player-right {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
        }
        .mp-dolby-pill {
          background: rgba(255, 255, 255, 0.06);
          border: none;
          color: rgba(255, 255, 255, 0.55);
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.9px;
          padding: 6px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
        }
        .mp-dolby-pill.active {
          background: rgba(229, 9, 20, 0.22);
          color: #fff;
        }
        .mp-vol-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .mp-playlist-popover {
          position: absolute;
          bottom: calc(100% + 10px);
          right: 18px;
          width: 240px;
          background: #171822;
          border-radius: 14px;
          padding: 12px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.08);
          z-index: 80;
        }
        .mp-popover-title {
          font-size: 12px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.55);
          margin-bottom: 8px;
          padding: 0 4px;
        }
        .mp-popover-item {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 10px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: #fff;
          font-size: 13px;
          cursor: pointer;
          text-align: left;
          transition: background 0.15s ease;
        }
        .mp-popover-item:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.08);
        }
        .mp-popover-item:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .mp-delete-icon-btn:hover {
          color: #f87171;
          background: rgba(239, 68, 68, 0.14);
        }
        .mp-playlist-del-fab {
          position: absolute;
          top: 10px;
          right: 10px;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: none;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(8px);
          color: rgba(255, 255, 255, 0.85);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          opacity: 0;
          transition: opacity 0.18s ease, background 0.18s ease, color 0.18s ease;
          z-index: 3;
        }
        .mp-playlist-card:hover .mp-playlist-del-fab {
          opacity: 1;
        }
        .mp-playlist-del-fab:hover {
          background: #ef4444;
          color: #fff;
        }
        .mp-context-menu {
          position: fixed;
          min-width: 190px;
          background: #171822;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 10px;
          padding: 5px;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65);
          z-index: 9999;
        }
        .mp-context-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 9px 12px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: #fff;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          text-align: left;
          transition: background 0.15s ease;
        }
        .mp-context-item:hover {
          background: rgba(255, 255, 255, 0.08);
        }
        .mp-context-item.is-danger {
          color: #f87171;
        }
        .mp-context-item.is-danger:hover {
          background: rgba(239, 68, 68, 0.14);
        }
      `}</style>
    </div>
  );
}
