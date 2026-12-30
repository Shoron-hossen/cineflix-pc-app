// ── IPC: MovieBox & Streaming Server stubs (external APIs/servers removed) ───

const { ipcMain } = require("electron");

async function startServer() {
  return null;
}

async function stopServer() {
  return null;
}

function register() {
  ipcMain.handle("moviebox-get-url", async () => null);
  ipcMain.handle("moviebox-embed-url", async () => null);
  ipcMain.handle("moviebox-api-links", async () => []);
  ipcMain.handle("moviebox-call-api", async () => null);
  ipcMain.handle("moviebox-stop", async () => ({ ok: true }));

  ipcMain.handle("play4u-home", async () => ({ sections: [], items: [] }));
  ipcMain.handle("play4u-search", async () => []);
  ipcMain.handle("play4u-details", async () => null);
  ipcMain.handle("play4u-episodes", async () => []);

  ipcMain.handle("directmlbd-home", async () => ({ sections: [], items: [] }));
  ipcMain.handle("directmlbd-browse", async () => ({ items: [], hasMore: false }));
  ipcMain.handle("directmlbd-search", async () => []);
  ipcMain.handle("directmlbd-details", async () => null);
  ipcMain.handle("directmlbd-episodes", async () => []);

  ipcMain.handle("adult-embed-url", async () => null);
}

module.exports = { register, startServer, stopServer };
