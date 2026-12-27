# Klang

> Desktop music & ambience player for Windows (formerly **Soundroom**), built with Electron, React, TypeScript, and Vite.

![Klang UI Preview](docs/screenshot-placeholder.png)
<!-- Replace with an actual screenshot of Klang (Search / Now Playing / Ambience / Mini-Player). -->

## Features

- **Dark Desktop UI** — layered charcoal surfaces, controlled emerald accent, smooth transitions respecting `prefers-reduced-motion`, and a native dark **Inno Setup 6.7+** Windows installer.
- **Full-Track Streaming & Previews** — YouTube full-track search/playback via `yt-dlp` and `ffmpeg` (no API keys required), plus 30s iTunes/Deezer previews and local audio files (`MP3`, `FLAC`, `WAV`, `OGG`, `M4A`).
- **Real Bundled Ambience Mixer** — 6 seamless loopable recordings (`rain`, `storm`, `train`, `park`, `ocean`, `fireplace`) shipped via `extraResources` (`assets/ambience/**` + `CREDITS.md`), plus quick mixing directly from the bottom player bar.
- **9-Band Web Audio Equalizer & Normalizer** — `60`–`16k Hz` bands with presets (**Flat**, **Bass Boost**, **Vocal**, **Night / Ambience**, **Custom**), **Music only / Master (Music + Ambience)** scope, and optional ReplayGain-like loudness limiter.
- **Queue & Playback Conveniences** — `Move to top`, `Remove`, `Save as playlist`, `Clear queue`, Sleep timer (`15` / `30` / `60` min), search history (`Ctrl+K`), stream `Retry / Re-resolve`, and an Always-on-Top **Mini-Player**.
- **Layout-Independent Shortcuts** — customizable local and global media shortcuts using physical `e.code` key codes so **Russian and Latin** layouts work identically.
- **Spotify Link Matching** — imports track/album/playlist metadata into a `(YouTube)` playlist copy via `yt-dlp` matching; Spotify iframe embeds remain preview-only.
- **Safe Upgrades** — installer and runtime keep user data (`config.json`, `files.json`, `Local Storage`, `ambience`, `keys.json`) in `%APPDATA%\soundroom` for seamless upgrades from Soundroom 4.0.0.

## Demo / Screenshots

- Main player (Search, Now Playing, Queue, Bottom Bar) — _add screenshot here_
- 9-band EQ & Quick Ambience mixer popovers — _add screenshot here_
- Compact Always-on-Top Mini-Player — _add screenshot here_
- Dark Inno Setup Windows Installer — _add screenshot here_

## Getting Started

### Prerequisites
- **Node.js 22+**
- **Windows 10/11** (for desktop packaging)
- Optional for full-track YouTube streaming:
  ```powershell
  winget install --id yt-dlp.yt-dlp --exact
  winget install --id yt-dlp.FFmpeg --exact
  ```
  `yt-dlp.exe` and `ffmpeg.exe` are also detected in `%APPDATA%\soundroom\bin`, `resources\bin`, and `PATH`. Update with `winget upgrade yt-dlp.yt-dlp`.
- Optional for building the custom dark installer (`dist:installer`):
  ```powershell
  winget install --id JRSoftware.InnoSetup --exact
  ```

### Development & Run
```powershell
npm.cmd install
npm.cmd start
```

### Build & Packaging
```powershell
# Type-check and build renderer + Electron main
npm.cmd run build

# Build unpacked Windows app (release/win-unpacked/Klang.exe)
npm.cmd run dist:dir

# Build custom dark Inno Setup installer (release/Klang-Setup-4.0.0.exe)
npm.cmd run dist:installer

# Build electron-builder NSIS / portable targets
npm.cmd run dist:win
```

> **SmartScreen note:** release binaries are unsigned, so Windows SmartScreen may show a warning on first launch (*More info* → *Run anyway*).

## Project Structure

```text
assets/ambience/       Bundled ambience .ogg recordings + CREDITS.md
installer/             Inno Setup dark installer script, artwork generator & icon
scripts/               Installer build wrapper (build-installer.ps1)
src/
  App.tsx              Main UI, player controls, EQ/Ambience popovers, Mini-Player
  ambient.ts           Seamless ambience loop player routed to shared audio bus
  audioEngine.ts       9-band Web Audio EQ & loudness normalizer/limiter
  shortcuts.ts         Physical e.code shortcut bindings (RU/EN layout safe)
  index.css            Dark surface tokens, custom sliders, reduced-motion styles
  main/
    main.ts            Electron window, IPC, local HTTP server, pinned userData
    preload.ts         Context-isolated preload bridge
    resolver.ts        yt-dlp / ffmpeg stream resolver & proxy
    spotify.ts         Spotify public embed track list parser
```

## Optional API Keys

No API keys are required for local files, previews, ambience, or `yt-dlp` streaming. Optional keys can be entered in **Settings** (stored encrypted via Windows `safeStorage` in `%APPDATA%\soundroom\keys.json`) or placed in a local `.env` based on `.env.example`.

## Ambience Credits & Terms

- Six bundled recordings are taken from the [Blanket](https://github.com/rafaelmardojai/blanket) project — see [assets/ambience/CREDITS.md](assets/ambience/CREDITS.md) for full attribution. Keep `CREDITS.md` with the recordings when distributing the app.
- Streaming through `yt-dlp` is unofficial and may violate YouTube's or SoundCloud's Terms of Service. Klang saves no streams and bypasses no DRM. Official embeds and iTunes/Deezer previews remain the compliant options.
