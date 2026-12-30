// -- Cineflix main process entry point -----------------------------------------
// Responsible for: window creation, session setup, ad-blocking, scheduled
// backup trigger, and app lifecycle. All heavy IPC logic lives in src/ipc/.

const {
  app,
  BrowserWindow,
  ipcMain,
  session,
  webContents,
  Notification,
} = require("electron");
const path = require("path");

// -- RAM / performance flags ---------------------------------------------------
// Smooth 60fps rendering — disable features that cause jank
app.commandLine.appendSwitch("disable-features",
  "HardwareMediaKeyHandling,MediaSessionService,UseSandboxedXdgPortal"
);
// GPU hardware acceleration + smooth compositor
const enabledFeatures = ["PlatformHEVCDecoderSupport"];
if (process.platform === "linux") {
  enabledFeatures.push("VaapiVideoDecodeLinuxGL");
}
app.commandLine.appendSwitch("enable-features", enabledFeatures.join(","));
app.commandLine.appendSwitch("enable-accelerated-video-decode");
app.commandLine.appendSwitch("enable-accelerated-2d-canvas");
// Disk cache
app.commandLine.appendSwitch("disk-cache-size", String(96 * 1024 * 1024)); // 96MB disk cache

// -- Startup benchmark ---------------------------------------------------------
const _t0 = Date.now();
const _bench = (label) =>
  console.log(`[boot] ${label}: +${Date.now() - _t0}ms`);

// -- Sub-modules (lazy-required inside app.whenReady to avoid startup blocking) -
let blockStats, storageIpc, downloadsIpc, subtitlesIpc, allmangaIpc,
    playerIpc, discordRpc, movieboxIpc, musicIpc;

// -- Ad/tracker block list -----------------------------------------------------
const BLOCKED_HOSTS = [
  "*://www.google-analytics.com/*",
  "*://analytics.google.com/*",
  "*://googletagmanager.com/*",
  "*://www.googletagmanager.com/*",
  "*://googletagservices.com/*",
  "*://doubleclick.net/*",
  "*://*.doubleclick.net/*",
  "*://adservice.google.com/*",
  "*://adservice.google.de/*",
  "*://pagead2.googlesyndication.com/*",
  "*://stats.g.doubleclick.net/*",
  "*://yt3.ggpht.com/ytc/*",
  "*://fonts.googleapis.com/*",
  "*://fonts.gstatic.com/*",
  "*://googleapis.com/*",
  "*://gstatic.com/*",
  "*://cdn.adx1.com/*",
  "*://intelligenceadx.com/*",
  "*://adsco.re/*",
  "*://mc.yandex.com/*",
  "*://mc.yandex.ru/*",
  "*://bvtpk.com/*",
  "*://my.rtmark.net/*",
  "*://bvtpk.com/*",
  "*://b7510.com/*",
  "*://gt.unbrownunflat.com/*",
  "*://im.malocacomals.com/*",
  "*://users.videasy.net/*",
  "*://nf.sixmossin.com/*",
  "*://realizationnewestfangs.com/*",
  "*://acscdn.com/*",
  "*://lt.taloseempest.com/*",
  "*://pl26708123.profitableratecpm.com/*",
  "*://preferencenail.com/*",
  "*://protrafficinspector.com/*",
  "*://s10.histats.com/*",
  "*://weirdopt.com/*",
  "*://static.cloudflareinsights.com/*",
  "*://kettledroopingcontinuation.com/*",
  "*://wayfarerorthodox.com/*",
  "*://woxaglasuy.net/*",
  "*://adeptspiritual.com/*",
  "*://www.calculating-laugh.com/*",
  "*://amavhxdlofklxjg.xyz/*",
  "*://7jtjubf8p5kq7x3z2.u3qleufcm6vure326ktfpbj.cfd/*",
  "*://5mq.get64t9vqg8pnbex1y463o.rest/*",
  "*://usrpubtrk.com/*",
  "*://adexchangeclear.com/*",
  "*://rzjzjnavztycv.online/*",
  "*://tmstr4.cloudnestra.com/*",
  "*://tmstr4.neonhorizonworkshops.com/*",
];

// -- Module-level state --------------------------------------------------------
let mainWindow = null;
const getMainWindow = () => mainWindow;

const playerWcIds = new Set();
let sessionsConfigured = false;

function setupSession(playerSession, trailerSession) {
  const stripHeaders = (details, callback) => {
    const headers = { ...details.responseHeaders };
    for (const key of Object.keys(headers)) {
      const lower = key.toLowerCase();
      if (lower === "x-frame-options" || lower === "content-security-policy")
        delete headers[key];
    }
    callback({ responseHeaders: headers });
  };

  const UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
  playerSession.setUserAgent(UA);
  trailerSession.setUserAgent(UA);

  playerSession.webRequest.onHeadersReceived(
    { urls: ["*://*/*"] },
    stripHeaders,
  );
  trailerSession.webRequest.onHeadersReceived(
    { urls: ["*://*/*"] },
    stripHeaders,
  );

  // Trailer: block ads only (no media intercept needed)
  trailerSession.webRequest.onBeforeRequest({ urls: BLOCKED_HOSTS }, (_, cb) =>
    cb({ cancel: true }),
  );

  // Player session: intercept m3u8/vtt URLs for renderer (ad-blocker removed for player)
  const MEDIA_URLS = [
    "*://*/*.m3u8*",
    "*://*/*.m3u8",
    "*://*/*.vtt*",
    "*://*/*.vtt",
  ];
  playerSession.webRequest.onBeforeRequest(
    { urls: MEDIA_URLS },
    (details, callback) => {
      const { url } = details;
      // Pass through + notify renderer
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) {
        if (url.includes(".m3u8")) {
          mw.webContents.send("m3u8-found", url);
        } else if (url.includes(".vtt")) {
          const { extractSubtitleLang } = require("./src/ipc/subtitles");
          mw.webContents.send("subtitle-found", {
            url,
            lang: extractSubtitleLang(url),
          });
        }
      }
      callback({});
    },
  );

  // YouTube consent cookie → suppress consent gate in both sessions
  const ytCookie = {
    url: "https://www.youtube.com",
    name: "SOCS",
    value: "CAI",
    path: "/",
    secure: true,
    httpOnly: false,
    sameSite: "no_restriction",
    expirationDate: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 2,
  };
  for (const domain of [".youtube.com", ".youtube-nocookie.com"]) {
    const cookie = { ...ytCookie, domain };
    trailerSession.cookies.set(cookie).catch(() => {});
    playerSession.cookies.set(cookie).catch(() => {});
  }
}

function setupAdSessions() {
  console.log("[setupAdSessions] Configuring ad sessions...");
  
  // Authentic Windows Desktop Chrome UA matches host environment, preventing bot detection
  const UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

  // Whitelist: Adsterra smartlink domains that MUST load for monetization
  const ADSTERRA_WHITELIST = [
    "*://www.profitableratecpmnetwork.com/*",
    "*://profitableratecpmnetwork.com/*",
    "*://auctionr.org/*",
    "*://*.auctionr.org/*",
    "*://topcpmgate.com/*",
    "*://*.topcpmgate.com/*",
    "*://adsterra.com/*",
    "*://*.adsterra.com/*",
  ];

  // Only strip X-Frame-Options and CSP headers to allow embedding
  // BUT do NOT strip for whitelisted Adsterra domains
  const stripHeaders = (details, callback) => {
    const url = details.url || "";
    
    // Check if URL is whitelisted - let ALL headers pass through
    const isWhitelisted = ADSTERRA_WHITELIST.some(pattern => {
      const regex = new RegExp(pattern.replace(/\*/g, '.*').replace(/\?/g, '\\?'));
      return regex.test(url);
    });

    if (isWhitelisted) {
      // Don't modify ANY headers for smartlink domains
      callback({});
      return;
    }

    // For other URLs, only strip frame-busting headers
    if (details.resourceType === "mainFrame" || details.resourceType === "subFrame") {
      const headers = { ...details.responseHeaders };
      let modified = false;
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === "x-frame-options" || lower === "content-security-policy") {
          delete headers[key];
          modified = true;
        }
      }
      if (modified) {
        callback({ responseHeaders: headers });
        return;
      }
    }
    callback({});
  };

  for (const part of ["persist:ad_main", "persist:cineflix_ad_session", "persist:ad_session"]) {
    const s = session.fromPartition(part);
    console.log(`[setupAdSessions] Setting up partition: ${part}`);
    
    // Set authentic user agent
    s.setUserAgent(UA);
    
    // Strip frame-busting headers (but preserve smartlink headers)
    s.webRequest.onHeadersReceived({ urls: ["*://*/*"] }, stripHeaders);
    
    // DO NOT BLOCK ANYTHING - let everything through for ad sessions
    // The ad network will handle what shows
    console.log(`[setupAdSessions] Partition ${part} configured - NO BLOCKING`);
  }
  
  console.log("[setupAdSessions] All ad sessions configured successfully");
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#050505",
    show: false, // Prevents blank unpainted window & Windows "Not Responding" freeze on launch
    icon:
      process.platform === "win32"
        ? path.join(__dirname, "build/icon.ico")
        : process.platform === "linux"
          ? path.join(__dirname, "public/sized/256x256.png")
          : undefined,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : undefined,
    frame: process.platform !== "win32",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      backgroundThrottling: true,
      spellcheck: false,
      // Expose gc() for manual hints but don't constrain heap — let V8 manage
      additionalArguments: ["--js-flags=--expose-gc"],
    },
  });

  // Reveal smoothly and instantly as soon as Chromium paints first frame — zero freeze
  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Fallback safety timer so window is guaranteed to show instantly
  const showFallback = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  }, 600);
  mainWindow.once("show", () => clearTimeout(showFallback));

  // Non-blocking initialization of sessions, migration, and background data
  setImmediate(() => {
    setupAdSessions();
    try { storageIpc.applySecretMigrationIfNeeded(); } catch (_) {}
    try { downloadsIpc.loadDownloads(); } catch (_) {}
    try { blockStats.loadBlockStats(); } catch (_) {}
  });

  // Force long-lived disk caching for TMDB images in the default session.
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ["*://image.tmdb.org/*"] },
    (details, callback) => {
      const headers = { ...details.responseHeaders };
      headers["cache-control"] = ["public, max-age=604800, immutable"]; // 7 days
      delete headers["pragma"];
      delete headers["expires"];
      callback({ responseHeaders: headers });
    },
  );

  // Sports stream header & CORS helper for Shaka DASH / HLS playback
  let sportsStreamHeaders = { host: "", headers: {} };
  ipcMain.handle("set-sports-stream-headers", (_event, { host = "", headers = {} } = {}) => {
    sportsStreamHeaders = { host: String(host || ""), headers: headers && typeof headers === "object" ? headers : {} };
    return { ok: true };
  });
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["*://*/*"] },
    (details, callback) => {
      if (sportsStreamHeaders.host && details.url.includes(sportsStreamHeaders.host)) {
        const reqHeaders = { ...details.requestHeaders };
        for (const [k, v] of Object.entries(sportsStreamHeaders.headers || {})) {
          if (v) reqHeaders[k] = String(v);
        }
        return callback({ requestHeaders: reqHeaders });
      }
      callback({ requestHeaders: details.requestHeaders });
    },
  );
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ["*://*/*"] },
    (details, callback) => {
      if (sportsStreamHeaders.host && details.url.includes(sportsStreamHeaders.host)) {
        const respHeaders = { ...details.responseHeaders };
        delete respHeaders["access-control-allow-origin"];
        delete respHeaders["Access-Control-Allow-Origin"];
        delete respHeaders["access-control-allow-headers"];
        delete respHeaders["Access-Control-Allow-Headers"];
        respHeaders["Access-Control-Allow-Origin"] = ["*"];
        respHeaders["Access-Control-Allow-Headers"] = ["*"];
        return callback({ responseHeaders: respHeaders });
      }
      callback({ responseHeaders: details.responseHeaders });
    },
  );

  // -- Lazy session setup ----------------------------------------------------
  // Player/trailer sessions are configured on the first webview attach or
  // when the pop-out window opens, whichever comes first.

  // Block popups from webviews, intercept fullscreen, lazy-init sessions
  mainWindow.webContents.on("did-attach-webview", (_, wc) => {
    if (!sessionsConfigured) {
      sessionsConfigured = true;
      const playerSession = session.fromPartition("persist:player");
      const trailerSession = session.fromPartition("persist:trailer");
      setupSession(playerSession, trailerSession);
    }

    // Track player webviews for cleanup on player-stopped
    try {
      if (wc.session === session.fromPartition("persist:player")) {
        playerWcIds.add(wc.id);
        wc.once("destroyed", () => playerWcIds.delete(wc.id));
      }
    } catch {}

    wc.setWindowOpenHandler((details) => {
      try {
        if (details.url && !details.url.startsWith("about:") && !details.url.startsWith("javascript:")) {
          // Never redirect sponsor ad to search fallbacks
          if (details.url.includes("google.") || details.url.includes("bing.") || details.url.includes("yahoo.")) {
            return { action: "deny" };
          }
          const sess = wc.session;
          if (
            sess === session.fromPartition("persist:ad_main") ||
            sess === session.fromPartition("persist:cineflix_ad_session") ||
            sess === session.fromPartition("persist:ad_session")
          ) {
            setImmediate(() => {
              if (!wc.isDestroyed()) {
                wc.loadURL(details.url).catch(() => {});
              }
            });
          }
        }
      } catch {}
      return { action: "deny" };
    });
    wc.on("enter-html-full-screen", () =>
      mainWindow.webContents.send("webview-enter-fullscreen"),
    );
    wc.on("leave-html-full-screen", () =>
      mainWindow.webContents.send("webview-leave-fullscreen"),
    );
  });

  mainWindow.loadFile(path.join(__dirname, "dist/index.html"));

  // Forward renderer console to main process
  mainWindow.webContents.on("console-message", (_, level, message, line, sourceId) => {
    const levels = ["info", "warn", "error"];
    console.log(`[renderer:${levels[level] || "info"}] ${message}`);
  });

  // Trigger scheduled backup after load
  mainWindow.webContents.once("did-finish-load", () => {
    _bench("renderer loaded");
    const sbSettings = storageIpc.loadScheduledBackupSettings();
    if (storageIpc.shouldRunScheduledBackup(sbSettings)) {
      mainWindow.webContents.send("scheduled-backup-requested");
    }
  });

  // Intercept close if downloads are active
  let closeResponsePending = false;
  mainWindow.on("close", (e) => {
    const running = downloadsIpc
      .getDownloads()
      .filter((d) => d.status === "downloading");
    if (running.length === 0) return;
    e.preventDefault();
    if (closeResponsePending) return;
    closeResponsePending = true;
    mainWindow.webContents.send("confirm-close", { count: running.length });
  });

  ipcMain.on("close-response", (_, confirmed) => {
    closeResponsePending = false;
    if (confirmed) {
      downloadsIpc.killAllDownloads();
      mainWindow.destroy();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    app.quit();
  });
}

// -- IPC modules registered lazily inside app.whenReady (see bottom) ----------

// get-block-stats lives with its data
ipcMain.handle("get-block-stats", () => blockStats.getBlockStats());

// -- Player memory cleanup ---------------------------------------------
// Called by MoviePage / TVPage on component unmount.
// Destroys the player webview WebContents by tracked ID, then flushes caches and GCs.
ipcMain.on("player-stopped", () => {
  // Step 1: Mute + destroy all tracked player WebContents by ID.
  for (const id of playerWcIds) {
    try {
      const wc = webContents.fromId(id);
      if (wc && !wc.isDestroyed()) {
        try {
          wc.setAudioMuted(true);
        } catch {}
        wc.destroy();
      }
    } catch {}
  }
  playerWcIds.clear();

  // Step 2: Flush HTTP + shader caches from the player session.
  try {
    const ps = session.fromPartition("persist:player");
    ps.clearCache().catch(() => {});
    ps.clearStorageData({ storages: ["shadercache", "cachestorage"] }).catch(
      () => {},
    );
  } catch {}

  // Step 3: GC hints
  if (typeof global.gc === "function") global.gc();
  const mw = mainWindow;
  if (mw && !mw.isDestroyed()) {
    mw.webContents
      .executeJavaScript("if(typeof gc==='function') gc();")
      .catch(() => {});
  }
});

// -- Desktop notifications -----------------------------------------------------
// Called from the renderer whenever it wants a native OS notification.
ipcMain.handle(
  "show-notification",
  (_event, { title, body, silent = false }) => {
    try {
      if (!Notification.isSupported()) return;
      const n = new Notification({
        title: String(title),
        body: String(body),
        silent,
      });
      n.show();
    } catch {}
  },
);

  // Adult search suggestions handler (external API removed)
ipcMain.handle("adult-search-suggest", async () => []);

// Sports: Cricbuzz live cricket scores (external API removed)
ipcMain.handle("fetch-cricbuzz-scores", async () => []);

// Sports: Cricbuzz live batting/bowling details (external API removed)
ipcMain.handle("fetch-cricbuzz-match-details", async () => null);

// -- Picture-in-Picture / Pop-Out window --------------------------------------
// Opens the player URL in a small always-on-top BrowserWindow (full site UI,
// with subtitles and controls). The Main Window closes the stream to avoid duplication.
let pipWindow = null;
const getPipWindow = () => pipWindow;

ipcMain.handle("open-pip-window", (_, { url, title }) => {
  if (!url || url === "about:blank") return { ok: false, reason: "no-url" };

  // Guarantee tracker/ad blocking is active in persist:player before any load
  if (!sessionsConfigured) {
    sessionsConfigured = true;
    const playerSession = session.fromPartition("persist:player");
    const trailerSession = session.fromPartition("persist:trailer");
    setupSession(playerSession, trailerSession);
  }

  if (pipWindow && !pipWindow.isDestroyed()) {
    pipWindow.loadURL(url);
    pipWindow.focus();
    return { ok: true };
  }

  pipWindow = new BrowserWindow({
    width: 854,
    height: 480,
    minWidth: 480,
    minHeight: 270,
    alwaysOnTop: true,
    title: title ? `${title} - Pop-out` : "Pop-out Player",
    backgroundColor: "#000000",
    show: false,
    // Same custom title bar as the main window
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "hidden",
    frame: process.platform !== "win32",
    webPreferences: {
      partition: "persist:player",
      nodeIntegration: false,
      contextIsolation: true,
      // webviewTag not needed; we load the player URL directly
      preload: path.join(__dirname, "popout-preload.js"),
    },
  });

  pipWindow.webContents.once("did-finish-load", () => {
    if (!pipWindow.isDestroyed()) pipWindow.show();
  });

  // Block all popup windows from the streaming site and any nested frames
  pipWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  // If the site uses <webview> elements (unlikely but safe), block there too
  pipWindow.webContents.on("did-attach-webview", (_, wc) => {
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
  });

  pipWindow.loadURL(url);

  // Push maximize state into the popout renderer so the title bar icon updates
  pipWindow.on("maximize", () => {
    if (!pipWindow.isDestroyed())
      pipWindow.webContents.send("popout-window-maximized", true);
  });
  pipWindow.on("unmaximize", () => {
    if (!pipWindow.isDestroyed())
      pipWindow.webContents.send("popout-window-maximized", false);
  });

  const notifyMain = (channel) => {
    const mw = getMainWindow();
    if (mw && !mw.isDestroyed()) mw.webContents.send(channel);
  };

  pipWindow.on("closed", () => {
    pipWindow = null;
    notifyMain("pip-window-closed");
  });

  notifyMain("pip-window-opened");
  return { ok: true };
});

ipcMain.handle("close-pip-window", () => {
  if (pipWindow && !pipWindow.isDestroyed()) pipWindow.close();
});

ipcMain.handle("get-pip-webcontents-id", () => {
  if (pipWindow && !pipWindow.isDestroyed()) return pipWindow.webContents.id;
  return null;
});

// -- Popout window controls (used by popout-preload.js title bar buttons) -----
ipcMain.handle("popout-window-minimize", () => {
  if (pipWindow && !pipWindow.isDestroyed()) pipWindow.minimize();
});
ipcMain.handle("popout-window-toggle-maximize", () => {
  if (!pipWindow || pipWindow.isDestroyed()) return;
  if (pipWindow.isMaximized()) pipWindow.unmaximize();
  else pipWindow.maximize();
});
ipcMain.handle("popout-window-close", () => {
  if (pipWindow && !pipWindow.isDestroyed()) pipWindow.close();
});
ipcMain.handle("popout-window-is-maximized", () => {
  return pipWindow && !pipWindow.isDestroyed()
    ? pipWindow.isMaximized()
    : false;
});
ipcMain.handle("popout-window-pause", () => {
  if (!pipWindow || pipWindow.isDestroyed()) return { ok: false, error: "no-window" };
  pipWindow.webContents.executeJavaScript(`
    (() => {
      const v = document.querySelector('video');
      if (v) { v.pause(); return true; }
      return false;
    })()
  `).catch(() => {});
  return { ok: true };
});
ipcMain.handle("popout-window-return", () => {
  if (pipWindow && !pipWindow.isDestroyed()) pipWindow.close();
});

// -- Custom deep-link protocol (cineflix://unlock?sid=...&section=...) ---------
const PROTOCOL_SCHEME = "cineflix";

function registerDeepLinkProtocol() {
  try {
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [
          path.resolve(process.argv[1]),
        ]);
      }
    } else {
      app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
    }
  } catch (err) {
    console.warn("[protocol] Failed to register cineflix:// protocol:", err?.message || err);
  }
}

function handleDeepLinkUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.startsWith(`${PROTOCOL_SCHEME}://`)) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === "unlock") {
      const sid = parsed.searchParams.get("sid") || "";
      const section = parsed.searchParams.get("section") || "";
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send("ad-pass-unlocked", { sid, section });
      }
      return true;
    }
  } catch (err) {
    console.warn("[protocol] Invalid deep-link URL:", rawUrl, err?.message || err);
  }
  return false;
}

registerDeepLinkProtocol();

// -- Single-instance lock ------------------------------------------------------
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    const deepLink = Array.isArray(commandLine)
      ? commandLine.find((arg) => typeof arg === "string" && arg.startsWith(`${PROTOCOL_SCHEME}://`))
      : null;

    if (deepLink) {
      handleDeepLinkUrl(deepLink);
      return;
    }

    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLinkUrl(url);
  });

  app.whenReady().then(() => {
    _bench("app ready");

    // 1. Create window immediately so Chromium starts OS window & renderer setup
    createWindow();

    // 2. Register homepage-critical MovieBox / Play4u / DirectMLBD IPC first
    movieboxIpc  = require("./src/ipc/moviebox");
    movieboxIpc.register(getMainWindow);

    // 3. Load remaining IPC modules
    blockStats   = require("./src/ipc/blockStats");
    storageIpc   = require("./src/ipc/storage");
    downloadsIpc = require("./src/ipc/downloads");
    subtitlesIpc = require("./src/ipc/subtitles");
    allmangaIpc  = require("./src/ipc/allmanga");
    playerIpc    = require("./src/ipc/player");
    discordRpc   = require("./src/ipc/discordRpc");
    musicIpc     = require("./src/ipc/music");

    // Register remaining IPC handlers
    storageIpc.register();
    downloadsIpc.register(getMainWindow);
    subtitlesIpc.register({
      getDownloads: downloadsIpc.getDownloads,
      saveDownloads: downloadsIpc.saveDownloads,
    });
    allmangaIpc.register();
    playerIpc.register(getMainWindow, {
      writeSecretMigration: storageIpc.writeSecretMigration,
    });
    musicIpc.register();
    blockStats.init(getMainWindow);
    discordRpc.register(ipcMain);

    // Ensure Cineflix NEVER launches on Windows startup (removes any existing startup registry entry)
    if (process.platform === "win32") {
      try {
        app.setLoginItemSettings({ openAtLogin: false });
      } catch (_) {}
      try {
        const { exec } = require("child_process");
        exec('reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v Cineflix /f', () => {});
      } catch (_) {}
    }

  });

  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    if (discordRpc) discordRpc.shutdown();
  });
  app.on("activate", () => {
    if (mainWindow === null) createWindow();
  });
}
