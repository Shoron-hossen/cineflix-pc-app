<div align="center">

<img src="public/cineflix-logo.jpeg" alt="Cineflix Logo" width="96" height="96" />

# Cineflix Desktop

**A modern, cross-platform Electron + React desktop media application with a custom multi-theme UI, HLS/DASH video player, music player, library tracking, and download manager.**

[![Version](https://img.shields.io/badge/version-2.0.5-e50914?style=for-the-badge)](package.json)
[![Electron](https://img.shields.io/badge/Electron-40.10-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18.2-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue?style=for-the-badge)](LICENSE)

</div>

---

## ✨ Features

- **Modern Frameless Desktop UI:** Custom titlebar, collapsible sidebar, keyboard shortcuts, and smooth transitions.
- **Multi-Theme & Accent System:** Built-in **Dark Blue**, **AMOLED**, **Mocha**, **Slate**, **Light**, and **Custom** themes with selectable accent colours and font scaling.
- **Custom Video Player:** Supports HLS (`hls.js`) and DASH (`Shaka Player`), playback speed control, 10s skip, subtitle/CC support, Dolby/audio controls, Picture-in-Picture / Pop-out window, and watch-progress tracking.
- **Music Hub UI:** Artist & genre discovery layout with a persistent bottom audio player bar, playlist/favourites tabs, and queue controls.
- **Library & History:** Continue Watching, Watch History, Saved/Favourites list with drag-and-drop reordering, and watched episode/title tracking.
- **Downloads Manager UI:** Local download queue management, storage usage tracking, and subtitle file management.
- **Dedicated Section Views:** Home, Anime, Categories, Sports, Live TV, Music, Library, Downloads, and Settings pages.

---

## 📸 UI Showcase

<p align="center">
  <img src="screenshots/Screenshot_1.png" alt="Cineflix Home" width="100%" />
</p>

<p align="center">
  <img src="screenshots/Screenshot_8.png" alt="OTT & Trending" width="49%" />
  <img src="screenshots/Screenshot_9.png" alt="Categories" width="49%" />
</p>

<p align="center">
  <img src="screenshots/Screenshot_2.png" alt="Anime Hub" width="49%" />
  <img src="screenshots/Screenshot_5.png" alt="Series Detail" width="49%" />
</p>

<p align="center">
  <img src="screenshots/Screenshot_10.png" alt="Custom Video Player" width="49%" />
  <img src="screenshots/Screenshot_4.png" alt="Sports Hub" width="49%" />
</p>

<p align="center">
  <img src="screenshots/Screenshot_7.png" alt="Music Player" width="49%" />
  <img src="screenshots/Screenshot_3.png" alt="My Library" width="49%" />
</p>

<p align="center">
  <img src="screenshots/Screenshot_6.png" alt="Appearance & Themes" width="100%" />
</p>

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Desktop Runtime** | Electron `^40.10.6`, Node.js IPC (`ipcMain` / `contextBridge`), Custom Frameless Window & Pop-out PiP |
| **Frontend UI** | React `^18.2.0`, React DOM `^18.2.0`, Custom CSS Themes (`src/styles/`) |
| **Build & Bundling** | Vite `^7.3.1`, `@vitejs/plugin-react` `^4.7.0`, Terser `^5.46.0` |
| **Media Playback** | `hls.js` `^1.7.2`, Shaka Player, HTML5 Audio/Video |
| **Local Server / Utils** | Express `^5.2.1`, `sharp` `^0.35.4`, `png2icons` `^2.0.1` |
| **Packaging** | `electron-builder` `^26.7.0` (Windows NSIS, Linux `.deb` / `.rpm` / `.AppImage` / `.pacman`, macOS Universal) |

---

## 💻 Hardware & Software Requirements

### Minimum Requirements (Running the App)
- **OS:** Windows 10/11 (64-bit), macOS 11+, or Linux (Ubuntu 20.04+ / Arch / Fedora)
- **CPU:** Dual-Core x64 processor (Intel Core i3 / AMD Ryzen 3 or equivalent)
- **RAM:** 4 GB RAM
- **Storage:** 500 MB free disk space (more if storing offline downloads)
- **Display:** 1280 × 720 resolution

### Recommended Requirements (Development & Packaging)
- **CPU:** Quad-Core x64 processor (Intel Core i5 / AMD Ryzen 5 or Apple Silicon)
- **RAM:** 8 GB+ RAM
- **Storage:** 2 GB+ free disk space (for `node_modules` and `electron-builder` artifacts)
- **Software:**
  - [Node.js](https://nodejs.org/) **v20.x or v22.x LTS** (with `npm`)
  - [Git](https://git-scm.com/)
  - *(Optional, for local download/muxing features)* [FFmpeg](https://ffmpeg.org/download.html) available in system `PATH`

---

## 🚀 Setup & Installation Guide

### 1. Clone the Repository
```bash
git clone https://github.com/truelockmc/cineflix.git
cd cineflix
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Run in Development / Start App
- **Build & launch Electron app:**
  ```bash
  npm start
  ```
- **Watch frontend changes (Vite watch mode):**
  ```bash
  npm run dev
  ```
- **Production frontend build only:**
  ```bash
  npx vite build
  ```

### 4. Build Installers (Optional)
Use `electron-builder` scripts from `package.json`:
```bash
# Windows (.exe NSIS installer)
npm run dist:win

# Linux (.deb, .rpm, .AppImage, .pacman)
npm run dist:linux

# macOS (Universal)
npm run dist:mac
```

---

## 📁 Project Structure

```text
├── index.js              # Electron main process & window management
├── preload.js            # Secure contextBridge preload script
├── popout-preload.js     # Preload for Picture-in-Picture / Pop-out window
├── src/
│   ├── App.jsx           # Root React application & router
│   ├── components/       # Reusable UI components (Sidebar, Modals, Player UI)
│   ├── pages/            # Page views (Home, Anime, Categories, Sports, LiveTV, Music, Library, Downloads, Settings)
│   ├── ipc/              # Electron main-process IPC handlers
│   ├── utils/            # Storage, ad-free stubs, theme & helper utilities
│   └── styles/           # CSS themes and page styles
├── screenshots/          # UI showcase screenshots
├── public/               # Static assets & icons
└── package.json          # Dependencies & electron-builder config
```

---

## 📄 License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](LICENSE) file for details.
