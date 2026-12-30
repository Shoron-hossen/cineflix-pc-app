// ── IPC: Subtitles (external subtitle APIs removed; local file management kept)

const { ipcMain } = require("electron");
const fs = require("fs");

function extractSubtitleLang(url) {
  try {
    const u = new URL(url);
    for (const param of ["lang", "language", "locale", "sub", "l"]) {
      const v = u.searchParams.get(param);
      if (v && v.length >= 2 && v.length <= 20) return v.toLowerCase();
    }
    const pathname = u.pathname;
    const filename = pathname.split("/").filter(Boolean).pop() || "";
    const fileMatch = filename.match(/[._-]([a-z]{2,3})[._-]?(vtt|srt|ass)?$/i);
    if (fileMatch) return fileMatch[1].toLowerCase();
  } catch {}
  return "en";
}

function register({ getDownloads, saveDownloads }) {
  ipcMain.handle("search-subtitles", async () => []);
  ipcMain.handle("get-subtitle-url", async () => null);
  ipcMain.handle("download-subtitles-for-file", async () => ({
    ok: false,
    subtitlePaths: [],
  }));

  ipcMain.handle("prune-subtitle-paths", (_, { downloadId }) => {
    try {
      const downloads = getDownloads();
      const idx = downloads.findIndex((d) => d.id === downloadId);
      if (idx < 0) return { ok: true, subtitlePaths: [] };
      const before = downloads[idx].subtitlePaths || [];
      const after = before.filter((sp) => {
        const p = typeof sp === "string" ? sp : sp?.path;
        return p && fs.existsSync(p);
      });
      if (after.length !== before.length) {
        downloads[idx].subtitlePaths = after;
        saveDownloads();
      }
      return { ok: true, subtitlePaths: after };
    } catch (e) {
      return { ok: false, error: e.message, subtitlePaths: [] };
    }
  });

  ipcMain.handle("delete-subtitle-file", (_, { downloadId, subtitlePath }) => {
    try {
      if (subtitlePath && fs.existsSync(subtitlePath))
        fs.unlinkSync(subtitlePath);
      if (downloadId) {
        const downloads = getDownloads();
        const idx = downloads.findIndex((d) => d.id === downloadId);
        if (idx >= 0) {
          downloads[idx].subtitlePaths = (
            downloads[idx].subtitlePaths || []
          ).filter((sp) => sp.path !== subtitlePath);
          saveDownloads();
        }
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
}

module.exports = { register, extractSubtitleLang };
