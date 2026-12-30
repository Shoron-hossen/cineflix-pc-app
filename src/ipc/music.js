// ── IPC: Music API stub (external APIs removed) ──────────────────────────────

const { ipcMain } = require("electron");

function register() {
  ipcMain.handle("music-home", async () => ({ sections: [], songs: [] }));
  ipcMain.handle("music-category", async () => ({ songs: [], playlists: [] }));
  ipcMain.handle("music-search", async () => []);
  ipcMain.handle("music-playlist", async () => ({ tracks: [], songs: [] }));
  ipcMain.handle("music-artist-songs", async () => []);
  ipcMain.handle("music-stream-url", async () => null);
}

module.exports = { register };
