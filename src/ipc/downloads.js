// ── IPC: Downloads ────────────────────────────────────────────────────────────
// Manages the download queue, spawns the downloader binary, tracks progress,
// and handles all download-related IPC handlers.

const { app, ipcMain, shell, dialog, session } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const https = require("https");
const http = require("http");
const os = require("os");

// ── Download store ────────────────────────────────────────────────────────────

let downloads = [];
let _downloadsFile = null;
const downloadsFile = () =>
  _downloadsFile ||
  (_downloadsFile = path.join(app.getPath("userData"), "downloads.json"));

// Track running child processes by download id
const activeProcs = new Map();
// Track active HTTP download requests by download id (for pause/cancel)
const activeHttpReqs = new Map();
// Track active HTTP download write streams by download id (for pause/cancel)
const activeHttpWrites = new Map();
// Track active DASH download controllers by download id (for pause/cancel)
const activeDashDownloads = new Map();

// ── Keep-alive connection pool for downloads ─────────────────────────────────
// The MovieBox CDN throttles brand-new TLS connections (~0.3 MB/s) while warm
// keep-alive connections sustain ~4-10 MB/s. Reusing sockets per host is what
// lets the mobile app download at full speed.
const dlAgents = new Map();
function getDlAgent(protocol, host) {
  const key = `${protocol}//${host}`;
  let agent = dlAgents.get(key);
  if (!agent) {
    const Agent = protocol === "https:" ? https.Agent : http.Agent;
    agent = new Agent({ keepAlive: true, maxSockets: 32, maxFreeSockets: 16, timeout: 60000 });
    dlAgents.set(key, agent);
  }
  return agent;
}

// ── Trusted binary registry ───────────────────────────────────────────────────
// Maps session tokens (returned to the Renderer)
const trustedBinaryPaths = new Map(); // token (uuid) → absolute binary path

let _getMainWindow = () => null;

function sendProgress(update) {
  const mw = _getMainWindow();
  if (mw && !mw.isDestroyed()) {
    mw.webContents.send("download-progress", update);
  }
}

function loadDownloads() {
  try {
    const raw = fs.readFileSync(downloadsFile(), "utf8");
    const parsed = JSON.parse(raw);
    // Deduplicate: keep only the newest entry per (tmdbId, mediaType, season, episode)
    const seen = new Map();
    const sorted = [...parsed].sort(
      (a, b) =>
        (b.completedAt || b.startedAt || 0) -
        (a.completedAt || a.startedAt || 0),
    );
    for (const d of sorted) {
      const key =
        d.tmdbId && d.mediaType
          ? `${d.tmdbId}|${d.mediaType}|${d.season ?? ""}|${d.episode ?? ""}`
          : d.id;
      if (!seen.has(key)) seen.set(key, d);
    }
    downloads = [...seen.values()];
  } catch {
    downloads = [];
  }
}

function saveDownloads() {
  try {
    const toSave = downloads.filter(
      (d) => d.status !== "downloading",
    );
    fs.writeFileSync(downloadsFile(), JSON.stringify(toSave, null, 2));
  } catch {}
}

function cleanupTempFiles(downloadPath) {
  if (!downloadPath) return;
  const TEMP_PATTERNS = [
    /\.part$/,
    /\.part\.\d+$/,
    /\.part\.tmp$/,
    /\.tmp$/,
    /\.ytdl$/,
    /\.part-Frag\d+$/,
    /\.dashmeta\.json$/,
  ];
  try {
    const preserved = new Set();
    for (const d of downloads) {
      if (d.name) {
        preserved.add(d.name);
        preserved.add(d.name.replace(/\.mp4$/i, ""));
      }
    }
    const entries = fs.readdirSync(downloadPath);
    for (const entry of entries) {
      if (TEMP_PATTERNS.some((p) => p.test(entry))) {
        const isPreserved = [...preserved].some((p) => entry.startsWith(p));
        if (!isPreserved) {
          try {
            fs.unlinkSync(path.join(downloadPath, entry));
          } catch {}
        }
      }
    }
  } catch {}
}

function killAllDownloads() {
  for (const [id, proc] of activeProcs.entries()) {
    try {
      proc.kill("SIGKILL");
    } catch {}
    const idx = downloads.findIndex((d) => d.id === id);
    if (idx !== -1) {
      downloads[idx].status = "error";
      downloads[idx].lastMessage = "Cancelled on exit";
    }
    activeProcs.delete(id);
  }
  for (const [id, req] of activeHttpReqs.entries()) {
    try { req.destroy(); } catch {}
    const idx = downloads.findIndex((d) => d.id === id);
    if (idx !== -1) {
      downloads[idx].status = "error";
      downloads[idx].lastMessage = "Cancelled on exit";
    }
    activeHttpReqs.delete(id);
  }
  for (const [id, ws] of activeHttpWrites.entries()) {
    try { ws.destroy(); } catch {}
    activeHttpWrites.delete(id);
  }
  for (const [id, dashCtrl] of activeDashDownloads.entries()) {
    try { dashCtrl.cancel(); } catch {}
    const idx = downloads.findIndex((d) => d.id === id);
    if (idx !== -1) {
      downloads[idx].status = "error";
      downloads[idx].lastMessage = "Cancelled on exit";
    }
    activeDashDownloads.delete(id);
  }
  const folders = new Set(downloads.map((d) => d.downloadPath).filter(Boolean));
  for (const folder of folders) cleanupTempFiles(folder);
  saveDownloads();
}

// ── Subtitle file downloader (used during run-download completion) ─────────────

function fetchSubtitleText(url, depth = 0) {
  return new Promise((resolve) => {
    if (depth > 4) return resolve(null);
    try {
      const parsedUrl = new URL(url);
      if (parsedUrl.protocol === "file:") {
        try {
          return resolve(fs.readFileSync(decodeURIComponent(parsedUrl.pathname), "utf8"));
        } catch {
          return resolve(null);
        }
      }
      const lib = parsedUrl.protocol === "https:" ? https : http;
      const req = lib.get(
        url,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
            Referer: parsedUrl.origin,
            Accept: "*/*",
          },
        },
        (res) => {
          if (
            res.statusCode >= 300 &&
            res.statusCode < 400 &&
            res.headers.location
          ) {
            const loc = res.headers.location.startsWith("http")
              ? res.headers.location
              : new URL(res.headers.location, url).href;
            res.resume();
            fetchSubtitleText(loc, depth + 1).then(resolve);
            return;
          }
          if (res.statusCode !== 200) {
            res.resume();
            resolve(null);
            return;
          }
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
          res.on("error", () => resolve(null));
        },
      );
      req.on("error", () => resolve(null));
      req.setTimeout(20000, () => {
        req.destroy();
        resolve(null);
      });
    } catch {
      resolve(null);
    }
  });
}

async function downloadSubtitleFile(url, destPath) {
  try {
    const raw = await fetchSubtitleText(url);
    if (!raw) return false;
    if (!raw.trimStart().startsWith("#EXTM3U")) {
      fs.writeFileSync(destPath, raw, "utf8");
      return true;
    }
    // Unwrap HLS subtitle playlist (.m3u8) into a single merged WebVTT file for ffmpeg mov_text embedding
    const segUrls = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => {
        try { return new URL(l, url).href; } catch { return l; }
      });
    if (segUrls.length === 0) return false;
    const parts = [];
    for (let i = 0; i < segUrls.length; i++) {
      const segTxt = await fetchSubtitleText(segUrls[i]);
      if (!segTxt) continue;
      if (i === 0) {
        parts.push(segTxt.trim());
      } else {
        const cleaned = segTxt.replace(/^\uFEFF?\s*WEBVTT[^\r\n]*(\r?\n)+/i, "").trim();
        if (cleaned) parts.push(cleaned);
      }
    }
    if (parts.length === 0) return false;
    fs.writeFileSync(destPath, parts.join("\n\n") + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

async function embedSubtitlesInMp4(videoPath, subtitles, ffmpegBin) {
  if (
    !Array.isArray(subtitles) ||
    subtitles.length === 0 ||
    !ffmpegBin ||
    !fs.existsSync(ffmpegBin) ||
    !fs.existsSync(videoPath)
  ) {
    return false;
  }
  const tracks = subtitles.filter((s) => s && s.url).slice(0, 3);
  if (tracks.length === 0) return false;

  const tempSubs = [];
  const tempOut = videoPath + ".submux.mp4";
  try {
    for (let i = 0; i < tracks.length; i++) {
      const s = tracks[i];
      const ext = s.url.includes(".srt") ? ".srt" : ".vtt";
      const subTmp = `${videoPath}.tmp_sub_${i}${ext}`;
      const ok = await downloadSubtitleFile(s.url, subTmp);
      if (ok && fs.existsSync(subTmp) && fs.statSync(subTmp).size > 10) {
        const rawLang = (s.lan || s.lang || s.lanName || "und").toLowerCase().replace(/[^a-z]/g, "");
        const langCode = rawLang.slice(0, 3) || "und";
        tempSubs.push({ path: subTmp, lang: langCode, title: s.lanName || s.lang || s.lan || `Track ${i + 1}` });
      } else {
        try { if (fs.existsSync(subTmp)) fs.unlinkSync(subTmp); } catch {}
      }
    }
    if (tempSubs.length === 0) return false;

    const ffArgs = ["-y", "-i", videoPath];
    for (const sub of tempSubs) {
      ffArgs.push("-i", sub.path);
    }
    ffArgs.push("-map", "0");
    for (let i = 0; i < tempSubs.length; i++) {
      ffArgs.push("-map", String(i + 1));
    }
    ffArgs.push("-c", "copy", "-c:s", "mov_text");
    for (let i = 0; i < tempSubs.length; i++) {
      ffArgs.push(`-metadata:s:s:${i}`, `language=${tempSubs[i].lang}`);
      ffArgs.push(`-metadata:s:s:${i}`, `title=${tempSubs[i].title}`);
    }
    ffArgs.push("-movflags", "+faststart", tempOut);

    const muxOk = await new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const ff = spawn(ffmpegBin, ffArgs, { stdio: "ignore", windowsHide: true });
      const timer = setTimeout(() => {
        try { ff.kill("SIGKILL"); } catch {}
        done(false);
      }, 45000);
      ff.on("close", (code) => done(code === 0));
      ff.on("error", () => done(false));
    });

    if (muxOk && fs.existsSync(tempOut) && fs.statSync(tempOut).size > 1000) {
      try { fs.unlinkSync(videoPath); } catch {}
      fs.renameSync(tempOut, videoPath);
      return true;
    }
    try { if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut); } catch {}
    return false;
  } catch {
    try { if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut); } catch {}
    return false;
  } finally {
    for (const sub of tempSubs) {
      try { if (fs.existsSync(sub.path)) fs.unlinkSync(sub.path); } catch {}
    }
  }
}

// ── IPC registration ──────────────────────────────────────────────────────────

function register(getMainWindow) {
  _getMainWindow = getMainWindow;

  // ── downloader binary detection ──────────────────────────────────────────
  ipcMain.handle("check-downloader", (_, folderPath) => {
    if (!folderPath) return { exists: false, reason: "no_folder" };
    let entries;
    try {
      entries = fs.readdirSync(folderPath);
    } catch (e) {
      const reason =
        e.code === "EACCES" ? "folder_permission" : "folder_unreadable";
      return { exists: false, reason };
    }
    if (!entries.includes("_internal")) {
      return { exists: false, reason: "no_internal" };
    }
    const binary = entries.find((e) => {
      if (e === "_internal" || e.startsWith(".")) return false;
      try {
        const stat = fs.statSync(path.join(folderPath, e));
        if (!stat.isFile()) return false;
        return process.platform === "win32"
          ? e.endsWith(".exe")
          : !!(stat.mode & 0o111);
      } catch {
        return false;
      }
    });
    if (!binary) return { exists: false, reason: "no_executable" };

    // Store the validated path in the Main process only and hand a token to
    // the Renderer.  The Renderer passes the token back when starting a
    // download; the real path is never exposed outside the Main process.
    const token = crypto.randomUUID();
    trustedBinaryPaths.set(token, path.join(folderPath, binary));
    return { exists: true, token };
  });

  // ── start download ────────────────────────────────────────────────────────
  ipcMain.handle(
    "run-download",
    (
      _,
      {
        token,
        m3u8Url,
        name,
        downloadPath,
        mediaId,
        mediaType,
        season,
        episode,
        posterPath,
        tmdbId,
        subtitles,
      },
    ) => {
      try {
        // Resolve the binary path from trusted registry.
        const binaryPath = trustedBinaryPaths.get(token);
        if (!binaryPath) {
          return { ok: false, error: "Invalid or unknown downloader token" };
        }
        const id = crypto.randomUUID();
        const logPath = path.join(os.tmpdir(), `cineflix_dl_${id}.log`);

        const entry = {
          id,
          name,
          m3u8Url,
          downloadPath,
          filePath: null,
          status: "downloading",
          progress: 0,
          speed: "",
          size: "",
          totalFragments: 0,
          completedFragments: 0,
          lastMessage: "Starting…",
          startedAt: Date.now(),
          completedAt: null,
          mediaId: mediaId || null,
          mediaType: mediaType || null,
          season: season || null,
          episode: episode || null,
          posterPath: posterPath || null,
          tmdbId: tmdbId || mediaId || null,
          subtitles: Array.isArray(subtitles) ? subtitles : [],
          subtitlePaths: [],
          logPath,
        };

        // Create log file with header
        try {
          fs.writeFileSync(
            logPath,
            `Cineflix Download Log\nName: ${name}\nURL: ${m3u8Url}\nStarted: ${new Date().toISOString()}\n${"─".repeat(60)}\n`,
            "utf8",
          );
        } catch {}

        downloads.push(entry);

        // Remove stale entries for the same media
        const isSameMedia = (d) =>
          d.id !== id &&
          d.tmdbId &&
          d.tmdbId === entry.tmdbId &&
          d.mediaType === entry.mediaType &&
          String(d.season ?? "") === String(entry.season ?? "") &&
          String(d.episode ?? "") === String(entry.episode ?? "");
        downloads = downloads.filter((d) => !isSameMedia(d));

        const args = [
          "--cli",
          m3u8Url,
          "-f",
          "mp4 (with Audio)",
          "-r",
          "best",
          "-b",
          "320",
          "-n",
          name,
          "-d",
          downloadPath,
        ];

        const proc = spawn(binaryPath, args, {
          stdio: ["ignore", "pipe", "pipe"],
        });
        activeProcs.set(id, proc);

        const handleLine = (line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          const idx = downloads.findIndex((d) => d.id === id);
          if (idx === -1) return;

          const update = {};

          // (frag N/total), source of truth for HLS progress
          const fragMatch = trimmed.match(/\(frag\s+(\d+)\/(\d+)\)/);
          if (fragMatch) {
            const currentFrag = parseInt(fragMatch[1]);
            const total = parseInt(fragMatch[2]);
            update.completedFragments = currentFrag;
            update.totalFragments = total;
            update.progress = Math.min(
              99,
              Math.round((currentFrag / total) * 100),
            );
            update.lastMessage = `Fragment ${currentFrag} / ${total}`;
          }

          // [download] X% of Y (direct mp4, no fragments)
          if (!fragMatch && !downloads[idx].totalFragments) {
            const dlPctMatch = trimmed.match(
              /^\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+\s*(?:[KMGT]i?B|B))/i,
            );
            if (dlPctMatch) {
              const pct = parseFloat(dlPctMatch[1]);
              update.progress = Math.min(99, Math.round(pct));
              update.size = dlPctMatch[2].trim();
              const spMatch = trimmed.match(
                /\bat\s+([\d.]+\s*(?:[KMGT]i?B|B)\/s)/i,
              );
              if (spMatch) update.speed = spMatch[1].trim();
              update.lastMessage = `${Math.round(pct)}% of ${update.size}`;
            }
          }

          // ffmpeg Duration line
          const durationMatch = trimmed.match(
            /Duration:\s*(\d+):(\d+):([\d.]+)/,
          );
          if (durationMatch) {
            const totalSecs =
              parseInt(durationMatch[1]) * 3600 +
              parseInt(durationMatch[2]) * 60 +
              parseFloat(durationMatch[3]);
            if (totalSecs > 0) downloads[idx]._ffmpegTotalSecs = totalSecs;
            return;
          }

          // ffmpeg progress: size=… time=…
          const ffmpegMatch = trimmed.match(
            /size=\s*([\d.]+\s*\w+)\s+time=(\d+):(\d+):([\d.]+)/i,
          );
          if (ffmpegMatch) {
            const elapsedSecs =
              parseInt(ffmpegMatch[2]) * 3600 +
              parseInt(ffmpegMatch[3]) * 60 +
              parseFloat(ffmpegMatch[4]);
            const totalSecs = downloads[idx]._ffmpegTotalSecs || 0;
            if (totalSecs > 0) {
              update.progress = Math.min(
                99,
                Math.round((elapsedSecs / totalSecs) * 100),
              );
            }
            const rawSize = ffmpegMatch[1].trim();
            const kbMatch = rawSize.match(/([\d.]+)\s*kB/i);
            if (kbMatch) {
              const mb = parseFloat(kbMatch[1]) / 1024;
              update.size =
                mb >= 1024
                  ? `${(mb / 1024).toFixed(1)} GiB`
                  : `${mb.toFixed(1)} MiB`;
            } else {
              update.size = rawSize;
            }
            const speedXMatch = trimmed.match(/speed=\s*([\d.]+)x/i);
            if (speedXMatch) update.speed = `${speedXMatch[1]}x`;
            update.lastMessage = `Processing… ${update.size}${update.speed ? ` at ${update.speed}` : ""}`;
          }

          // Retry / timeout
          const retryMatch =
            trimmed.match(/Retrying\s+\(\d+\/\d+\)/i) ||
            trimmed.match(/Got error:.*timed?\s*out/i) ||
            trimmed.match(/Read timed? out/i);
          if (retryMatch) {
            update.speed = "0 MB/s";
            const retryNumMatch = trimmed.match(/Retrying\s+\((\d+)\/(\d+)\)/i);
            update.lastMessage = retryNumMatch
              ? `Retrying… (${retryNumMatch[1]}/${retryNumMatch[2]})`
              : "Retrying…";
            downloads[idx] = { ...downloads[idx], ...update };
            sendProgress({ id, ...update, status: downloads[idx].status });
            return;
          }

          const speedMatch = trimmed.match(
            /\bat\s+([\d.]+\s*(?:[KMGT]i?B|B)\/s)/i,
          );
          if (speedMatch) update.speed = speedMatch[1].trim();

          const sizeMatch = trimmed.match(
            /\bof\s+~?\s*([\d.]+\s*(?:[KMGT]i?B|B))\b/i,
          );
          if (sizeMatch) update.size = sizeMatch[1].trim();

          // [hlsnative] Total fragments: N
          const fragTotalMatch = trimmed.match(/Total fragments:\s+(\d+)/);
          if (fragTotalMatch) {
            const total = parseInt(fragTotalMatch[1]);
            const u = {
              totalFragments: total,
              completedFragments: 0,
              lastMessage: `HLS: ${total} fragments`,
            };
            downloads[idx] = { ...downloads[idx], ...u };
            sendProgress({ id, ...u, status: downloads[idx].status });
            return;
          }

          // [download] Destination: /path/file
          const destMatch = trimmed.match(/^\[download\] Destination:\s+(.+)/);
          if (destMatch) {
            const u = {
              filePath: destMatch[1].trim(),
              lastMessage: "Downloading…",
            };
            downloads[idx] = { ...downloads[idx], ...u };
            sendProgress({ id, ...u, status: downloads[idx].status });
            return;
          }

          // [Merger] output path
          const mergeMatch = trimmed.match(
            /\[Merger\] Merging formats into "(.+)"/,
          );
          if (mergeMatch) {
            const u = {
              filePath: mergeMatch[1].trim(),
              lastMessage: "Merging…",
              progress: 99,
            };
            downloads[idx] = { ...downloads[idx], ...u };
            sendProgress({ id, ...u, status: downloads[idx].status });
            return;
          }

          const SUPPRESS_PATTERNS = [
            /Sleeping\s+[\d.]+\s+seconds/i,
            /^\[yt-dlp\s+DEBUG\]/i,
            /^\[debug\]/i,
          ];
          if (Object.keys(update).length === 0) {
            const suppress =
              downloads[idx].lastMessage.startsWith("Fragment") ||
              downloads[idx].lastMessage.startsWith("Retrying") ||
              SUPPRESS_PATTERNS.some((p) => p.test(trimmed));
            if (!suppress) update.lastMessage = trimmed;
          }

          if (Object.keys(update).length > 0) {
            downloads[idx] = { ...downloads[idx], ...update };
            sendProgress({ id, ...update, status: downloads[idx].status });
          }
        };

        let buf = "";
        let stderrBuf = "";

        const appendLog = (line) => {
          try {
            fs.appendFileSync(logPath, line + "\n", "utf8");
          } catch {}
        };

        proc.stdout.on("data", (chunk) => {
          buf += chunk.toString();
          const lines = buf.split(/\r\n|\r|\n/);
          buf = lines.pop();
          lines.forEach((l) => {
            appendLog(l);
            handleLine(l);
          });
        });
        proc.stderr.on("data", (chunk) => {
          const text = chunk.toString();
          stderrBuf += text;
          text.split(/\r\n|\r|\n/).forEach((l) => {
            appendLog(l);
            handleLine(l);
          });
        });

        proc.on("error", (err) => {
          activeProcs.delete(id);
          const idx = downloads.findIndex((d) => d.id === id);
          if (idx === -1) return;
          const msg =
            err.code === "EACCES"
              ? `Permission denied, binary is not executable: ${binaryPath}`
              : err.code === "ENOENT"
                ? `Binary not found: ${binaryPath}`
                : `Failed to start downloader: ${err.message}`;
          downloads[idx].status = "error";
          downloads[idx].completedAt = Date.now();
          downloads[idx].lastMessage = msg;
          appendLog(msg);
          sendProgress({ id, status: "error", lastMessage: msg });
        });

        proc.on("close", (code) => {
          activeProcs.delete(id);
          if (buf.trim()) {
            appendLog(buf.trim());
            handleLine(buf.trim());
          }
          const idx = downloads.findIndex((d) => d.id === id);
          if (idx === -1) return;

          const status = code === 0 ? "completed" : "error";
          downloads[idx].status = status;
          downloads[idx].completedAt = Date.now();
          if (code === 0) {
            downloads[idx].progress = 100;
            // Success: delete log file, clear logPath
            downloads[idx].logPath = null;
            try {
              fs.unlinkSync(logPath);
            } catch {}
          } else {
            // Failure: append footer to log and keep the path
            try {
              fs.appendFileSync(
                logPath,
                `${"─".repeat(60)}\nFailed: exit code ${code}\nFinished: ${new Date().toISOString()}\n`,
                "utf8",
              );
            } catch {}
            // Extract most meaningful error line from stderr
            const errorLine =
              stderrBuf
                .split(/\r\n|\r|\n/)
                .map((l) => l.trim())
                .filter(Boolean)
                .reverse()
                .find((l) => /error|failed|unable|cannot|denied/i.test(l)) ||
              "";
            const prev = downloads[idx].lastMessage || "";
            const base = errorLine || prev;
            downloads[idx].lastMessage = base
              ? `${base} (exit ${code})`
              : `Download failed (exit code ${code})`;
          }

          // Detect output file if destination line wasn't caught
          if (code === 0 && !downloads[idx].filePath) {
            try {
              const VIDEO_EXTS = [
                ".mp4",
                ".mkv",
                ".webm",
                ".avi",
                ".ts",
                ".m4v",
              ];
              const match = fs
                .readdirSync(downloadPath)
                .filter((f) =>
                  VIDEO_EXTS.some((e) => f.toLowerCase().endsWith(e)),
                )
                .map((f) => ({
                  f,
                  mtime: fs.statSync(path.join(downloadPath, f)).mtimeMs,
                }))
                .sort((a, b) => b.mtime - a.mtime)[0];
              if (match)
                downloads[idx].filePath = path.join(downloadPath, match.f);
            } catch {}
          }

          // Rename file to proper media name
          if (code === 0 && downloads[idx].filePath) {
            try {
              const ext = path.extname(downloads[idx].filePath) || ".mp4";
              const safeName = name
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
                .replace(/\s+/g, " ")
                .trim();
              if (safeName) {
                const newPath = path.join(downloadPath, safeName + ext);
                if (newPath !== downloads[idx].filePath) {
                  fs.renameSync(downloads[idx].filePath, newPath);
                  downloads[idx].filePath = newPath;
                }
              }
            } catch {}
          }

          // Real file size from disk
          if (downloads[idx].filePath) {
            try {
              const bytes = fs.statSync(downloads[idx].filePath).size;
              downloads[idx].size =
                bytes > 1e9
                  ? (bytes / 1e9).toFixed(2) + " GB"
                  : bytes > 1e6
                    ? (bytes / 1e6).toFixed(1) + " MB"
                    : bytes > 1e3
                      ? (bytes / 1e3).toFixed(1) + " KB"
                      : bytes + " B";
            } catch {}
          }

          // Download subtitle files
          if (
            code === 0 &&
            downloads[idx].subtitles?.length > 0 &&
            downloads[idx].filePath
          ) {
            const videoBase = downloads[idx].filePath.replace(/\.[^.]+$/, "");
            const langCounter = {};
            const KNOWN_SUB_EXTS = [
              ".vtt",
              ".srt",
              ".ass",
              ".ssa",
              ".sub",
              ".idx",
            ];
            const subPromises = downloads[idx].subtitles.map(
              ({ url, lang, name: subName, file_id }) => {
                const urlClean = url.split("?")[0].split("#")[0];
                const urlExt = path
                  .extname(urlClean)
                  .toLowerCase()
                  .replace(/[^a-z0-9.]/g, "");
                const nameExt = subName
                  ? path
                      .extname(subName)
                      .toLowerCase()
                      .replace(/[^a-z0-9.]/g, "")
                  : "";
                const subExt = KNOWN_SUB_EXTS.includes(urlExt)
                  ? urlExt
                  : KNOWN_SUB_EXTS.includes(nameExt)
                    ? nameExt
                    : ".srt";
                const safeLang = (lang || "unknown").replace(
                  /[^a-z0-9_-]/gi,
                  "",
                );
                const lIdx = langCounter[safeLang] ?? 0;
                langCounter[safeLang] = lIdx + 1;
                const suffix = lIdx > 0 ? `.${lIdx}` : "";
                const subDestPath = `${videoBase}.${safeLang}${suffix}${subExt}`;
                return downloadSubtitleFile(url, subDestPath).then((ok) =>
                  ok
                    ? {
                        lang: lang || "unknown",
                        path: subDestPath,
                        file_id: file_id || null,
                      }
                    : null,
                );
              },
            );
            Promise.all(subPromises).then((results) => {
              const i2 = downloads.findIndex((d) => d.id === id);
              if (i2 !== -1) {
                downloads[i2].subtitlePaths = results.filter(Boolean);
                saveDownloads();
                sendProgress({
                  id,
                  subtitlePaths: downloads[i2].subtitlePaths,
                });
              }
            });
          }

          sendProgress({
            id,
            name,
            status: downloads[idx].status,
            progress: downloads[idx].progress,
            completedAt: downloads[idx].completedAt,
            filePath: downloads[idx].filePath,
            size: downloads[idx].size,
            completedFragments: downloads[idx].completedFragments,
            totalFragments: downloads[idx].totalFragments,
            lastMessage: downloads[idx].lastMessage,
            logPath: downloads[idx].logPath,
          });
          saveDownloads();
        });

        return { ok: true, id };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
  );

  ipcMain.handle("get-downloads", () => downloads);

  ipcMain.handle("delete-download", (_, { id, filePath }) => {
    try {
      const dlEntry = downloads.find((d) => d.id === id);
      // Kill active child process if running
      if (activeProcs.has(id)) {
        try { activeProcs.get(id).kill("SIGKILL"); } catch {}
        activeProcs.delete(id);
      }
      // Destroy active HTTP request if running
      if (activeHttpReqs.has(id)) {
        try { activeHttpReqs.get(id).destroy(); } catch {}
        activeHttpReqs.delete(id);
      }
      // Destroy active write stream if running
      if (activeHttpWrites.has(id)) {
        try { activeHttpWrites.get(id).destroy(); } catch {}
        activeHttpWrites.delete(id);
      }
      // Cancel active DASH download if running
      if (activeDashDownloads.has(id)) {
        try { activeDashDownloads.get(id).cancel(); } catch {}
        activeDashDownloads.delete(id);
      }
      if (filePath) {
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          if (fs.existsSync(filePath + ".part")) fs.unlinkSync(filePath + ".part");
        } catch {}
      }
      for (const sp of dlEntry?.subtitlePaths || []) {
        try {
          if (sp?.path && fs.existsSync(sp.path)) fs.unlinkSync(sp.path);
        } catch {}
      }
      const dlPath = dlEntry?.downloadPath;
      if (dlPath) cleanupTempFiles(dlPath);
      downloads = downloads.filter((d) => d.id !== id);
      saveDownloads();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("delete-all-downloads", async () => {
    try {
      // Kill all active processes and HTTP requests first
      for (const [id, proc] of activeProcs.entries()) {
        try { proc.kill("SIGKILL"); } catch {}
        activeProcs.delete(id);
      }
      for (const [id, req] of activeHttpReqs.entries()) {
        try { req.destroy(); } catch {}
        activeHttpReqs.delete(id);
      }
      for (const [id, ws] of activeHttpWrites.entries()) {
        try { ws.destroy(); } catch {}
        activeHttpWrites.delete(id);
      }

      let deleted = 0,
        errors = 0;
      for (const dl of downloads) {
        if (dl.filePath) {
          try {
            if (fs.existsSync(dl.filePath)) {
              fs.unlinkSync(dl.filePath);
              deleted++;
            }
          } catch {
            errors++;
          }
        }
        for (const sp of dl.subtitlePaths || []) {
          try {
            if (sp?.path && fs.existsSync(sp.path)) fs.unlinkSync(sp.path);
          } catch {}
        }
      }
      downloads = [];
      saveDownloads();
      return { ok: true, deleted, errors };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("get-downloads-size", async () => {
    let bytes = 0;
    await Promise.all(
      downloads.map(async (dl) => {
        if (!dl.filePath) return;
        try {
          const stat = await fs.promises.stat(dl.filePath);
          if (stat.isFile()) bytes += stat.size;
        } catch {}
      }),
    );
    return { bytes };
  });

  ipcMain.handle("show-in-folder", (_, filePath) => {
    if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
    else shell.openPath(path.dirname(filePath || ""));
  });

  ipcMain.handle("file-exists", (_, filePath) => {
    try {
      return fs.existsSync(filePath);
    } catch {
      return false;
    }
  });

  ipcMain.handle("pick-folder", async () => {
    const mw = getMainWindow();
    if (!mw) return null;
    const result = await dialog.showOpenDialog(mw, {
      properties: ["openDirectory"],
      title: "Select Folder",
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("get-default-download-path", () => {
    try {
      return app.getPath("downloads");
    } catch {
      return path.join(os.homedir(), "Downloads");
    }
  });

  ipcMain.handle("open-external", (_, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        shell.openExternal(url);
      }
    } catch {}
  });
  ipcMain.handle("open-path", (_, filePath) => {
    // If the path points to a file (e.g. an .asar archive or an executable),
    // open its containing folder instead so the OS file manager actually shows something
    try {
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        shell.openPath(filePath);
      } else {
        shell.showItemInFolder(filePath);
      }
    } catch {
      // Path doesn't exist or stat failed
      shell.openPath(filePath);
    }
  });
  ipcMain.handle("get-install-path", () => {
    if (process.env.APPIMAGE) {
      return path.dirname(process.env.APPIMAGE);
    }

    if (app.isPackaged) {
      return path.dirname(process.execPath);
    }

    return app.getAppPath();
  });

  ipcMain.handle("scan-directory", (_, folderPath) => {
    try {
      if (!folderPath || !fs.existsSync(folderPath)) return [];
      const VIDEO_EXTS = [
        ".mp4",
        ".mkv",
        ".webm",
        ".avi",
        ".mov",
        ".m4v",
        ".ts",
      ];
      const results = [];
      const scanDir = (dir, depth = 0) => {
        if (depth > 3) return;
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            scanDir(fullPath, depth + 1);
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (VIDEO_EXTS.includes(ext)) {
              let size = "";
              try {
                const bytes = fs.statSync(fullPath).size;
                size =
                  bytes > 1e9
                    ? (bytes / 1e9).toFixed(2) + " GB"
                    : bytes > 1e6
                      ? (bytes / 1e6).toFixed(1) + " MB"
                      : bytes > 1e3
                        ? (bytes / 1e3).toFixed(1) + " KB"
                        : bytes + " B";
              } catch {}
              results.push({
                filePath: fullPath,
                name: path.basename(entry.name, ext),
                size,
                ext,
              });
            }
          }
        }
      };
      scanDir(folderPath);
      return results;
    } catch {
      return [];
    }
  });

  // ── Helper to resolve ffmpeg binary path ────────────────────────────────
  function getFfmpegBinary() {
    const candidates = [
      path.join(__dirname, "..", "..", "bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
      path.join(app.getAppPath(), "bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
      path.join(path.dirname(process.execPath), "bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
      "D:\\web development project\\cinevault-premium\\node_modules\\ffmpeg-static\\ffmpeg.exe",
    ];
    for (const c of candidates) {
      try {
        if (fs.existsSync(c)) return c;
      } catch {}
    }
    return "ffmpeg";
  }

  // ── High-Speed DASH/MPD Stream Downloader (Video + Audio + Muxing) ──────
  // ── HLS (.m3u8) Segment Assembly Downloader ───────────────────────────────
  function startHlsDownload({ id, url, audioUrl, filename, downloadPath, resolution, subtitles = [] }) {
    let isCancelled = false;
    let isPaused = false;
    const activeReqs = new Set();

    activeDashDownloads.set(id, {
      cancel: () => {
        isCancelled = true;
        for (const r of activeReqs) { try { r.destroy(); } catch {} }
        activeReqs.clear();
        activeDashDownloads.delete(id);
      },
      pause: () => {
        isPaused = true;
        for (const r of activeReqs) { try { r.destroy(); } catch {} }
        activeReqs.clear();
        activeDashDownloads.delete(id);
      },
    });

    const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim();
    const destFile = path.join(downloadPath, safeName.endsWith(".m3u8") ? safeName.replace(/\.m3u8$/i, ".mp4") : safeName);
    const tempPartFile = destFile + ".hls.part";
    const hlsAgent = new https.Agent({ keepAlive: true, maxSockets: 24, maxFreeSockets: 16, timeout: 30000 });

    const isMlbdDownload =
      url.includes("movielink") ||
      url.includes("mlbd-hls") ||
      url.includes("fsldownload") ||
      url.includes("fnckcdn");

    const headersFor = (u) => {
      const h = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "*/*",
      };
      if (isMlbdDownload || u.includes("movielink") || u.includes("mlbd-hls") || u.includes("fsldownload") || u.includes("fnckcdn")) {
        h["Referer"] = "https://movielinkbd.tv/";
        h["Origin"] = "https://movielinkbd.tv";
      } else if (u.includes("watchcdn")) {
        h["Referer"] = "https://play.watchcdn1.space/";
      }
      return h;
    };

    const fetchBuf = (targetUrl, rangeHeader = null, retry = 0) =>
      new Promise((resolve, reject) => {
        if (isCancelled || isPaused) return reject(new Error(isPaused ? "Paused" : "Cancelled"));
        let parsed;
        try { parsed = new URL(targetUrl); } catch (e) { return reject(e); }
        const lib = parsed.protocol === "https:" ? https : http;
        const headers = headersFor(targetUrl);
        if (rangeHeader) headers["Range"] = rangeHeader;
        const req = lib.get(
          { hostname: parsed.hostname, port: parsed.port || undefined, path: parsed.pathname + parsed.search, agent: parsed.protocol === "https:" ? hlsAgent : undefined, headers },
          (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              const loc = res.headers.location.startsWith("http") ? res.headers.location : new URL(res.headers.location, targetUrl).href;
              res.resume();
              activeReqs.delete(req);
              fetchBuf(loc, rangeHeader, retry).then(resolve).catch(reject);
              return;
            }
            if (res.statusCode === 200 || res.statusCode === 206) {
              const chunks = [];
              res.on("data", (c) => chunks.push(c));
              res.on("end", () => { activeReqs.delete(req); resolve(Buffer.concat(chunks)); });
            } else {
              res.resume();
              activeReqs.delete(req);
              if (retry < 3 && !isCancelled && !isPaused) {
                setTimeout(() => fetchBuf(targetUrl, rangeHeader, retry + 1).then(resolve).catch(reject), 500 * (retry + 1));
              } else {
                reject(new Error(`HTTP ${res.statusCode}`));
              }
            }
          },
        );
        activeReqs.add(req);
        req.setTimeout(25000, () => {
          try { req.destroy(); } catch {}
          activeReqs.delete(req);
          if (retry < 3 && !isCancelled && !isPaused) {
            setTimeout(() => fetchBuf(targetUrl, rangeHeader, retry + 1).then(resolve).catch(reject), 500 * (retry + 1));
          } else {
            reject(new Error("Timeout fetching HLS segment"));
          }
        });
        req.on("error", (err) => {
          activeReqs.delete(req);
          if (retry < 3 && !isCancelled && !isPaused) {
            setTimeout(() => fetchBuf(targetUrl, rangeHeader, retry + 1).then(resolve).catch(reject), 500 * (retry + 1));
          } else {
            reject(err);
          }
        });
      });

    (async () => {
      try {
        let playlistUrl = url;
        let text = (await fetchBuf(playlistUrl)).toString("utf8");

        // If master playlist, select the variant matching requested resolution (or highest)
        if (text.includes("#EXT-X-STREAM-INF")) {
          const lines = text.split(/\r?\n/);
          const variants = [];
          for (let i = 0; i < lines.length; i++) {
            const l = lines[i].trim();
            if (l.startsWith("#EXT-X-STREAM-INF:")) {
              const rm = l.match(/RESOLUTION=(\d+)x(\d+)/i);
              const bw = l.match(/BANDWIDTH=(\d+)/i);
              const h = rm ? parseInt(rm[2], 10) : 0;
              const w = rm ? parseInt(rm[1], 10) : 0;
              const approxRes = (w >= 3800 || h >= 2000) ? 2160 : (w >= 1900 || h >= 1000) ? 1080 : (w >= 1200 || h >= 700) ? 720 : (w >= 800 || h >= 460) ? 480 : 360;
              for (let j = i + 1; j < lines.length; j++) {
                const nl = lines[j].trim();
                if (nl && !nl.startsWith("#")) {
                  variants.push({ res: approxRes, bw: bw ? parseInt(bw[1], 10) : 0, url: nl.startsWith("http") ? nl : new URL(nl, playlistUrl).href });
                  break;
                }
              }
            }
          }
          if (variants.length > 0) {
            const targetRes = Number(resolution) || 1080;
            variants.sort((a, b) => Math.abs(a.res - targetRes) - Math.abs(b.res - targetRes) || b.bw - a.bw);
            playlistUrl = variants[0].url;
            text = (await fetchBuf(playlistUrl)).toString("utf8");
          }
        }

        // Parse segments helper (#EXT-X-MAP + #EXT-X-BYTERANGE or standard segment URLs)
        const parseHlsSegments = (m3u8Text, baseUrl) => {
          const segs = [];
          const mLines = m3u8Text.split(/\r?\n/);
          let pendingRange = null;
          let lastEnd = 0;
          for (const raw of mLines) {
            const t = raw.trim();
            if (!t) continue;
            if (t.startsWith("#EXT-X-MAP:")) {
              const uriM = t.match(/URI="([^"]+)"/i);
              const brM = t.match(/BYTERANGE="(\d+)(?:@(\d+))?"/i);
              if (uriM) {
                const segUrl = uriM[1].startsWith("http") ? uriM[1] : new URL(uriM[1], baseUrl).href;
                let range = null;
                if (brM) {
                  const len = parseInt(brM[1], 10);
                  const off = brM[2] !== undefined ? parseInt(brM[2], 10) : 0;
                  range = `bytes=${off}-${off + len - 1}`;
                }
                segs.push({ url: segUrl, range });
              }
            } else if (t.startsWith("#EXT-X-BYTERANGE:")) {
              const brM = t.match(/#EXT-X-BYTERANGE:(\d+)(?:@(\d+))?/i);
              if (brM) {
                const len = parseInt(brM[1], 10);
                const off = brM[2] !== undefined ? parseInt(brM[2], 10) : lastEnd;
                lastEnd = off + len;
                pendingRange = `bytes=${off}-${off + len - 1}`;
              }
            } else if (!t.startsWith("#")) {
              const segUrl = t.startsWith("http") ? t : new URL(t, baseUrl).href;
              segs.push({ url: segUrl, range: pendingRange });
              pendingRange = null;
            }
          }
          return segs;
        };

        const segments = parseHlsSegments(text, playlistUrl);
        if (segments.length === 0) throw new Error("No segments found in HLS playlist");

        let audioSegments = [];
        let directAudioUrl = "";
        const tempAudioFile = destFile + ".hls.audio.part";
        if (audioUrl) {
          try {
            const firstProbe = await fetchBuf(audioUrl, "bytes=0-2047").catch(() => null);
            const probeText = firstProbe ? firstProbe.toString("utf8") : "";
            if (probeText.trimStart().startsWith("#EXTM3U")) {
              const audText = (await fetchBuf(audioUrl)).toString("utf8");
              audioSegments = parseHlsSegments(audText, audioUrl);
            } else {
              directAudioUrl = audioUrl;
            }
          } catch (audErr) {
            console.warn("[HLS-DL] Failed to fetch separate audio, falling back to video stream audio:", audErr.message);
            audioSegments = [];
            directAudioUrl = "";
          }
        }

        const total = segments.length + audioSegments.length + (directAudioUrl ? 1 : 0);
        const idx0 = downloads.findIndex((d) => d.id === id);
        if (idx0 !== -1) {
          downloads[idx0].totalFragments = total;
          downloads[idx0].lastMessage = `Downloading 0/${total} segments…`;
        }

        let completed = 0;
        let totalBytes = 0;
        const startTs = Date.now();
        let lastUiTs = 0;

        const downloadSegmentsToFile = async (segList, outPath) => {
          const outStream = fs.createWriteStream(outPath);
          const results = new Map();
          let nextToWrite = 0;
          let nextToFetch = 0;

          const flushOrdered = () => {
            while (results.has(nextToWrite)) {
              const buf = results.get(nextToWrite);
              results.delete(nextToWrite);
              if (buf && buf.length > 0) outStream.write(buf);
              nextToWrite++;
            }
          };

          const worker = async () => {
            while (true) {
              if (isCancelled || isPaused) return;
              const segIdx = nextToFetch++;
              if (segIdx >= segList.length) return;
              const seg = segList[segIdx];
              const buf = await fetchBuf(seg.url, seg.range);
              results.set(segIdx, buf);
              completed++;
              totalBytes += buf.length;
              flushOrdered();

              const now = Date.now();
              if (now - lastUiTs > 450 || completed === total) {
                lastUiTs = now;
                const pct = Math.min(98, Math.round((completed / total) * 98));
                const elapsedSec = Math.max(0.5, (now - startTs) / 1000);
                const mbps = (totalBytes / (1024 * 1024)) / elapsedSec;
                const speedStr = `${mbps.toFixed(1)} MB/s`;
                const sizeStr = `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`;
                const msg = `${completed}/${total} segments (${sizeStr})`;
                const dIdx = downloads.findIndex((d) => d.id === id);
                if (dIdx !== -1) {
                  downloads[dIdx].progress = pct;
                  downloads[dIdx].completedFragments = completed;
                  downloads[dIdx].speed = speedStr;
                  downloads[dIdx].size = sizeStr;
                  downloads[dIdx].lastMessage = msg;
                }
                sendProgress({ id, progress: pct, completedFragments: completed, totalFragments: total, speed: speedStr, size: sizeStr, lastMessage: msg });
              }
            }
          };

          await Promise.all(Array.from({ length: Math.min(16, segList.length) }, () => worker()));
          flushOrdered();
          await new Promise((res) => outStream.end(res));
        };

        await downloadSegmentsToFile(segments, tempPartFile);
        if (!isCancelled && !isPaused && audioSegments.length > 0) {
          await downloadSegmentsToFile(audioSegments, tempAudioFile);
        } else if (!isCancelled && !isPaused && directAudioUrl) {
          const audBuf = await fetchBuf(directAudioUrl);
          fs.writeFileSync(tempAudioFile, audBuf);
          completed++;
          totalBytes += audBuf.length;
        }

        if (isCancelled || isPaused) {
          if (isCancelled) {
            try { fs.unlinkSync(tempPartFile); } catch {}
            try { if (fs.existsSync(tempAudioFile)) fs.unlinkSync(tempAudioFile); } catch {}
          }
          return;
        }

        // Remux with ffmpeg for clean faststart MP4 if available
        const ffmpegBin = getFfmpegBinary();
        let finalOut = destFile;
        const hasAudioFile = (audioSegments.length > 0 || Boolean(directAudioUrl)) && fs.existsSync(tempAudioFile);
        if (ffmpegBin && fs.existsSync(ffmpegBin)) {
          sendProgress({ id, progress: 99, lastMessage: hasAudioFile ? "Muxing audio & video…" : "Finalizing MP4…" });
          const ffArgs = hasAudioFile
            ? ["-y", "-i", tempPartFile, "-i", tempAudioFile, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", destFile]
            : ["-y", "-i", tempPartFile, "-c", "copy", "-movflags", "+faststart", destFile];
          await new Promise((resolve) => {
            let settled = false;
            const finishMux = (ok) => {
              if (settled) return;
              settled = true;
              clearTimeout(muxTimer);
              if (ok && fs.existsSync(destFile) && fs.statSync(destFile).size > 1000) {
                try { fs.unlinkSync(tempPartFile); } catch {}
                try { if (hasAudioFile) fs.unlinkSync(tempAudioFile); } catch {}
              } else {
                try { if (fs.existsSync(destFile)) fs.unlinkSync(destFile); } catch {}
                try { fs.renameSync(tempPartFile, destFile); } catch {}
                try { if (hasAudioFile) fs.unlinkSync(tempAudioFile); } catch {}
              }
              resolve();
            };
            const ff = spawn(ffmpegBin, ffArgs, { stdio: "ignore", windowsHide: true });
            const muxTimer = setTimeout(() => {
              try { ff.kill("SIGKILL"); } catch {}
              finishMux(false);
            }, 180000);
            ff.on("exit", (code) => finishMux(code === 0));
            ff.on("error", () => finishMux(false));
          });
        } else {
          fs.renameSync(tempPartFile, destFile);
          try { if (hasAudioFile) fs.unlinkSync(tempAudioFile); } catch {}
        }

        if (subtitles.length > 0 && ffmpegBin && fs.existsSync(ffmpegBin)) {
          sendProgress({ id, progress: 99, lastMessage: "Embedding subtitles…" });
          await embedSubtitlesInMp4(finalOut, subtitles, ffmpegBin);
        }

        activeDashDownloads.delete(id);
        const fIdx = downloads.findIndex((d) => d.id === id);
        const finalSize = fs.existsSync(finalOut) ? `${(fs.statSync(finalOut).size / (1024 * 1024)).toFixed(1)} MB` : "";
        if (fIdx !== -1) {
          downloads[fIdx].status = "completed";
          downloads[fIdx].progress = 100;
          downloads[fIdx].filePath = finalOut;
          downloads[fIdx].size = finalSize || downloads[fIdx].size;
          downloads[fIdx].lastMessage = "Completed";
          downloads[fIdx].completedAt = Date.now();
          saveDownloads();
        }
        sendProgress({ id, name: filename, status: "completed", progress: 100, filePath: finalOut, size: finalSize, completedAt: Date.now(), lastMessage: "Completed" });
      } catch (err) {
        activeDashDownloads.delete(id);
        if (isPaused || isCancelled) return;
        const eIdx = downloads.findIndex((d) => d.id === id);
        if (eIdx !== -1) {
          downloads[eIdx].status = "error";
          downloads[eIdx].lastMessage = err.message || "HLS download failed";
          downloads[eIdx].completedAt = Date.now();
          saveDownloads();
        }
        sendProgress({ id, status: "error", lastMessage: err.message || "HLS download failed" });
      }
    })();
  }

  function startDashDownload({ id, url, filename, downloadPath, signCookie, resolution, isResume = false, subtitles = [] }) {
    let isCancelled = false;
    let isPaused = false;
    const activeReqs = new Set();

    activeDashDownloads.set(id, {
      cancel: () => {
        isCancelled = true;
        for (const r of activeReqs) {
          try { r.destroy(); } catch {}
        }
        activeReqs.clear();
        activeDashDownloads.delete(id);
      },
      pause: () => {
        isPaused = true;
        for (const r of activeReqs) {
          try { r.destroy(); } catch {}
        }
        activeReqs.clear();
        activeDashDownloads.delete(id);
      },
    });

    const cookieHeader = signCookie
      ? signCookie.split(";").map((s) => s.trim()).filter(Boolean).join("; ")
      : "";

    const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim();
    const destFile = path.join(downloadPath, safeName.endsWith(".mpd") ? safeName.replace(/\.mpd$/i, ".mp4") : safeName);
    const tempVideoFile = destFile + ".video.part";
    const tempAudioFile = destFile + ".audio.part";
    const metaFile = destFile + ".dashmeta.json";

    const dashAgent = new https.Agent({
      keepAlive: true,
      maxSockets: 32,
      maxFreeSockets: 16,
      timeout: 30000,
    });

    function fetchChunk(chunkUrl, retry = 0, timeoutMs = 12000) {
      return new Promise((resolve, reject) => {
        if (isCancelled || isPaused) return reject(new Error(isPaused ? "Paused" : "Cancelled"));
        let cParsed;
        try { cParsed = new URL(chunkUrl); } catch (e) { return reject(e); }
        const lib = cParsed.protocol === "https:" ? https : http;
        const req = lib.get({
          hostname: cParsed.hostname,
          path: cParsed.pathname + cParsed.search,
          agent: dashAgent,
          headers: {
            "User-Agent": "AliPlayer/5.4.0",
            "Referer": "https://sportslive.wine",
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
        }, (res) => {
          if (res.statusCode === 200) {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
              activeReqs.delete(req);
              resolve(Buffer.concat(chunks));
            });
          } else if (res.statusCode === 404) {
            activeReqs.delete(req);
            resolve(null);
          } else {
            activeReqs.delete(req);
            if (retry < 3 && !isCancelled && !isPaused) {
              setTimeout(() => {
                fetchChunk(chunkUrl, retry + 1, timeoutMs).then(resolve).catch(reject);
              }, 400 * (retry + 1));
            } else {
              reject(new Error(`HTTP ${res.statusCode} for chunk`));
            }
          }
        });
        activeReqs.add(req);
        try { req.setNoDelay(true); } catch {}
        req.setTimeout(timeoutMs, () => {
          try { req.destroy(); } catch {}
          activeReqs.delete(req);
          if (retry < 3 && !isCancelled && !isPaused) {
            setTimeout(() => {
              fetchChunk(chunkUrl, retry + 1, timeoutMs).then(resolve).catch(reject);
            }, 400 * (retry + 1));
          } else {
            reject(new Error("Timeout downloading chunk"));
          }
        });
        req.on("error", (err) => {
          activeReqs.delete(req);
          if (retry < 3 && !isCancelled && !isPaused) {
            setTimeout(() => {
              fetchChunk(chunkUrl, retry + 1, timeoutMs).then(resolve).catch(reject);
            }, 400 * (retry + 1));
          } else {
            reject(err);
          }
        });
      });
    }

    (async () => {
      let videoHandle = null;
      let audioHandle = null;
      try {
        // 1. Fetch MPD XML manifest
        const mpdBuf = await fetchChunk(url, 0, 15000);
        if (!mpdBuf) throw new Error("Failed to fetch MPD manifest");
        const mpdContent = mpdBuf.toString("utf8");

        const baseUrl = url.substring(0, url.lastIndexOf("/"));

        // 2. Parse Video AdaptationSet
        let videoRepId = "0";
        let videoInitTpl = "init-stream$RepresentationID$.m4s";
        let videoMediaTpl = "chunk-stream$RepresentationID$-$Number%05d$.m4s";

        const adaptSets = mpdContent.match(/<AdaptationSet[\s\S]*?<\/AdaptationSet>/g) || [];
        let videoAdapt = adaptSets.find(s => /contentType="video"/i.test(s) || /mimeType="video\/mp4"/i.test(s)) || adaptSets[0] || mpdContent;
        let audioAdapt = adaptSets.find(s => /contentType="audio"/i.test(s) || /mimeType="audio\/mp4"/i.test(s) || /audioSamplingRate/i.test(s));

        const vTplMatch = videoAdapt.match(/<SegmentTemplate[^>]*initialization="([^"]+)"[^>]*media="([^"]+)"/i);
        if (vTplMatch) {
          videoInitTpl = vTplMatch[1];
          videoMediaTpl = vTplMatch[2];
        }

        const repMatches = [...videoAdapt.matchAll(/<Representation[^>]*id="([^"]+)"[^>]*(?:height="(\d+)")?/g)];
        if (repMatches.length > 0) {
          if (resolution) {
            let minDiff = Infinity;
            for (const rm of repMatches) {
              const rId = rm[1];
              const h = rm[2] ? parseInt(rm[2]) : 0;
              const diff = Math.abs(h - resolution);
              if (diff < minDiff) {
                minDiff = diff;
                videoRepId = rId;
              }
            }
          } else {
            videoRepId = repMatches[0][1];
          }
        }

        // 3. Parse Audio AdaptationSet (if present)
        let hasAudio = false;
        let audioRepId = "1";
        let audioInitTpl = "init-stream$RepresentationID$.m4s";
        let audioMediaTpl = "chunk-stream$RepresentationID$-$Number%05d$.m4s";

        if (audioAdapt) {
          const aTplMatch = audioAdapt.match(/<SegmentTemplate[^>]*initialization="([^"]+)"[^>]*media="([^"]+)"/i);
          if (aTplMatch) {
            audioInitTpl = aTplMatch[1];
            audioMediaTpl = aTplMatch[2];
          }
          const aRepMatch = audioAdapt.match(/<Representation[^>]*id="([^"]+)"/i);
          if (aRepMatch) {
            audioRepId = aRepMatch[1];
            hasAudio = true;
          }
        }

        // 4. Determine accurate totalChunks from <SegmentTimeline>
        let totalChunks = 0;
        const timelineMatch = mpdContent.match(/<SegmentTimeline>([\s\S]*?)<\/SegmentTimeline>/);
        if (timelineMatch) {
          const sTags = timelineMatch[1].match(/<S\b[^>]*\/>/g) || [];
          for (const sTag of sTags) {
            const rMatch = sTag.match(/r="(\d+)"/);
            totalChunks += 1 + (rMatch ? parseInt(rMatch[1]) : 0);
          }
        }

        if (totalChunks === 0) {
          const durationMatch = mpdContent.match(/mediaPresentationDuration="PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?"/);
          const segmentDurationMatch = mpdContent.match(/<SegmentTemplate[^>]*duration="(\d+)"[^>]*timescale="(\d+)"/);
          let totalSeconds = 0;
          if (durationMatch) {
            const h = parseFloat(durationMatch[1] || "0");
            const m = parseFloat(durationMatch[2] || "0");
            const s = parseFloat(durationMatch[3] || "0");
            totalSeconds = h * 3600 + m * 60 + s;
          }
          let secPerChunk = 5.0;
          if (segmentDurationMatch) {
            const dur = parseFloat(segmentDurationMatch[1] || "5000");
            const ts = parseFloat(segmentDurationMatch[2] || "1000");
            if (ts > 0) secPerChunk = dur / ts;
          }
          totalChunks = totalSeconds > 0 ? Math.ceil(totalSeconds / secPerChunk) : 500;
        }

        function formatChunkUrl(template, repId, chunkNum) {
          const num5 = String(chunkNum).padStart(5, "0");
          return `${baseUrl}/${template.replace("$RepresentationID$", repId).replace("$Number%05d$", num5).replace("$Number$", String(chunkNum))}`;
        }

        const vInitUrl = `${baseUrl}/${videoInitTpl.replace("$RepresentationID$", videoRepId)}`;
        const aInitUrl = hasAudio ? `${baseUrl}/${audioInitTpl.replace("$RepresentationID$", audioRepId)}` : null;

        // 5. Resume Checkpoint handling
        let startChunk = 1;
        if (isResume && fs.existsSync(metaFile) && fs.existsSync(tempVideoFile)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
            if (meta.lastWrittenChunk > 0 && meta.lastWrittenChunk < totalChunks) {
              startChunk = meta.lastWrittenChunk + 1;
              console.log(`[DASH-DL] Resuming from chunk ${startChunk}/${totalChunks}`);
            }
          } catch {}
        }

        if (startChunk === 1) {
          // Fresh start: clean any partial files
          try { if (fs.existsSync(tempVideoFile)) fs.unlinkSync(tempVideoFile); } catch {}
          try { if (fs.existsSync(tempAudioFile)) fs.unlinkSync(tempAudioFile); } catch {}
          try { if (fs.existsSync(metaFile)) fs.unlinkSync(metaFile); } catch {}
        }

        videoHandle = await fs.promises.open(tempVideoFile, startChunk > 1 ? "a" : "w");
        if (hasAudio) {
          audioHandle = await fs.promises.open(tempAudioFile, startChunk > 1 ? "a" : "w");
        }

        let downloadedBytes = 0;
        try {
          if (fs.existsSync(tempVideoFile)) downloadedBytes += fs.statSync(tempVideoFile).size;
          if (hasAudio && fs.existsSync(tempAudioFile)) downloadedBytes += fs.statSync(tempAudioFile).size;
        } catch {}

        // Download init segments if starting fresh
        if (startChunk === 1) {
          const [vInitBuf, aInitBuf] = await Promise.all([
            fetchChunk(vInitUrl, 0, 15000),
            hasAudio && aInitUrl ? fetchChunk(aInitUrl, 0, 15000) : Promise.resolve(null),
          ]);
          if (!vInitBuf) throw new Error("Failed to fetch video initialization segment");
          await videoHandle.write(vInitBuf);
          downloadedBytes += vInitBuf.length;

          if (hasAudio && aInitBuf) {
            await audioHandle.write(aInitBuf);
            downloadedBytes += aInitBuf.length;
          }
        }

        // 6. Parallel Workers for chunk downloads
        const completedMap = new Map();
        let nextChunkToFetch = startChunk;
        let nextChunkToWrite = startChunk;
        let hasFinished = false;
        let bytesSinceSpeed = 0;
        let lastSpeedTime = Date.now();

        const concurrency = 8;
        const workers = [];

        for (let w = 0; w < concurrency; w++) {
          workers.push((async () => {
            while (!hasFinished && !isCancelled && !isPaused) {
              if (nextChunkToFetch > totalChunks) break;
              const cNum = nextChunkToFetch++;

              const vUrl = formatChunkUrl(videoMediaTpl, videoRepId, cNum);
              const aUrl = hasAudio ? formatChunkUrl(audioMediaTpl, audioRepId, cNum) : null;

              const nearEnd = cNum >= totalChunks - 4;
              const timeout = nearEnd ? 5000 : 12000;

              let vBuf, aBuf;
              try {
                const [vRes, aRes] = await Promise.all([
                  fetchChunk(vUrl, 0, timeout),
                  aUrl ? fetchChunk(aUrl, 0, timeout) : Promise.resolve(Buffer.alloc(0)),
                ]);
                vBuf = vRes;
                aBuf = aRes;
              } catch (err) {
                if (isCancelled || isPaused) break;
                if (cNum >= totalChunks * 0.95 || cNum >= totalChunks - 8) {
                  hasFinished = true;
                  totalChunks = Math.min(totalChunks, cNum - 1);
                  break;
                }
                throw err;
              }

              if (!vBuf) {
                hasFinished = true;
                totalChunks = Math.min(totalChunks, cNum - 1);
                break;
              }

              completedMap.set(cNum, { vBuf, aBuf: aBuf || Buffer.alloc(0) });

              // Sequential flush to disk
              while (completedMap.has(nextChunkToWrite)) {
                const item = completedMap.get(nextChunkToWrite);
                completedMap.delete(nextChunkToWrite);

                await videoHandle.write(item.vBuf);
                if (audioHandle && item.aBuf && item.aBuf.length > 0) {
                  await audioHandle.write(item.aBuf);
                }

                const chunkTotal = item.vBuf.length + (item.aBuf ? item.aBuf.length : 0);
                downloadedBytes += chunkTotal;
                bytesSinceSpeed += chunkTotal;

                if (nextChunkToWrite % 10 === 0) {
                  try {
                    fs.writeFileSync(metaFile, JSON.stringify({ lastWrittenChunk: nextChunkToWrite, totalChunks }));
                  } catch {}
                }

                nextChunkToWrite++;

                const now = Date.now();
                const diffMs = now - lastSpeedTime;
                if (diffMs >= 400) {
                  const secs = diffMs / 1000.0;
                  const speedMbps = ((bytesSinceSpeed / secs) / (1024 * 1024)).toFixed(1);
                  bytesSinceSpeed = 0;
                  lastSpeedTime = now;

                  const rawPct = totalChunks > 0 ? Math.round(((nextChunkToWrite - 1) / totalChunks) * 98) : 50;
                  const pct = Math.min(98, Math.max(1, rawPct));
                  const dlMb = (downloadedBytes / (1024 * 1024)).toFixed(1);

                  const i = downloads.findIndex((d) => d.id === id);
                  if (i !== -1) {
                    downloads[i].progress = pct;
                    downloads[i].speed = `${speedMbps} MB/s`;
                    downloads[i].size = `${dlMb} MB`;
                    downloads[i].lastMessage = `Downloading… ${pct}% (${speedMbps} MB/s)`;
                    sendProgress({
                      id,
                      status: "downloading",
                      progress: pct,
                      speed: `${speedMbps} MB/s`,
                      size: downloads[i].size,
                      lastMessage: downloads[i].lastMessage,
                    });
                  }
                }
              }

              while (completedMap.size > 24 && !hasFinished && !isCancelled && !isPaused) {
                await new Promise((r) => setTimeout(r, 40));
              }
            }
          })());
        }

        await Promise.all(workers);

        // Flush any remaining completed chunks
        while (completedMap.has(nextChunkToWrite)) {
          const item = completedMap.get(nextChunkToWrite);
          completedMap.delete(nextChunkToWrite);
          await videoHandle.write(item.vBuf);
          if (audioHandle && item.aBuf && item.aBuf.length > 0) {
            await audioHandle.write(item.aBuf);
          }
          nextChunkToWrite++;
        }

        await videoHandle.close();
        videoHandle = null;
        if (audioHandle) {
          await audioHandle.close();
          audioHandle = null;
        }

        if (isCancelled || isPaused) {
          return;
        }

        // 7. Mux Audio & Video with FFmpeg for clean, non-stuck, perfect audio playback
        const iProg = downloads.findIndex((d) => d.id === id);
        if (iProg !== -1) {
          downloads[iProg].progress = 99;
          downloads[iProg].lastMessage = "Finalizing video & audio…";
          sendProgress({ id, status: "downloading", progress: 99, lastMessage: "Finalizing video & audio…" });
        }

        const ffmpegBin = getFfmpegBinary();
        const hasAudioFile = hasAudio && fs.existsSync(tempAudioFile) && fs.statSync(tempAudioFile).size > 1000;

        let muxSuccess = false;
        if (hasAudioFile) {
          try {
            console.log(`[DASH-DL] Muxing video & audio with ${ffmpegBin}...`);
            if (fs.existsSync(destFile)) {
              try { fs.unlinkSync(destFile); } catch {}
            }
            const muxProc = spawn(ffmpegBin, [
              "-y",
              "-i", tempVideoFile,
              "-i", tempAudioFile,
              "-c", "copy",
              "-movflags", "+faststart",
              destFile
            ], { stdio: "ignore", windowsHide: true });

            muxSuccess = await new Promise((resolve) => {
              let doneMux = false;
              const endMux = (ok) => {
                if (doneMux) return;
                doneMux = true;
                clearTimeout(muxTimer);
                resolve(ok);
              };
              const muxTimer = setTimeout(() => {
                try { muxProc.kill("SIGKILL"); } catch {}
                endMux(false);
              }, 45000);
              muxProc.on("close", (code) => endMux(code === 0));
              muxProc.on("error", () => endMux(false));
            });
            console.log(`[DASH-DL] Muxing result: ${muxSuccess ? "SUCCESS" : "FAILED"}`);
          } catch (e) {
            console.error("[DASH-DL] FFmpeg execution error:", e.message);
          }
        }

        if (muxSuccess && fs.existsSync(destFile) && fs.statSync(destFile).size > 1000) {
          try { fs.unlinkSync(tempVideoFile); } catch {}
          try { fs.unlinkSync(tempAudioFile); } catch {}
          try { fs.unlinkSync(metaFile); } catch {}
        } else {
          // Fallback if no audio or ffmpeg failed: rename temp video file to final destination
          if (fs.existsSync(tempVideoFile)) {
            if (fs.existsSync(destFile)) {
              try { fs.unlinkSync(destFile); } catch {}
            }
            fs.renameSync(tempVideoFile, destFile);
          }
          try { if (fs.existsSync(tempAudioFile)) fs.unlinkSync(tempAudioFile); } catch {}
          try { if (fs.existsSync(metaFile)) fs.unlinkSync(metaFile); } catch {}
        }

        if (subtitles.length > 0 && ffmpegBin && fs.existsSync(ffmpegBin)) {
          sendProgress({ id, status: "downloading", progress: 99, lastMessage: "Embedding subtitles…" });
          await embedSubtitlesInMp4(destFile, subtitles, ffmpegBin);
        }

        activeDashDownloads.delete(id);
        const idxFinal = downloads.findIndex((d) => d.id === id);
        if (idxFinal !== -1) {
          downloads[idxFinal].status = "completed";
          downloads[idxFinal].progress = 100;
          downloads[idxFinal].completedAt = Date.now();
          downloads[idxFinal].filePath = destFile;
          downloads[idxFinal].speed = "0 MB/s";
          downloads[idxFinal].lastMessage = "Completed";
          sendProgress({
            id,
            name: filename,
            status: "completed",
            progress: 100,
            filePath: destFile,
            completedAt: downloads[idxFinal].completedAt,
          });
          saveDownloads();
        }
      } catch (err) {
        if (videoHandle) { try { await videoHandle.close(); } catch {} }
        if (audioHandle) { try { await audioHandle.close(); } catch {} }
        activeDashDownloads.delete(id);
        if (!isCancelled && !isPaused) {
          const idxErr = downloads.findIndex((d) => d.id === id);
          if (idxErr !== -1) {
            downloads[idxErr].status = "paused";
            downloads[idxErr].lastMessage = "Paused (Network disconnected)";
            sendProgress({
              id,
              name: filename,
              status: "paused",
              lastMessage: "Paused (Network disconnected)",
              progress: downloads[idxErr].progress || 0,
            });
            saveDownloads();
          }
        }
      }
    })();
  }

  // ── Direct HTTP/HTTPS file download ────────────────────────────────────────
  ipcMain.handle(
    "download-http-file",
    (_, { url, audioUrl, filename, downloadPath, mediaId, mediaType, tmdbId, posterPath, signCookie, isDash, isHls, resolution, subtitles }) => {
      try {
        const id = crypto.randomUUID();
        const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim();
        const finalFilename = safeName.endsWith(".mpd") ? safeName.replace(/\.mpd$/i, ".mp4") : safeName;

        const entry = {
          id,
          name: finalFilename,
          m3u8Url: url,
          downloadPath,
          filePath: null,
          status: "downloading",
          progress: 0,
          speed: "",
          size: "",
          totalFragments: 0,
          completedFragments: 0,
          lastMessage: "Starting…",
          startedAt: Date.now(),
          completedAt: null,
          mediaId: mediaId || null,
          mediaType: mediaType || null,
          season: null,
          episode: null,
          posterPath: posterPath || null,
          tmdbId: tmdbId || mediaId || null,
          subtitles: Array.isArray(subtitles) ? subtitles : [],
          subtitlePaths: [],
          logPath: null,
          isDash: !!(isDash || (url || "").includes(".mpd")),
          isHls: !!(isHls || (url || "").includes(".m3u8") || (url || "").includes("/hls/")),
          audioUrl: audioUrl || "",
          signCookie: signCookie || "",
          resolution: resolution || null,
        };

        downloads.push(entry);
        sendProgress({ id, name: finalFilename, status: "downloading", lastMessage: "Starting…", progress: 0 });

        // If DASH stream (.mpd), route to high-speed segment assembly pipeline
        if (entry.isDash) {
          startDashDownload({
            id,
            url,
            filename: finalFilename,
            downloadPath,
            signCookie,
            resolution,
            subtitles: entry.subtitles,
          });
          return { ok: true, id };
        }

        // If HLS stream (.m3u8 or /hls/), route to HLS segment downloader
        if (entry.isHls) {
          startHlsDownload({
            id,
            url,
            audioUrl: audioUrl || "",
            filename: finalFilename,
            downloadPath,
            resolution,
            subtitles: entry.subtitles,
          });
          return { ok: true, id };
        }

        const parsedUrl = new URL(url);
        const lib = parsedUrl.protocol === "https:" ? https : http;

        const follow = (target, redirectCount, forceNew = false) => {
          if (redirectCount > 10) {
            const idx = downloads.findIndex((d) => d.id === id);
            if (idx !== -1) {
              downloads[idx].status = "error";
              downloads[idx].lastMessage = "Too many redirects";
              downloads[idx].completedAt = Date.now();
              sendProgress({ id, status: "error", lastMessage: "Too many redirects" });
              saveDownloads();
            }
            return;
          }

          // Watchdog: a pooled keep-alive socket that the CDN closed half-open
          // (no RST) would otherwise hang this request forever, silently. If
          // the CDN never responds within 15s, retry on a fresh connection.
          const isH5Cdn = target.includes("bcdnw.hakunaymatata.com") || target.includes("bcdnxw.hakunaymatata.com");
          const dlHeaders = {
            "User-Agent": isH5Cdn
              ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
              : (target.includes("hakunaymatata.com") || target.includes("aoneroom") || target.includes("inmoviebox")) ? "AliPlayer/5.4.0" : "Mozilla/5.0",
            "Accept": "*/*",
            ...(isH5Cdn ? {
              "Referer": "https://videodownloader.site/",
              "Origin": "https://videodownloader.site",
            } : {}),
          };
          if (entry.signCookie) {
            dlHeaders["Cookie"] = entry.signCookie;
          }

          const req = lib.get(
            target,
            {
              headers: dlHeaders,
              agent: forceNew ? false : getDlAgent(parsedUrl.protocol, parsedUrl.hostname),
            },
            (res) => {
            try { req.setTimeout(0); } catch {}
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              const loc = res.headers.location.startsWith("http")
                ? res.headers.location
                : parsedUrl.origin + res.headers.location;
              res.resume();
              follow(loc, redirectCount + 1);
              return;
            }
            if (res.statusCode !== 200 && res.statusCode !== 206) {
              res.resume();
              activeHttpReqs.delete(id);
              const idx = downloads.findIndex((d) => d.id === id);
              if (idx !== -1) {
                downloads[idx].status = "error";
                downloads[idx].lastMessage = `HTTP ${res.statusCode}`;
                downloads[idx].completedAt = Date.now();
                sendProgress({ id, status: "error", lastMessage: `HTTP ${res.statusCode}` });
                saveDownloads();
              }
              return;
            }

            const totalBytes = parseInt(res.headers["content-length"]) || 0;
            const idx0 = downloads.findIndex((d) => d.id === id);
            if (idx0 !== -1 && totalBytes > 0) {
              downloads[idx0].size = totalBytes > 1e6
                ? (totalBytes / 1e6).toFixed(1) + " MB"
                : totalBytes > 1e3
                  ? (totalBytes / 1e3).toFixed(1) + " KB"
                  : totalBytes + " B";
              sendProgress({ id, status: "downloading", size: downloads[idx0].size, lastMessage: "Downloading…" });
            }

            const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim();
            const destFile = path.join(downloadPath, safeName);
            const file = fs.createWriteStream(destFile);
            activeHttpWrites.set(id, file);
            let downloaded = 0;
            let lastSend = 0;

            res.pipe(file);

            res.on("data", (chunk) => {
              downloaded += chunk.length;
              const pct = totalBytes > 0
                ? Math.min(99, Math.round((downloaded / totalBytes) * 100))
                : 0;
              const now = Date.now();
              if (now - lastSend > 500) {
                lastSend = now;
                const idx = downloads.findIndex((d) => d.id === id);
                if (idx !== -1) {
                  const dlSize = downloaded > 1e6
                    ? (downloaded / 1e6).toFixed(1) + " MB"
                    : downloaded > 1e3
                      ? (downloaded / 1e3).toFixed(1) + " KB"
                      : downloaded + " B";
                  downloads[idx].progress = pct;
                  downloads[idx].size = totalBytes > 0 ? downloads[idx].size : dlSize;
                  downloads[idx].lastMessage = totalBytes > 0
                    ? `Downloading… ${pct}%`
                    : `Downloading… ${dlSize}`;
                  sendProgress({ id, status: "downloading", progress: pct, size: downloads[idx].size, lastMessage: downloads[idx].lastMessage });
                }
              }
            });

            file.on("finish", async () => {
              file.close();
              activeHttpReqs.delete(id);
              activeHttpWrites.delete(id);
              if (entry.subtitles && entry.subtitles.length > 0) {
                const iSub = downloads.findIndex((d) => d.id === id);
                if (iSub !== -1) {
                  downloads[iSub].progress = 99;
                  downloads[iSub].lastMessage = "Embedding subtitles…";
                }
                sendProgress({ id, status: "downloading", progress: 99, lastMessage: "Embedding subtitles…" });
                await embedSubtitlesInMp4(destFile, entry.subtitles, getFfmpegBinary());
              }
              const idx = downloads.findIndex((d) => d.id === id);
              if (idx !== -1) {
                downloads[idx].status = "completed";
                downloads[idx].progress = 100;
                downloads[idx].completedAt = Date.now();
                downloads[idx].filePath = destFile;
                downloads[idx].lastMessage = "Completed";
                sendProgress({ id, name: filename, status: "completed", progress: 100, filePath: destFile, completedAt: downloads[idx].completedAt });
                saveDownloads();
              }
            });

            file.on("error", (err) => {
              activeHttpReqs.delete(id);
              activeHttpWrites.delete(id);
              try { file.close(); } catch {}
              const idx = downloads.findIndex((d) => d.id === id);
              if (idx !== -1) {
                downloads[idx].status = "paused";
                downloads[idx].lastMessage = "Paused (Disk write paused)";
                sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Disk write paused)", progress: downloads[idx].progress || 0 });
                saveDownloads();
              }
            });

            res.on("error", (err) => {
              activeHttpReqs.delete(id);
              activeHttpWrites.delete(id);
              try { file.close(); } catch {}
              const idx = downloads.findIndex((d) => d.id === id);
              if (idx !== -1) {
                downloads[idx].status = "paused";
                downloads[idx].lastMessage = "Paused (Network disconnected)";
                sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Network disconnected)", progress: downloads[idx].progress || 0 });
                saveDownloads();
              }
            });
          });

          activeHttpReqs.set(id, req);

          req.on("error", (err) => {
            activeHttpReqs.delete(id);
            activeHttpWrites.delete(id);
            const idx = downloads.findIndex((d) => d.id === id);
            if (idx !== -1) {
              downloads[idx].status = "paused";
              downloads[idx].lastMessage = "Paused (Network disconnected)";
              sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Network disconnected)", progress: downloads[idx].progress || 0 });
              saveDownloads();
            }
          });
        };

        follow(url, 0);
        return { ok: true, id };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
  );

  // ── Pause an active download ────────────────────────────────────────
  ipcMain.handle("pause-download", (_, { id }) => {
    const idx = downloads.findIndex((d) => d.id === id);
    if (idx === -1) return { ok: false, error: "Download not found" };

    // Stop HTTP request
    if (activeHttpReqs.has(id)) {
      try { activeHttpReqs.get(id).destroy(); } catch {}
      activeHttpReqs.delete(id);
    }
    // Stop write stream
    if (activeHttpWrites.has(id)) {
      try { activeHttpWrites.get(id).destroy(); } catch {}
      activeHttpWrites.delete(id);
    }
    // Stop CLI process
    if (activeProcs.has(id)) {
      try { activeProcs.get(id).kill("SIGTERM"); } catch {}
      activeProcs.delete(id);
    }
    // Stop DASH downloader
    if (activeDashDownloads.has(id)) {
      try { activeDashDownloads.get(id).pause(); } catch {}
      activeDashDownloads.delete(id);
    }

    downloads[idx].status = "paused";
    downloads[idx].lastMessage = "Paused";
    sendProgress({ id, name: downloads[idx].name, status: "paused", lastMessage: "Paused", progress: downloads[idx].progress });
    saveDownloads();
    return { ok: true };
  });

  // ── Resume a paused HTTP download ────────────────────────────────────────
  ipcMain.handle("resume-download", (_, { id }) => {
    const idx = downloads.findIndex((d) => d.id === id);
    if (idx === -1) return { ok: false, error: "Download not found" };

    const dl = downloads[idx];
    if (dl.status !== "paused" && dl.status !== "error") return { ok: false, error: "Cannot resume" };

    const url = dl.m3u8Url;
    const downloadPath = dl.downloadPath;
    const filename = dl.name;
    if (!url || !downloadPath) return { ok: false, error: "Missing URL or path" };

    downloads[idx].status = "downloading";
    downloads[idx].lastMessage = "Resuming…";
    sendProgress({ id, name: filename, status: "downloading", lastMessage: "Resuming…", progress: dl.progress || 0 });

    // Handle DASH resume
    if (dl.isDash || (url || "").includes(".mpd")) {
      startDashDownload({
        id,
        url,
        filename,
        downloadPath,
        signCookie: dl.signCookie || "",
        resolution: dl.resolution || null,
        isResume: true,
        subtitles: Array.isArray(dl.subtitles) ? dl.subtitles : [],
      });
      return { ok: true };
    }

    // Handle HLS resume
    if (dl.isHls || (url || "").includes(".m3u8") || (url || "").includes("/hls/")) {
      startHlsDownload({
        id,
        url,
        audioUrl: dl.audioUrl || "",
        filename,
        downloadPath,
        resolution: dl.resolution || null,
        subtitles: Array.isArray(dl.subtitles) ? dl.subtitles : [],
      });
      return { ok: true };
    }

    const parsedUrl = new URL(url);
    const lib = parsedUrl.protocol === "https:" ? https : http;
    const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim();
    const destFile = path.join(downloadPath, safeName);

    // Determine resume offset from existing file size
    let resumeFrom = 0;
    try {
      if (fs.existsSync(destFile)) {
        resumeFrom = fs.statSync(destFile).size;
      }
    } catch {}

    const isH5Cdn = url.includes("bcdnw.hakunaymatata.com") || url.includes("bcdnxw.hakunaymatata.com");
    const headers = {
      "User-Agent": isH5Cdn
        ? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        : (url.includes("hakunaymatata.com") || url.includes("aoneroom") || url.includes("inmoviebox")) ? "AliPlayer/5.4.0" : "Mozilla/5.0",
      "Accept": "*/*",
      ...(isH5Cdn ? {
        "Referer": "https://videodownloader.site/",
        "Origin": "https://videodownloader.site",
      } : {}),
    };
    if (dl.signCookie) {
      headers["Cookie"] = dl.signCookie;
    }
    if (resumeFrom > 0) {
      headers["Range"] = `bytes=${resumeFrom}-`;
    }

    // Dead-socket watchdog: retry once on a fresh connection when the CDN
    // never sends a response (pooled half-open keep-alive socket).
    const startResumeRequest = (forceNew) => {
      const req = lib.get(url, { headers, agent: forceNew ? false : getDlAgent(parsedUrl.protocol, parsedUrl.hostname) }, (res) => {
      try { req.setTimeout(0); } catch {}
      const isResume = res.statusCode === 206;
      if (!isResume && res.statusCode !== 200) {
        res.resume();
        const i = downloads.findIndex((d) => d.id === id);
        if (i !== -1) {
          downloads[i].status = "paused";
          downloads[i].lastMessage = `Paused (Server returned HTTP ${res.statusCode})`;
          sendProgress({ id, name: filename, status: "paused", lastMessage: `Paused (Server returned HTTP ${res.statusCode})`, progress: downloads[i].progress || 0 });
          saveDownloads();
        }
        activeHttpReqs.delete(id);
        return;
      }

      const totalBytes = parseInt(res.headers["content-range"]?.split("/")[1]) || (parseInt(res.headers["content-length"]) + (isResume ? resumeFrom : 0)) || 0;
      let downloaded = isResume ? resumeFrom : 0;
      let lastSend = 0;
      const fileFlags = isResume ? "a" : "w";
      const file = fs.createWriteStream(destFile, { flags: fileFlags });
      activeHttpWrites.set(id, file);

      res.pipe(file);

      res.on("data", (chunk) => {
        downloaded += chunk.length;
        const pct = totalBytes > 0
          ? Math.min(99, Math.round((downloaded / totalBytes) * 100))
          : (dl.progress || 0);
        const now = Date.now();
        if (now - lastSend > 500) {
          lastSend = now;
          const i = downloads.findIndex((d) => d.id === id);
          if (i !== -1) {
            const dlSize = downloaded > 1e6
              ? (downloaded / 1e6).toFixed(1) + " MB"
              : downloaded > 1e3
                ? (downloaded / 1e3).toFixed(1) + " KB"
                : downloaded + " B";
            downloads[i].progress = pct;
            downloads[i].size = totalBytes > 0
              ? (totalBytes > 1e6 ? (totalBytes / 1e6).toFixed(1) + " MB" : totalBytes + " B")
              : dlSize;
            downloads[i].lastMessage = totalBytes > 0
              ? `Downloading… ${pct}%`
              : `Downloading… ${dlSize}`;
            sendProgress({ id, status: "downloading", progress: pct, size: downloads[i].size, lastMessage: downloads[i].lastMessage });
          }
        }
      });

      res.on("error", (err) => {
        activeHttpReqs.delete(id);
        activeHttpWrites.delete(id);
        try { file.close(); } catch {}
        const i = downloads.findIndex((d) => d.id === id);
        if (i !== -1) {
          downloads[i].status = "paused";
          downloads[i].lastMessage = "Paused (Network disconnected)";
          sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Network disconnected)", progress: downloads[i].progress || 0 });
          saveDownloads();
        }
      });

      file.on("finish", () => {
        file.close();
        activeHttpReqs.delete(id);
        activeHttpWrites.delete(id);
        const i = downloads.findIndex((d) => d.id === id);
        if (i !== -1) {
          downloads[i].status = "completed";
          downloads[i].progress = 100;
          downloads[i].completedAt = Date.now();
          downloads[i].filePath = destFile;
          downloads[i].lastMessage = "Completed";
          sendProgress({ id, name: filename, status: "completed", progress: 100, filePath: destFile, completedAt: downloads[i].completedAt });
          saveDownloads();
        }
      });

      file.on("error", (err) => {
        activeHttpReqs.delete(id);
        activeHttpWrites.delete(id);
        try { file.close(); } catch {}
        const i = downloads.findIndex((d) => d.id === id);
        if (i !== -1) {
          downloads[i].status = "paused";
          downloads[i].lastMessage = "Paused (Disk write paused)";
          sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Disk write paused)", progress: downloads[i].progress || 0 });
          saveDownloads();
        }
      });
    });

    activeHttpReqs.set(id, req);
    req.on("error", (err) => {
      activeHttpReqs.delete(id);
      const i = downloads.findIndex((d) => d.id === id);
      if (i !== -1) {
        downloads[i].status = "paused";
        downloads[i].lastMessage = "Paused (Network disconnected)";
        sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Network disconnected)", progress: downloads[i].progress || 0 });
        saveDownloads();
      }
    });
    req.setTimeout(15000, () => {
      try { req.destroy(); } catch {}
      if (!forceNew) {
        startResumeRequest(true);
      } else {
        activeHttpReqs.delete(id);
        const i = downloads.findIndex((d) => d.id === id);
        if (i !== -1) {
          downloads[i].status = "paused";
          downloads[i].lastMessage = "Paused (Network timeout)";
          sendProgress({ id, name: filename, status: "paused", lastMessage: "Paused (Network timeout)", progress: downloads[i].progress || 0 });
          saveDownloads();
        }
      }
    });
    return req;
    };
    const req = startResumeRequest(false);
    return { ok: true };
  });

  ipcMain.handle("clear-app-cache", async () => {
    try {
      const sessions = [
        session.defaultSession,
        session.fromPartition("persist:player"),
        session.fromPartition("persist:trailer"),
      ];
      await Promise.all(sessions.map((s) => s.clearCache()));
      await Promise.all(
        sessions.map((s) =>
          s.clearStorageData({
            storages: ["shadercache", "serviceworkers", "cachestorage"],
          }),
        ),
      );
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("clear-watch-data", async () => {
    try {
      const vs = session.fromPartition("persist:player");
      await vs.clearStorageData();
      await vs.clearCache();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("get-cache-size", async () => {
    try {
      const sessions = [
        session.defaultSession,
        session.fromPartition("persist:player"),
        session.fromPartition("persist:trailer"),
      ];
      const sizes = await Promise.all(sessions.map((s) => s.getCacheSize()));
      return { bytes: sizes.reduce((a, b) => a + b, 0) };
    } catch {
      return { bytes: 0 };
    }
  });

  ipcMain.handle("reset-app", async () => {
    try {
      const sessions = [
        session.defaultSession,
        session.fromPartition("persist:player"),
        session.fromPartition("persist:trailer"),
      ];
      await Promise.all(sessions.map((s) => s.clearStorageData()));
      await Promise.all(sessions.map((s) => s.clearCache()));
      const dlFile = downloadsFile();
      if (fs.existsSync(dlFile)) fs.unlinkSync(dlFile);
      downloads = [];
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
}

module.exports = {
  register,
  loadDownloads,
  saveDownloads,
  killAllDownloads,
  getDownloads: () => downloads,
};
